import { GlobalRole, ProfileType, UserStatus } from '../enums/auth.enum';
import {
  AnnouncementTarget,
  ContentReportStatus,
  FileScanStatus,
  HackathonMemberRole,
  HackathonStatus,
  JuryAssignmentMode,
  LanguageCode,
  LocationMode,
  NotificationChannelType,
  NotificationStatus,
  OrganizationStatus,
  OrganizationType,
  ParticipationStatus,
  ProjectVisibility,
  SubmissionStatus,
  SupportRequestStatus,
} from '../enums/domain.enum';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface FullRegisterPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  profileType: ProfileType;
  globalRole: GlobalRole.USER | GlobalRole.CLIENT_ADMIN;
  preferredLanguage?: LanguageCode;
  termsAccepted: boolean;
  privacyAccepted: boolean;
}

export interface AuthUserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  globalRole: GlobalRole;
  profileType: ProfileType;
  status: UserStatus;
  preferredLanguage: LanguageCode;
  twoFactorEnabled: boolean;
  institution?: string | null;
  city?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  isPubliclyVisible?: boolean;
}

export interface LoginOutcome {
  requiresTwoFactor?: boolean;
  requiresTwoFactorSetup?: boolean;
  message?: string;
  user?: {
    id: string;
    email: string;
    globalRole: GlobalRole;
    twoFactorEnabled?: boolean;
  };
}

export interface TwoFactorSecretResponse {
  secret: string;
  qrCodeUrl: string;
}

export interface StepUpConfirmation {
  currentPassword?: string;
  totpCode?: string;
}

