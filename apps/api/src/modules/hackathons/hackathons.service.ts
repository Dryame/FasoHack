import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  GlobalRole,
  HackathonMemberRole,
  HackathonStatus,
  LanguageCode,
  LocationMode,
  OrganizationStatus,
  Prisma,
  ProfileType,
} from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthorizationService } from '../authorization/authorization.service';
import {
  CreateHackathonDto,
  UpdateStep1Dto,
  UpdateStep2Dto,
  UpdateStep3Dto,
  UpdateStep4Dto,
} from './dto/hackathon.dto';

export interface PublicHackathonFilter {
  status?: HackathonStatus;
  locationMode?: LocationMode;
  profile?: ProfileType;
  search?: string;
  language?: LanguageCode;
  page?: number;
  limit?: number;
}

const LEAD_ORGANIZER_ROLE = 'HACKATHON_LEAD_ORGANIZER';

const PUBLIC_DIRECTORY_CACHE_TTL_MS = 5_000;
const PUBLIC_DIRECTORY_CACHE_MAX_ENTRIES = 200;

@Injectable()
export class HackathonsService {
  private static readonly publicDirectoryCache = new Map<
    string,
    { expiresAt: number; payload: unknown }
  >();

  static invalidatePublicDirectoryCache(): void {
    HackathonsService.publicDirectoryCache.clear();
  }
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorizationService: AuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async create(userId: string, dto: CreateHackathonDto, ipAddress?: string) {
    await this.assertCanCreateInOrganization(userId, dto.organizationId);

    const leadRole = await this.prisma.contextualRole.findUnique({ where: { code: LEAD_ORGANIZER_ROLE } });
    if (!leadRole) {
      throw new NotFoundException('Rôle système HACKATHON_LEAD_ORGANIZER introuvable.');
    }

    const primaryTitle = dto.translations[0]?.title ?? 'hackathon';
    const slug = this.generateSlug(primaryTitle);

    return this.prisma.$transaction(async (tx) => {
      const hackathon = await tx.hackathon.create({
        data: {
          organizationId: dto.organizationId,
          slug,
          primaryLanguage: dto.primaryLanguage,
          locationMode: dto.locationMode,
          location: dto.location ?? null,
          bannerUrl: dto.bannerUrl ?? null,
          translations: { createMany: { data: dto.translations } },
          members: {
            create: {
              userId,
              role: HackathonMemberRole.ORGANIZER,
              contextualRoleId: leadRole.id,
            },
          },
        },
        include: { translations: true },
      });

      await this.auditService.record(
        {
          actorId: userId,
          action: 'HACKATHON_CREATED',
          targetType: 'Hackathon',
          targetId: hackathon.id,
          organizationId: dto.organizationId,
          ipAddress,
        },
        tx,
      );
      return hackathon;
    });
  }

  // RG62 : Duplication sans copier dates, participants, soumissions ni résultats
  async duplicate(userId: string, sourceId: string, ipAddress?: string) {
    const source = await this.prisma.hackathon.findUnique({
      where: { id: sourceId },
      include: {
        translations: true,
        criteria: { include: { translations: true } },
        prizes: { include: { translations: true } },
      },
    });
    if (!source || source.deletedAt !== null) {
      throw new NotFoundException('Hackathon source introuvable.');
    }
    await this.assertCanCreateInOrganization(userId, source.organizationId);

    const leadRole = await this.prisma.contextualRole.findUnique({ where: { code: LEAD_ORGANIZER_ROLE } });
    if (!leadRole) {
      throw new NotFoundException('Rôle système HACKATHON_LEAD_ORGANIZER introuvable.');
    }

    const baseTitle = source.translations[0]?.title ?? 'hackathon';
    const slug = this.generateSlug(`${baseTitle}-copie`);

    return this.prisma.$transaction(async (tx) => {
      const copy = await tx.hackathon.create({
        data: {
          organizationId: source.organizationId,
          sourceHackathonId: source.id,
          slug,
          primaryLanguage: source.primaryLanguage,
          locationMode: source.locationMode,
          location: source.location,
          bannerUrl: source.bannerUrl,
          allowedProfiles: source.allowedProfiles,
          teamSizeMin: source.teamSizeMin,
          teamSizeMax: source.teamSizeMax,
          maxTeams: source.maxTeams,
          juryQuorum: source.juryQuorum,
          juryAssignmentMode: source.juryAssignmentMode,
          maxFilesPerSubmission: source.maxFilesPerSubmission,
          maxFileSizeMb: source.maxFileSizeMb,
          allowedFileFormats: source.allowedFileFormats,
          translations: {
            createMany: {
              data: source.translations.map((t) => ({
                language: t.language,
                title: t.title,
                theme: t.theme,
                description: t.description,
                rules: t.rules,
                faq: t.faq,
              })),
            },
          },
          members: {
            create: { userId, role: HackathonMemberRole.ORGANIZER, contextualRoleId: leadRole.id },
          },
        },
        include: { translations: true },
      });

      for (const criterion of source.criteria) {
        await tx.evaluationCriterion.create({
          data: {
            hackathonId: copy.id,
            weightPercent: criterion.weightPercent,
            tieBreakerOrder: criterion.tieBreakerOrder,
            translations: {
              createMany: {
                data: criterion.translations.map((ct) => ({
                  language: ct.language,
                  label: ct.label,
                  description: ct.description,
                })),
              },
            },
          },
        });
      }

      await this.auditService.record(
        {
          actorId: userId,
          action: 'HACKATHON_DUPLICATED',
          targetType: 'Hackathon',
          targetId: copy.id,
          organizationId: source.organizationId,
          metadata: { sourceHackathonId: source.id },
          ipAddress,
        },
        tx,
      );
      return copy;
    });
  }

