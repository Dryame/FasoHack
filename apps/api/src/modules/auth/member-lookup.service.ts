import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { GlobalRole, ProfileType, UserStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CryptoService } from '../../shared/crypto/crypto.service';

@Injectable()
export class MemberLookupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
  ) {}

  async lookupByEmail(actorId: string, actorGlobalRole: GlobalRole, email: string) {
    await this.assertAuthorizedManager(actorId, actorGlobalRole);

    const normalized = email.toLowerCase().trim();
    const emailHash = this.cryptoService.blindIndex(normalized);
    const user = await this.prisma.user.findUnique({
      where: { emailHash },
      select: {
        id: true,
        status: true,
        deletedAt: true,
        profile: {
          select: {
            firstName: true,
            lastName: true,
            profileType: true,
          },
        },
      },
    });

    if (!user || user.deletedAt !== null || user.status === UserStatus.SUSPENDED) {
      throw new NotFoundException('Aucun compte actif trouvé pour cet e-mail.');
    }

    return {
      id: user.id,
      firstName: user.profile?.firstName ?? '',
      lastName: user.profile?.lastName ?? '',
      profileType: user.profile?.profileType ?? ProfileType.STUDENT,
    };
  }

  private async assertAuthorizedManager(actorId: string, globalRole: GlobalRole): Promise<void> {
    if (globalRole === GlobalRole.CLIENT_ADMIN || globalRole === GlobalRole.SUPER_ADMIN) {
      return;
    }

    const [orgCount, hackathonCount] = await Promise.all([
      this.prisma.organizationMember.count({ where: { userId: actorId } }),
      this.prisma.hackathonMember.count({ where: { userId: actorId } }),
    ]);

    if (orgCount === 0 && hackathonCount === 0) {
      throw new ForbiddenException('Accès réservé aux administrateurs et organisateurs.');
    }
  }
}