export interface SessionInfo {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export interface OrganizationSummary {
  id: string;
  slug: string;
  name: string;
  type: OrganizationType;
  status: OrganizationStatus;
  description: string | null;
  logoUrl: string | null;
  contactEmail: string | null;
  websiteUrl: string | null;
  createdAt: string;
}

export interface CreateOrganizationPayload {
  name: string;
  type: OrganizationType;
  description?: string;
  logoUrl?: string;
  contactEmail?: string;
  websiteUrl?: string;
}

export interface UpdateOrganizationPayload {
  name?: string;
  type?: OrganizationType;
  description?: string;
  logoUrl?: string;
  contactEmail?: string;
  websiteUrl?: string;
}

export interface HackathonTranslationInput {
  language: LanguageCode;
  title: string;
  theme: string;
  description: string;
  rules?: string;
  faq?: string;
}

export interface HackathonPublicSummary {
  id: string;
  slug: string;
  status: HackathonStatus;
  primaryLanguage: LanguageCode;
  locationMode: LocationMode;
  location: string | null;
  bannerUrl: string | null;
  allowedProfiles: ProfileType[];
  teamSizeMin: number | null;
  teamSizeMax: number | null;
  maxTeams: number | null;
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
  startsAt: string | null;
  submissionDeadline: string | null;
  endsAt: string | null;
  evaluationStartsAt: string | null;
  evaluationEndsAt: string | null;
  resultsPublished: boolean;
  isSuspended?: boolean;
  organization?: {
    id: string;
    slug: string;
    name: string;
    logoUrl?: string | null;
  };
  translations?: HackathonTranslationInput[];
  title?: string;
  theme?: string;
  description?: string;
  rules?: string | null;
  faq?: string | null;
  resolvedLanguage?: LanguageCode;
  isFallbackLanguage?: boolean;
  resolvedTranslation?: HackathonTranslationInput | null;
  sponsors?: Array<{ id: string; name: string; logoUrl: string | null; websiteUrl: string | null; tier: string | null }>;
  prizes?: Array<{ id: string; rankMin: number | null; rankMax: number | null; isSpecial: boolean; maxWinners: number; translations: Array<{ language: LanguageCode; title: string; description?: string | null; reward?: string | null }> }>;
  announcements?: AnnouncementItem[];
}

export interface CreateHackathonPayload {
  organizationId: string;
  primaryLanguage: LanguageCode;
  locationMode: LocationMode;
  location?: string;
  bannerUrl?: string;
  translations: HackathonTranslationInput[];
}

export interface UpdateHackathonStep1Payload {
  primaryLanguage?: LanguageCode;
  locationMode?: LocationMode;
  location?: string;
  bannerUrl?: string;
  translations?: HackathonTranslationInput[];
}

export interface UpdateHackathonStep2Payload {
  allowedProfiles: ProfileType[];
  teamSizeMin?: number | null;
  teamSizeMax?: number | null;
  maxTeams?: number | null;
}

export interface UpdateHackathonStep3Payload {
  registrationOpensAt: string;
  registrationClosesAt: string;
  startsAt: string;
  submissionDeadline: string;
  endsAt: string;
  evaluationStartsAt: string;
  evaluationEndsAt: string;
  phases?: HackathonPhaseInput[];
  reason?: string;
}

export interface UpdateHackathonStep4Payload {
  translations: Array<{
    language: LanguageCode;
    rules: string;
    faq?: string;
  }>;
  sponsors?: HackathonSponsorInput[];
  resources?: HackathonResourceInput[];
}

export interface AssignHackathonStaffPayload {
  userId: string;
  role: HackathonMemberRole;
  permissionCodes?: string[];
}

export interface TeamMemberItem {
  id: string;
  userId: string;
  status: string;
  contextualRole?: { code: string; name: string };
  user?: {
    id: string;
    firstName: string;
    lastName: string;
    email?: string;
    profileType: ProfileType;
  };
}

export interface TeamSummary {
  id: string;
  name: string;
  description: string | null;
  isPublic: boolean;
  isSuspended: boolean;
  createdAt: string;
  members?: TeamMemberItem[];
}

export interface TeamInvitationItem {
  id: string;
  token: string;
  maxUses: number;
  usedCount: number;
  status: string;
  expiresAt: string;
  team?: { id: string; name: string; description: string | null };
}

export interface ParticipationItem {
  id: string;
  hackathonId: string;
  teamId: string;
  status: ParticipationStatus;
  submissionStatus: SubmissionStatus;
  waitlistPosition: number | null;
  profileValidated: boolean;
  registeredAt: string;
  team?: { id: string; name: string };
  members?: Array<{
    id: string;
    userId: string;
    user?: {
      id: string;
      firstName: string;
      lastName: string;
      profileType: ProfileType;
      city?: string | null;
    };
  }>;
}

export interface EligibilityCheckResult {
  eligible: boolean;
  reasons: string[];
  wouldWaitlist?: boolean;
}

export interface SubmissionFileItem {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  scanStatus: FileScanStatus;
  createdAt: string;
}

export interface SubmissionItem {
  id: string;
  version: number;
  title: string;
  description: string;
  codeRepoUrl: string | null;
  demoUrl: string | null;
  isCurrent: boolean;
  submittedAt: string;
  files?: SubmissionFileItem[];
}

export interface ProjectItem {
  id: string;
  hackathonId: string;
  participationId: string;
  title: string;
  description: string;
  license: string | null;
  visibility: ProjectVisibility;
  isHiddenByAdmin: boolean;
  submissions?: SubmissionItem[];
}

export interface UploadUrlResponse {
  fileId: string;
  uploadUrl: string;
  storageKey: string;
}

export interface CriterionConfigInput {
  weightPercent: number;
  tieBreakerOrder: number;
  translations: Array<{
    language: LanguageCode;
    label: string;
    description?: string;
  }>;
}

export interface UpsertEvaluationConfigPayload {
  juryQuorum: number;
  juryAssignmentMode: JuryAssignmentMode;
  criteria: CriterionConfigInput[];
}

export interface PrizeInput {
  rankMin?: number;
  rankMax?: number;
  isSpecial: boolean;
  maxWinners: number;
  translations: Array<{
    language: LanguageCode;
    title: string;
    description?: string;
    reward?: string;
  }>;
}

export interface SubmitScorePayload {
  criterionId: string;
  score: number;
  comment?: string;
  finalize: boolean;
}

export interface RankingPreviewEntry {
  participationId: string;
  teamName: string;
  projectTitle: string;
  weightedAverage: number;
  rank: number;
  juryCompletedCount: number;
  quorumReached: boolean;
}

export interface PublicResultsPayload {
  hackathonId: string;
  resultsPublished: boolean;
  ranking: RankingPreviewEntry[];
  specialLaureates: Array<{
    prizeId: string;
    participationId: string;
    teamName: string;
    prizeTitle: string;
  }>;
}

export interface OrganizerLiveSummary {
  hackathonId: string;
  status: HackathonStatus;
  serverTimeUtc: string;
  nextMilestone: { code: string; at: string | null } | null;
  counters: {
    occupiedSpots: number;
    remainingSpots: number | null;
    waitlisted: number;
    byParticipationStatus: Record<ParticipationStatus, number>;
    bySubmissionStatus: Record<SubmissionStatus, number>;
    checkedInParticipants: number;
    activeSupportRequests: number;
  };
  activityFeed: Array<{
    id: string;
    action: string;
    targetType: string;
    targetId: string | null;
    actorId: string | null;
    createdAt: string;
  }>;
}

export interface AnnouncementItem {
  id: string;
  target: AnnouncementTarget;
  isPinned: boolean;
  createdAt: string;
  translations: Array<{
    language: LanguageCode;
    title: string;
    content: string;
  }>;
}

export interface ParticipantLiveStatus {
  participationId: string;
  team: { id: string; name: string };
  participationStatus: ParticipationStatus;
  submissionStatus: SubmissionStatus;
  hackathonStatus: HackathonStatus;
  resultsPublished: boolean;
  serverTimeUtc: string;
  nextMilestone: { code: string; at: string | null } | null;
  announcements: AnnouncementItem[];
}

export interface SupportRequestItem {
  id: string;
  hackathonId: string;
  participationId: string;
  assignedMentorId: string | null;
  authorId: string;
  status: SupportRequestStatus;
  subject: string;
  message: string;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface NotificationChannelItem {
  id: string;
  channel: NotificationChannelType;
  verifiedAt: string | null;
  consentAt: string | null;
  consentRevokedAt: string | null;
  maskedIdentifier?: string;
}

export interface NotificationPreferenceItem {
  eventType: string;
  channel: NotificationChannelType;
  enabled: boolean;
}

export interface OpportunityAlertConfig {
  themes: string[];
  cities: string[];
  allowedProfiles: ProfileType[];
  locationModes: LocationMode[];
  isActive: boolean;
}

export interface InboxNotificationItem {
  id: string;
  eventType: string;
  channel: NotificationChannelType;
  status: NotificationStatus;
  subject: string | null;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface PlatformPublicStatus {
  maintenanceMode: boolean;
  maintenanceMessageFr?: string | null;
  maintenanceMessageEn?: string | null;
  activeLanguages: LanguageCode[];
}

export interface AdminFeedbackItem {
  id: string;
  userId: string;
  category: string;
  message: string;
  status: 'NEW' | 'REVIEWED' | 'RESOLVED';
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserListItem {
  id: string;
  globalRole: GlobalRole;
  status: UserStatus;
  twoFactorEnabled: boolean;
  preferredLanguage: LanguageCode;
  createdAt: string;
  profile: {
    firstName: string;
    lastName: string;
    profileType: ProfileType;
    city: string | null;
  } | null;
}

export interface AdminMetricsSummary {
  generatedAt?: string;
  usersTotal: number;
  organizationsTotal: number;
  hackathonsTotal: number;
  activeParticipations: number;
  openReports: number;
  notificationsSent24h?: number;
  notificationsFailed24h?: number;
  notificationFailureRatePct?: number;
  smsVolumeTotal?: number;
  notifications?: Array<{ channel: NotificationChannelType | null; status: NotificationStatus; _count: { id: number } }>;
  notificationsByEvent?: Array<{ eventType: string; status: NotificationStatus; _count: { id: number } }>;
  uxFunnel?: {
    verifiedUsers: number;
    teamsTotal: number;
    submittedProjects: number;
    draftProjects: number;
    verificationRatePct: number;
    submissionAbandonmentPct: number;
    clientTelemetry: {
      samplesCount: number;
      mobileSharePct: number;
      desktopSharePct: number;
      avgPageLoadMs: number;
      slowPages: Array<{ path: string; count: number; maxLoadMs: number }>;
    };
  };
  apiTelemetry?: {
    totalRequests: number;
    total4xx: number;
    total5xx: number;
    sampleCount: number;
    p50Ms: number;
    p95Ms: number;
    errorRate4xxPct: number;
    errorRate5xxPct: number;
  };
  bullmq?: {
    waiting: number;
    active: number;
    completed: number;
    failed: number;
    delayed: number;
    connected: boolean;
  };
  health?: {
    database: 'UP' | 'DOWN';
    redisQueue: 'UP' | 'STANDBY';
    encryptionKeyVersion: number;
    clamavEnabled: boolean;
  };
  operations?: {
    lastSchedulerEvent: { action: string; createdAt: string } | null;
    lastBackup: {
      artifactName: string;
      checksumSha256: string;
      verifiedRestore: boolean;
      recordedAt: string;
    } | null;
  };
  alerts?: Array<{ code: string; severity: 'WARNING' | 'CRITICAL'; message: string }>;
}

export interface AuditLogItem {
  id: string;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  organizationId: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface ContentReportItem {
  id: string;
  reporterId: string;
  targetType: string;
  targetId: string;
  reason: string;
  status: ContentReportStatus;
  createdAt: string;
}

export interface ProjectModerationMetadataItem {
  id: string;
  hackathonId: string;
  title: string;
  visibility: ProjectVisibility;
  isHiddenByAdmin: boolean;
  createdAt: string;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface UserLookupResult {
  id: string;
  firstName: string;
  lastName: string;
  profileType: ProfileType;
}

export interface OrganizationMemberItem {
  id: string;
  userId: string;
  createdAt: string;
  contextualRole: { code: string; label: string };
  permissions: string[];
  user: UserLookupResult;
}

export interface HackathonPhaseInput {
  order: number;
  startsAt: string;
  endsAt: string;
  translations: Array<{
    language: LanguageCode;
    name: string;
    description?: string;
  }>;
}

export interface HackathonSponsorInput {
  name: string;
  logoUrl?: string;
  websiteUrl?: string;
  tier?: string;
  displayOrder?: number;
}

export interface HackathonResourceInput {
  externalUrl?: string;
  translations: Array<{
    language: LanguageCode;
    title: string;
    description?: string;
  }>;
}

export interface HackathonStaffMemberItem {
  id: string;
  userId: string;
  role: HackathonMemberRole;
  contextualRole: { code: string; label: string };
  permissions: string[];
  user: UserLookupResult;
}

export interface HackathonManageDetail extends HackathonPublicSummary {
  juryQuorum: number;
  juryAssignmentMode: JuryAssignmentMode;
  phases: Array<{
    id: string;
    order: number;
    startsAt: string;
    endsAt: string;
    translations: Array<{ language: LanguageCode; name: string; description?: string | null }>;
  }>;
  resources: Array<{
    id: string;
    externalUrl: string | null;
    storageKey: string | null;
    translations: Array<{ language: LanguageCode; title: string; description?: string | null }>;
  }>;
  criteria: Array<{
    id: string;
    weightPercent: number;
    tieBreakerOrder: number;
    translations: Array<{ language: LanguageCode; label: string; description?: string | null }>;
  }>;
  members: HackathonStaffMemberItem[];
  juryAssignments: Array<{ id: string; juryMemberId: string; participationId: string }>;
  myPermissions: string[];
}

export interface OrganizationDashboardStats {
  organizationId: string;
  totalHackathons: number;
  byStatus: Record<string, number>;
  totalParticipations: number;
  acceptedParticipations: number;
  waitlistedParticipations: number;
  submittedProjects: number;
  uniqueParticipantsCount: number;
  hackathons: Array<{
    id: string;
    slug: string;
    status: HackathonStatus;
    title: string;
    participationsCount: number;
    acceptedCount: number;
    waitlistedCount: number;
    submittedCount: number;
    staffCount: number;
  }>;
}

export interface ParticipationHistoryItem {
  id: string;
  joinedAt: string;
  leftAt: string | null;
  hackathon: {
    id: string;
    slug: string;
    status: HackathonStatus;
    resultsPublished: boolean;
    translations: HackathonTranslationInput[];
  };
  participation: {
    id: string;
    status: ParticipationStatus;
    submissionStatus: SubmissionStatus;
    team: { id: string; name: string };
    laureates: Array<{
      id: string;
      rank: number | null;
      isTiedRank: boolean;
      prize: {
        id: string;
        translations: Array<{ language: LanguageCode; title: string; reward?: string | null }>;
      };
    }>;
  };
}

export interface OrganizerProjectModerationItem {
  id: string;
  title: string;
  visibility: ProjectVisibility;
  isHidden: boolean;
  createdAt: string;
  participation: {
    id: string;
    submissionStatus: SubmissionStatus;
    team: { id: string; name: string };
  };
}

export interface OrganizerAnnouncementItem {
  id: string;
  target: AnnouncementTarget;
  isPinned: boolean;
  isHidden: boolean;
  publishedAt: string;
  translations: Array<{
    language: LanguageCode;
    title: string;
    content: string;
  }>;
}