  async findMyHackathons(userId: string) {
    return this.prisma.hackathon.findMany({
      where: {
        deletedAt: null,
        OR: [
          { members: { some: { userId } } },
          { organization: { members: { some: { userId } } } },
        ],
      },
      include: {
        translations: true,
        organization: { select: { id: true, name: true, slug: true, type: true, logoUrl: true } },
        _count: { select: { participations: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
  }

  async findForManagement(userId: string, hackathonId: string) {
    const hackathon = await this.prisma.hackathon.findUnique({
      where: { id: hackathonId },
      include: {
        translations: true,
        organization: { select: { id: true, name: true, slug: true, type: true, logoUrl: true } },
        phases: { include: { translations: true }, orderBy: { order: 'asc' } },
        sponsors: { orderBy: { displayOrder: 'asc' } },
        resources: { include: { translations: true } },
        criteria: { include: { translations: true }, orderBy: { tieBreakerOrder: 'asc' } },
        prizes: { include: { translations: true } },
        members: {
          include: {
            user: { select: { id: true, profile: { select: { firstName: true, lastName: true, profileType: true } } } },
            contextualRole: { select: { code: true, label: true } },
            permissions: { include: { permission: { select: { code: true } } } },
          },
          orderBy: { createdAt: 'asc' },
        },
        juryAssignments: true,
      },
    });
    if (!hackathon || hackathon.deletedAt !== null) {
      throw new NotFoundException('Hackathon introuvable.');
    }

    const perms = await this.authorizationService.getHackathonPermissions(userId, hackathonId);
    if (perms.size === 0) {
      throw new ForbiddenException("Accès refusé à la configuration de ce hackathon.");
    }

    return {
      ...hackathon,
      myPermissions: Array.from(perms),
      members: hackathon.members.map((m) => ({
        id: m.id,
        userId: m.userId,
        role: m.role,
        contextualRole: m.contextualRole,
        permissions: m.permissions.map((p) => p.permission.code),
        user: {
          id: m.user.id,
          firstName: m.user.profile?.firstName ?? '',
          lastName: m.user.profile?.lastName ?? '',
          profileType: m.user.profile?.profileType ?? ProfileType.STUDENT,
        },
      })),
    };
  }

  async updateStep1(userId: string, hackathonId: string, dto: UpdateStep1Dto) {
    const hackathon = await this.assertEditable(userId, hackathonId, 'hackathon.update');

    return this.prisma.$transaction(async (tx) => {
      await tx.hackathon.update({
        where: { id: hackathon.id },
        data: {
          primaryLanguage: dto.primaryLanguage,
          locationMode: dto.locationMode,
          location: dto.location,
          bannerUrl: dto.bannerUrl,
        },
      });

      if (dto.translations) {
        for (const item of dto.translations) {
          await tx.hackathonTranslation.upsert({
            where: { hackathonId_language: { hackathonId: hackathon.id, language: item.language } },
            update: {
              title: item.title,
              theme: item.theme,
              description: item.description,
              rules: item.rules,
              faq: item.faq,
            },
            create: { hackathonId: hackathon.id, ...item },
          });
        }
      }

      return tx.hackathon.findUnique({ where: { id: hackathon.id }, include: { translations: true } });
    });
  }

  async updateStep2(userId: string, hackathonId: string, dto: UpdateStep2Dto, ipAddress?: string) {
    const hackathon = await this.assertEditable(userId, hackathonId, 'hackathon.update');
    if (dto.teamSizeMin && dto.teamSizeMax && dto.teamSizeMin > dto.teamSizeMax) {
      throw new BadRequestException('RG16: La taille minimale ne peut pas dépasser la taille maximale.');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.hackathon.update({
        where: { id: hackathon.id },
        data: {
          allowedProfiles: dto.allowedProfiles,
          teamSizeMin: dto.teamSizeMin,
          teamSizeMax: dto.teamSizeMax,
          maxTeams: dto.maxTeams,
        },
      });

      if (hackathon.status !== HackathonStatus.DRAFT) {
        await this.auditService.record(
          {
            actorId: userId,
            action: 'HACKATHON_STRUCTURAL_UPDATE',
            targetType: 'Hackathon',
            targetId: hackathon.id,
            organizationId: hackathon.organizationId,
            ipAddress,
          },
          tx,
        );
      }
      return updated;
    });
  }

  async updateStep3(userId: string, hackathonId: string, dto: UpdateStep3Dto, ipAddress?: string) {
    const hackathon = await this.assertEditable(userId, hackathonId, 'hackathon.update');
    this.assertChronologicalDates(dto);

    if (dto.phases) {
      for (const phase of dto.phases) {
        if (new Date(phase.startsAt).getTime() >= new Date(phase.endsAt).getTime()) {
          throw new BadRequestException(`Phase ${phase.order}: la date de début doit précéder la date de fin.`);
        }
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.hackathon.update({
        where: { id: hackathon.id },
        data: {
          registrationOpensAt: new Date(dto.registrationOpensAt),
          registrationClosesAt: new Date(dto.registrationClosesAt),
          startsAt: new Date(dto.startsAt),
          submissionDeadline: new Date(dto.submissionDeadline),
          endsAt: new Date(dto.endsAt),
          evaluationStartsAt: new Date(dto.evaluationStartsAt),
          evaluationEndsAt: new Date(dto.evaluationEndsAt),
        },
      });

      if (dto.phases) {
        await tx.hackathonPhase.deleteMany({ where: { hackathonId: hackathon.id } });
        for (const phase of dto.phases) {
          await tx.hackathonPhase.create({
            data: {
              hackathonId: hackathon.id,
              order: phase.order,
              startsAt: new Date(phase.startsAt),
              endsAt: new Date(phase.endsAt),
              translations: { createMany: { data: phase.translations } },
            },
          });
        }
      }

      if (hackathon.status !== HackathonStatus.DRAFT) {
        await this.auditService.record(
          {
            actorId: userId,
            action: 'HACKATHON_SCHEDULE_UPDATED',
            targetType: 'Hackathon',
            targetId: hackathon.id,
            organizationId: hackathon.organizationId,
            reason: dto.reason?.trim(),
            ipAddress,
          },
          tx,
        );
      }
      return updated;
    });
  }

  async updateStep4(userId: string, hackathonId: string, dto: UpdateStep4Dto) {
    const hackathon = await this.assertEditable(userId, hackathonId, 'hackathon.update');

    return this.prisma.$transaction(async (tx) => {
      const existingTranslations = await tx.hackathonTranslation.findMany({
        where: { hackathonId: hackathon.id },
      });
      const fallbackBase =
        existingTranslations.find((t) => t.language === hackathon.primaryLanguage) ??
        existingTranslations[0];

      for (const item of dto.translations) {
        const exists = existingTranslations.some((t) => t.language === item.language);
        if (exists) {
          await tx.hackathonTranslation.updateMany({
            where: { hackathonId: hackathon.id, language: item.language },
            data: { rules: item.rules, faq: item.faq },
          });
        } else if (fallbackBase) {
          await tx.hackathonTranslation.create({
            data: {
              hackathonId: hackathon.id,
              language: item.language,
              title: fallbackBase.title,
              theme: fallbackBase.theme,
              description: fallbackBase.description,
              rules: item.rules,
              faq: item.faq,
            },
          });
        }
      }

      if (dto.sponsors !== undefined) {
        await tx.hackathonSponsor.deleteMany({ where: { hackathonId: hackathon.id } });
        if (dto.sponsors.length > 0) {
          await tx.hackathonSponsor.createMany({
            data: dto.sponsors.map((s, idx) => ({
              hackathonId: hackathon.id,
              name: s.name.trim(),
              logoUrl: s.logoUrl ?? null,
              websiteUrl: s.websiteUrl ?? null,
              tier: s.tier?.trim() ?? null,
              displayOrder: s.displayOrder ?? idx + 1,
            })),
          });
        }
      }

      if (dto.resources !== undefined) {
        await tx.hackathonResource.deleteMany({ where: { hackathonId: hackathon.id } });
        for (const res of dto.resources) {
          await tx.hackathonResource.create({
            data: {
              hackathonId: hackathon.id,
              externalUrl: res.externalUrl ?? null,
              translations: { createMany: { data: res.translations } },
            },
          });
        }
      }

      return tx.hackathon.findUnique({
        where: { id: hackathon.id },
        include: {
          translations: true,
          sponsors: { orderBy: { displayOrder: 'asc' } },
          resources: { include: { translations: true } },
        },
      });
    });
  }

  async findPublicList(filter: PublicHackathonFilter) {
    const preferredLang = filter.language ?? LanguageCode.FR;
    const where = this.buildPublicWhere(filter);
    const hackathons = await this.prisma.hackathon.findMany({
      where,
      include: {
        translations: true,
        organization: { select: { id: true, name: true, slug: true, type: true, logoUrl: true } },
      },
      orderBy: { startsAt: 'asc' },
      take: 50,
    });

    return hackathons.map((item) => ({
      ...item,
      resolvedTranslation: this.resolveTranslationWithFallback(item.translations, preferredLang, item.primaryLanguage),
    }));
  }

  async findPublicDirectory(filter: PublicHackathonFilter) {
    const preferredLang = filter.language ?? LanguageCode.FR;
    const page = Math.max(1, filter.page ?? 1);
    const limit = Math.min(24, Math.max(1, filter.limit ?? 9));
    const cacheKey = JSON.stringify({
      preferredLang,
      page,
      limit,
      status: filter.status ?? null,
      locationMode: filter.locationMode ?? null,
      search: filter.search?.trim() ?? null,
    });
    const now = Date.now();
    const cached = HackathonsService.publicDirectoryCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.payload;
    }

    const where = this.buildPublicWhere(filter);

    const [total, hackathons] = await Promise.all([
      this.prisma.hackathon.count({ where }),
      this.prisma.hackathon.findMany({
        where,
        include: {
          translations: true,
          organization: { select: { id: true, name: true, slug: true, type: true, logoUrl: true } },
        },
        orderBy: { startsAt: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const payload = {
      items: hackathons.map((item) => {
        const leanTranslations = item.translations.map((t) => ({ ...t, rules: null, faq: null }));
        return {
          ...item,
          translations: leanTranslations,
          resolvedTranslation: this.resolveTranslationWithFallback(
            leanTranslations,
            preferredLang,
            item.primaryLanguage,
          ),
        };
      }),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };

    if (HackathonsService.publicDirectoryCache.size >= PUBLIC_DIRECTORY_CACHE_MAX_ENTRIES) {
      HackathonsService.publicDirectoryCache.clear();
    }
    HackathonsService.publicDirectoryCache.set(cacheKey, {
      expiresAt: now + PUBLIC_DIRECTORY_CACHE_TTL_MS,
      payload,
    });

    return payload;
  }

  async findPublicBySlug(slug: string, preferredLang: LanguageCode = LanguageCode.FR) {
    const hackathon = await this.prisma.hackathon.findUnique({
      where: { slug },
      include: {
        translations: true,
        organization: { select: { id: true, name: true, slug: true, type: true, logoUrl: true } },
        phases: { include: { translations: true }, orderBy: { order: 'asc' } },
        sponsors: { orderBy: { displayOrder: 'asc' } },
        resources: { include: { translations: true } },
        prizes: { include: { translations: true } },
        announcements: {
          where: { isHidden: false },
          include: { translations: true },
          orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
        },
      },
    });
    if (!hackathon || hackathon.deletedAt !== null || hackathon.status === HackathonStatus.DRAFT) {
      throw new NotFoundException('Hackathon public introuvable.');
    }

    return {
      ...hackathon,
      resolvedTranslation: this.resolveTranslationWithFallback(
        hackathon.translations,
        preferredLang,
        hackathon.primaryLanguage,
      ),
    };
  }

  // RG60 & RG85 : Sélectionne la langue demandée avec repli automatique
  resolveTranslationWithFallback<T extends { language: LanguageCode }>(
    translations: T[],
    preferred: LanguageCode,
    primary: LanguageCode,
  ): T | null {
    return (
      translations.find((t) => t.language === preferred) ??
      translations.find((t) => t.language === primary) ??
      translations[0] ??
      null
    );
  }

  assertChronologicalDates(dto: UpdateStep3Dto): void {
    const dates = [
      new Date(dto.registrationOpensAt).getTime(),
      new Date(dto.registrationClosesAt).getTime(),
      new Date(dto.startsAt).getTime(),
      new Date(dto.submissionDeadline).getTime(),
      new Date(dto.endsAt).getTime(),
      new Date(dto.evaluationStartsAt).getTime(),
      new Date(dto.evaluationEndsAt).getTime(),
    ];
    if (dates.some((ts) => Number.isNaN(ts))) {
      throw new BadRequestException('Format de date invalide.');
    }
    const [regOpen, regClose, start, subDeadline, end, evalStart, evalEnd] = dates;
    // RG86 : Chaîne stricte des 7 jalons
    const isValid =
      regOpen < regClose &&
      regClose <= start &&
      start <= subDeadline &&
      subDeadline <= end &&
      end <= evalStart &&
      evalStart < evalEnd;
    if (!isValid) {
      throw new BadRequestException('RG86: La chronologie des 7 dates du hackathon est incohérente.');
    }
  }

  async assertEditable(userId: string, hackathonId: string, permission: string) {
    const hackathon = await this.prisma.hackathon.findUnique({
      where: { id: hackathonId },
      include: { organization: { select: { status: true } } },
    });
    if (!hackathon || hackathon.deletedAt !== null) {
      throw new NotFoundException('Hackathon introuvable.');
    }
    if (hackathon.isSuspended || hackathon.organization.status === OrganizationStatus.SUSPENDED) {
      throw new ForbiddenException('RG67: Hackathon ou organisation suspendu (lecture seule).');
    }
    if (hackathon.status === HackathonStatus.CANCELLED || hackathon.status === HackathonStatus.ARCHIVED) {
      throw new BadRequestException('Ce hackathon est annulé ou archivé.');
    }

    const perms = await this.authorizationService.getHackathonPermissions(userId, hackathonId);
    if (!perms.has(permission)) {
      throw new ForbiddenException(`Permission requise : ${permission}`);
    }
    return hackathon;
  }

  private buildPublicWhere(filter: PublicHackathonFilter): Prisma.HackathonWhereInput {
    const query = filter.search?.trim();
    return {
      deletedAt: null,
      status: filter.status ?? { notIn: [HackathonStatus.DRAFT] },
      locationMode: filter.locationMode,
      allowedProfiles: filter.profile ? { has: filter.profile } : undefined,
      ...(query
        ? {
            OR: [
              { translations: { some: { title: { contains: query, mode: 'insensitive' } } } },
              { translations: { some: { theme: { contains: query, mode: 'insensitive' } } } },
              { organization: { name: { contains: query, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
  }

  private async assertCanCreateInOrganization(userId: string, organizationId: string): Promise<void> {
    const [user, org, perms] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { globalRole: true } }),
      this.prisma.organization.findUnique({ where: { id: organizationId }, select: { status: true } }),
      this.authorizationService.getOrganizationPermissions(userId, organizationId),
    ]);
    if (!org) {
      throw new NotFoundException('Organisation introuvable.');
    }
    if (org.status === OrganizationStatus.SUSPENDED) {
      throw new ForbiddenException('RG09: Organisation suspendue.');
    }
    // RG61 : client_admin ou permission explicite hackathon.create
    const isAllowed = user?.globalRole === GlobalRole.CLIENT_ADMIN || perms.has('hackathon.create');
    if (!isAllowed || !perms.has('hackathon.create')) {
      throw new ForbiddenException('RG61: Permission hackathon.create requise.');
    }
  }

  private generateSlug(title: string): string {
    const base = title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);
    return `${base}-${crypto.randomBytes(3).toString('hex')}`;
  }
}
