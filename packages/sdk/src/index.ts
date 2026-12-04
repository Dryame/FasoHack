import type {
  AdminFeedbackItem,
  AdminMetricsSummary,
  AdminUserListItem,
  AnnouncementTarget,
  ApiMessageResponse,
  AssignHackathonStaffPayload,
  AuditLogItem,
  AuthUserProfile,
  ContentReportItem,
  ContentReportStatus,
  CreateHackathonPayload,
  CreateOrganizationPayload,
  EligibilityCheckResult,
  FullRegisterPayload,
  HackathonManageDetail,
  HackathonPublicSummary,
  HackathonStatus,
  InboxNotificationItem,
  LanguageCode,
  LocationMode,
  LoginOutcome,
  LoginPayload,
  NotificationChannelItem,
  NotificationChannelType,
  NotificationPreferenceItem,
  OpportunityAlertConfig,
  OrganizationDashboardStats,
  OrganizationMemberItem,
  OrganizationSummary,
  OrganizerAnnouncementItem,
  OrganizerProjectModerationItem,
  ParticipationHistoryItem,
  OrganizerLiveSummary,
  ParticipantLiveStatus,
  ParticipationItem,
  ParticipationStatus,
  PlatformPublicStatus,
  PrizeInput,
  ProfileType,
  ProjectItem,
  ProjectModerationMetadataItem,
  ProjectVisibility,
  PublicResultsPayload,
  RankingPreviewEntry,
  SessionInfo,
  StepUpConfirmation,
  SubmissionFileItem,
  SubmissionItem,
  SubmitScorePayload,
  SupportRequestItem,
  TeamInvitationItem,
  TeamSummary,
  TwoFactorSecretResponse,
  UpdateHackathonStep1Payload,
  UpdateHackathonStep2Payload,
  UpdateHackathonStep3Payload,
  UpdateHackathonStep4Payload,
  UpdateOrganizationPayload,
  PaginatedResult,
  UploadUrlResponse,
  UpsertEvaluationConfigPayload,
  UserLookupResult,
} from '@fasohack/shared';
import { ClientConfig, FasoHackApiError, HttpTransport } from './http';

export { FasoHackApiError };
export type { ClientConfig };

function buildQuery(params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, v);
  }
  const q = sp.toString();
  return q ? `?${q}` : '';
}

export function createFasoHackClient(config: ClientConfig) {
  const http = new HttpTransport(config);

  return {
    auth: {
      register: (body: FullRegisterPayload) =>
        http.request<ApiMessageResponse>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
      verifyEmail: (token: string) =>
        http.request<ApiMessageResponse>('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) }),
      resendVerification: (email: string) =>
        http.request<ApiMessageResponse>('/auth/resend-verification', { method: 'POST', body: JSON.stringify({ email }) }),
      login: (body: LoginPayload) =>
        http.request<LoginOutcome>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
      generate2fa: () =>
        http.request<TwoFactorSecretResponse>('/auth/2fa/generate', { method: 'POST' }),
      enable2fa: (code: string) =>
        http.request<LoginOutcome>('/auth/2fa/enable', { method: 'POST', body: JSON.stringify({ code }) }),
      verify2fa: (code: string) =>
        http.request<LoginOutcome>('/auth/2fa/verify', { method: 'POST', body: JSON.stringify({ code }) }),
      logout: () => http.request<ApiMessageResponse>('/auth/logout', { method: 'POST' }),
      me: () => http.request<AuthUserProfile>('/auth/me'),
      listSessions: () => http.request<SessionInfo[]>('/auth/sessions'),
      revokeSession: (sessionId: string) =>
        http.request<ApiMessageResponse>(`/auth/sessions/${sessionId}`, { method: 'DELETE' }),
      revokeAllSessions: () =>
        http.request<ApiMessageResponse>('/auth/sessions', { method: 'DELETE' }),
      forgotPassword: (email: string) =>
        http.request<ApiMessageResponse>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
      resetPassword: (token: string, newPassword: string) =>
        http.request<ApiMessageResponse>('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token, newPassword }),
        }),
      upgradeToClientAdmin: (code: string) =>
        http.request<LoginOutcome>('/auth/upgrade-client-admin', { method: 'POST', body: JSON.stringify({ code }) }),
      lookupMemberByEmail: (email: string) =>
        http.request<UserLookupResult>('/auth/users/lookup', { method: 'POST', body: JSON.stringify({ email }) }),
      changePassword: (body: { currentPassword: string; newPassword: string; totpCode?: string }) =>
        http.request<ApiMessageResponse>('/auth/change-password', { method: 'POST', body: JSON.stringify(body) }),
      changeEmail: (body: { newEmail: string } & StepUpConfirmation) =>
        http.request<ApiMessageResponse>('/auth/change-email', { method: 'POST', body: JSON.stringify(body) }),
      verifyEmailChange: (token: string) =>
        http.request<ApiMessageResponse>('/auth/verify-email-change', { method: 'POST', body: JSON.stringify({ token }) }),
      exportMyData: () => http.requestBlob('/auth/me/export'),
      anonymize: (confirmation: StepUpConfirmation) =>
        http.request<ApiMessageResponse>('/auth/anonymize', { method: 'POST', body: JSON.stringify(confirmation) }),
    },

    organizations: {
      create: (body: CreateOrganizationPayload) =>
        http.request<OrganizationSummary>('/organizations', { method: 'POST', body: JSON.stringify(body) }),
      listMine: () => http.request<OrganizationSummary[]>('/organizations/mine'),
      getPublic: (slug: string) => http.request<OrganizationSummary>(`/organizations/${encodeURIComponent(slug)}`),
      update: (id: string, body: UpdateOrganizationPayload) =>
        http.request<OrganizationSummary>(`/organizations/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
      listMembers: (id: string) =>
        http.request<{ myPermissions: string[]; members: OrganizationMemberItem[] }>(`/organizations/${id}/members`),
      addMember: (id: string, body: { userId: string; roleCode: 'ORG_ADMIN' | 'ORG_MEMBER'; permissionCodes?: string[] }) =>
        http.request<unknown>(`/organizations/${id}/members`, { method: 'POST', body: JSON.stringify(body) }),
      updateMemberPermissions: (id: string, memberId: string, permissionCodes: string[]) =>
        http.request<unknown>(`/organizations/${id}/members/${memberId}/permissions`, {
          method: 'PATCH',
          body: JSON.stringify({ permissionCodes }),
        }),
      removeMember: (id: string, memberId: string) =>
        http.request<ApiMessageResponse>(`/organizations/${id}/members/${memberId}`, { method: 'DELETE' }),
      getDashboard: (id: string) =>
        http.request<OrganizationDashboardStats>(`/organizations/${id}/dashboard`),
      getAuditLogs: (id: string) => http.request<AuditLogItem[]>(`/organizations/${id}/audit`),
    },

    hackathons: {
      listPublic: (filters?: {
        status?: HackathonStatus;
        locationMode?: LocationMode;
        profile?: ProfileType;
        search?: string;
      }) =>
        http.request<HackathonPublicSummary[]>(
          `/hackathons${buildQuery({
            status: filters?.status,
            locationMode: filters?.locationMode,
            profile: filters?.profile,
            search: filters?.search,
          })}`,
        ),
      listDirectory: (filters?: {
        status?: HackathonStatus;
        locationMode?: LocationMode;
        profile?: ProfileType;
        search?: string;
        page?: number;
        limit?: number;
      }) =>
        http.request<PaginatedResult<HackathonPublicSummary>>(
          `/hackathons/directory${buildQuery({
            status: filters?.status,
            locationMode: filters?.locationMode,
            profile: filters?.profile,
            search: filters?.search,
            page: filters?.page ? String(filters.page) : undefined,
            limit: filters?.limit ? String(filters.limit) : undefined,
          })}`,
        ),
      listMine: () => http.request<HackathonPublicSummary[]>('/hackathons/mine'),
      getManageDetail: (id: string) => http.request<HackathonManageDetail>(`/hackathons/manage/${id}`),
      getPublicBySlug: (slug: string) =>
        http.request<HackathonPublicSummary>(`/hackathons/${encodeURIComponent(slug)}`),
      create: (body: CreateHackathonPayload) =>
        http.request<HackathonPublicSummary>('/hackathons', { method: 'POST', body: JSON.stringify(body) }),
      duplicate: (id: string) =>
        http.request<HackathonPublicSummary>(`/hackathons/${id}/duplicate`, { method: 'POST' }),
      updateStep1: (id: string, body: UpdateHackathonStep1Payload) =>
        http.request<HackathonPublicSummary>(`/hackathons/${id}/steps/1`, { method: 'PATCH', body: JSON.stringify(body) }),
      updateStep2: (id: string, body: UpdateHackathonStep2Payload) =>
        http.request<HackathonPublicSummary>(`/hackathons/${id}/steps/2`, { method: 'PATCH', body: JSON.stringify(body) }),
      updateStep3: (id: string, body: UpdateHackathonStep3Payload) =>
        http.request<HackathonPublicSummary>(`/hackathons/${id}/steps/3`, { method: 'PATCH', body: JSON.stringify(body) }),
      updateStep4: (id: string, body: UpdateHackathonStep4Payload) =>
        http.request<HackathonPublicSummary>(`/hackathons/${id}/steps/4`, { method: 'PATCH', body: JSON.stringify(body) }),
      assignStaff: (id: string, body: AssignHackathonStaffPayload) =>
        http.request<unknown>(`/hackathons/${id}/staff`, { method: 'PUT', body: JSON.stringify(body) }),
      removeStaff: (id: string, memberId: string) =>
        http.request<ApiMessageResponse>(`/hackathons/${id}/staff/${memberId}`, { method: 'DELETE' }),
      updateEvaluationConfig: (id: string, body: UpsertEvaluationConfigPayload) =>
        http.request<unknown>(`/hackathons/${id}/evaluation-config`, { method: 'PUT', body: JSON.stringify(body) }),
      publish: (id: string) =>
        http.request<HackathonPublicSummary>(`/hackathons/${id}/publish`, { method: 'POST' }),
      transitionPhase: (id: string, targetStatus: HackathonStatus) =>
        http.request<HackathonPublicSummary>(`/hackathons/${id}/phase`, {
          method: 'POST',
          body: JSON.stringify({ targetStatus }),
        }),
      cancel: (id: string, reason: string) =>
        http.request<HackathonPublicSummary>(`/hackathons/${id}/cancel`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        }),
      archive: (id: string) =>
        http.request<HackathonPublicSummary>(`/hackathons/${id}/archive`, { method: 'POST' }),
      deleteDraft: (id: string) =>
        http.request<ApiMessageResponse>(`/hackathons/${id}`, { method: 'DELETE' }),
    },

    teams: {
      create: (body: { name: string; description?: string; isPublic?: boolean }) =>
        http.request<TeamSummary>('/teams', { method: 'POST', body: JSON.stringify(body) }),
      listMine: () => http.request<TeamSummary[]>('/teams/me'),
      getById: (id: string) => http.request<TeamSummary>(`/teams/${id}`),
      update: (id: string, body: { name?: string; description?: string; isPublic?: boolean }) =>
        http.request<TeamSummary>(`/teams/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
      remove: (id: string, confirmation: StepUpConfirmation) =>
        http.request<ApiMessageResponse>(`/teams/${id}`, { method: 'DELETE', body: JSON.stringify(confirmation) }),
      transferOwnership: (id: string, newOwnerUserId: string) =>
        http.request<ApiMessageResponse>(`/teams/${id}/transfer-owner`, {
          method: 'POST',
          body: JSON.stringify({ newOwnerUserId }),
        }),
      updateMemberPermissions: (id: string, memberId: string, body: { promoteToAdmin?: boolean; permissionCodes: string[] }) =>
        http.request<unknown>(`/teams/${id}/members/${memberId}/permissions`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        }),
      leave: (id: string) => http.request<ApiMessageResponse>(`/teams/${id}/leave`, { method: 'POST' }),
      removeMember: (id: string, userId: string) =>
        http.request<ApiMessageResponse>(`/teams/${id}/members/${userId}`, { method: 'DELETE' }),
      createInvitation: (id: string, body: { maxUses: number; expiresAt: string }) =>
        http.request<TeamInvitationItem>(`/teams/${id}/invitations`, { method: 'POST', body: JSON.stringify(body) }),
      listInvitations: (id: string) => http.request<TeamInvitationItem[]>(`/teams/${id}/invitations`),
      revokeInvitation: (id: string, invitationId: string) =>
        http.request<ApiMessageResponse>(`/teams/${id}/invitations/${invitationId}`, { method: 'DELETE' }),
      previewInvitation: (token: string) =>
        http.request<TeamInvitationItem>(`/invitations/${encodeURIComponent(token)}`),
      acceptInvitation: (token: string) =>
        http.request<unknown>(`/invitations/${encodeURIComponent(token)}/accept`, { method: 'POST' }),
    },

    participations: {
      checkEligibility: (hackathonId: string, teamId: string) =>
        http.request<EligibilityCheckResult>(`/hackathons/${hackathonId}/eligibility/${teamId}`),
      registerTeam: (hackathonId: string, teamId: string, idempotencyKey?: string) =>
        http.request<ParticipationItem>(`/hackathons/${hackathonId}/participations`, {
          method: 'POST',
          body: JSON.stringify({ teamId }),
          idempotencyKey,
        }),
      registerSolo: (hackathonId: string, teamName?: string, idempotencyKey?: string) =>
        http.request<ParticipationItem>(`/hackathons/${hackathonId}/participations/solo`, {
          method: 'POST',
          body: JSON.stringify({ teamName }),
          idempotencyKey,
        }),
      list: (
        hackathonId: string,
        filters?: { status?: ParticipationStatus; profileType?: ProfileType; city?: string; search?: string },
      ) =>
        http.request<ParticipationItem[]>(
          `/hackathons/${hackathonId}/participations${buildQuery({
            status: filters?.status,
            profileType: filters?.profileType,
            city: filters?.city,
            search: filters?.search,
          })}`,
        ),
      exportCsv: (hackathonId: string) => http.requestText(`/hackathons/${hackathonId}/participations/export`),
      decide: (hackathonId: string, participationId: string, body: { accept: boolean; reason?: string; profileProofUrl?: string }) =>
        http.request<ParticipationItem>(`/hackathons/${hackathonId}/participations/${participationId}/decide`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      validateProfile: (hackathonId: string, participationId: string, body: { approved: boolean; profileProofUrl?: string; reason?: string }) =>
        http.request<ParticipationItem>(`/hackathons/${hackathonId}/participations/${participationId}/validate-profile`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      withdraw: (hackathonId: string, participationId: string) =>
        http.request<ParticipationItem>(`/hackathons/${hackathonId}/participations/${participationId}/withdraw`, { method: 'POST' }),
      disqualify: (hackathonId: string, participationId: string, reason: string) =>
        http.request<ParticipationItem>(`/hackathons/${hackathonId}/participations/${participationId}/disqualify`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        }),
      checkIn: (hackathonId: string, userId: string) =>
        http.request<unknown>(`/hackathons/${hackathonId}/checkins`, { method: 'POST', body: JSON.stringify({ userId }) }),
    },

    projects: {
      upsertProject: (participationId: string, body: { title: string; description: string; license?: string }) =>
        http.request<ProjectItem>(`/participations/${participationId}/project`, {
          method: 'PUT',
          body: JSON.stringify(body),
        }),
      getProject: (projectId: string) => http.request<ProjectItem>(`/projects/${projectId}`),
      updateVisibility: (projectId: string, visibility: ProjectVisibility) =>
        http.request<ProjectItem>(`/projects/${projectId}/visibility`, {
          method: 'PATCH',
          body: JSON.stringify({ visibility }),
        }),
      createSubmission: (projectId: string, body: { title: string; description: string; codeRepoUrl?: string; demoUrl?: string }) =>
        http.request<SubmissionItem>(`/projects/${projectId}/submissions`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      requestFileUpload: (submissionId: string, body: { fileName: string; mimeType: string; sizeBytes: number }) =>
        http.request<UploadUrlResponse>(`/submissions/${submissionId}/files/upload-url`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      confirmFileUpload: (fileId: string) =>
        http.request<SubmissionFileItem>(`/submission-files/${fileId}/confirm`, { method: 'POST' }),
      getFileDownloadUrl: (fileId: string) =>
        http.request<{ downloadUrl: string }>(`/submission-files/${fileId}/download-url`),
      listPublicProjects: (hackathonId: string) =>
        http.request<ProjectItem[]>(`/public/hackathons/${hackathonId}/projects`),
      getPublicProject: (projectId: string) =>
        http.request<ProjectItem>(`/public/projects/${projectId}`),
      listOrganizerProjects: (hackathonId: string) =>
        http.request<OrganizerProjectModerationItem[]>(`/hackathons/${hackathonId}/projects`),
      moderateProject: (hackathonId: string, projectId: string, isHidden: boolean, reason?: string) =>
        http.request<unknown>(`/hackathons/${hackathonId}/projects/${projectId}/moderation`, {
          method: 'PATCH',
          body: JSON.stringify({ isHidden, reason }),
        }),
    },

    evaluation: {
      upsertConfig: (hackathonId: string, body: UpsertEvaluationConfigPayload) =>
        http.request<unknown>(`/hackathons/${hackathonId}/evaluation/config`, {
          method: 'PUT',
          body: JSON.stringify(body),
        }),
      upsertPrizes: (hackathonId: string, prizes: PrizeInput[]) =>
        http.request<unknown>(`/hackathons/${hackathonId}/prizes`, {
          method: 'PUT',
          body: JSON.stringify({ prizes }),
        }),
      assignJury: (hackathonId: string, juryMemberId: string, participationId: string) =>
        http.request<unknown>(`/hackathons/${hackathonId}/jury/assignments`, {
          method: 'POST',
          body: JSON.stringify({ juryMemberId, participationId }),
        }),
      getJurySubmissions: (hackathonId: string) =>
        http.request<Array<{ participationId: string; submission: SubmissionItem; project: ProjectItem }>>(
          `/hackathons/${hackathonId}/jury/submissions`,
        ),
      submitScore: (hackathonId: string, submissionId: string, body: SubmitScorePayload) =>
        http.request<unknown>(`/hackathons/${hackathonId}/submissions/${submissionId}/scores`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      getProgress: (hackathonId: string) =>
        http.request<unknown>(`/hackathons/${hackathonId}/evaluation/progress`),
      getRankingPreview: (hackathonId: string) =>
        http.request<RankingPreviewEntry[]>(`/hackathons/${hackathonId}/evaluation/ranking-preview`),
      closeEvaluation: (hackathonId: string) =>
        http.request<unknown>(`/hackathons/${hackathonId}/evaluation/close`, { method: 'POST' }),
      assignSpecialLaureate: (hackathonId: string, prizeId: string, participationId: string) =>
        http.request<unknown>(`/hackathons/${hackathonId}/laureates/special`, {
          method: 'POST',
          body: JSON.stringify({ prizeId, participationId }),
        }),
      publishResults: (hackathonId: string, confirmation: StepUpConfirmation, idempotencyKey?: string) =>
        http.request<unknown>(`/hackathons/${hackathonId}/results/publish`, {
          method: 'POST',
          body: JSON.stringify({ confirmPublication: true, ...confirmation }),
          idempotencyKey,
        }),
      publishDetailedScores: (hackathonId: string, confirmation: StepUpConfirmation, idempotencyKey?: string) =>
        http.request<unknown>(`/hackathons/${hackathonId}/results/publish-details`, {
          method: 'POST',
          body: JSON.stringify({ confirmPublication: true, ...confirmation }),
          idempotencyKey,
        }),
      getMyTeamScores: (hackathonId: string, participationId: string) =>
        http.request<unknown>(`/hackathons/${hackathonId}/participations/${participationId}/scores`),
      remindJury: (hackathonId: string) =>
        http.request<{ remindedCount: number; totalJuries: number }>(
          `/hackathons/${hackathonId}/evaluation/remind-jury`,
          { method: 'POST' },
        ),
      exportResultsCsv: (hackathonId: string) => http.requestText(`/hackathons/${hackathonId}/results/export`),
      exportResultsPdf: (hackathonId: string) => http.requestBlob(`/hackathons/${hackathonId}/results/export.pdf`),
      getPublicResults: (hackathonId: string) =>
        http.request<PublicResultsPayload>(`/public/hackathons/${hackathonId}/results`),
    },

    realtime: {
      getOrganizerLiveSummary: (hackathonId: string) =>
        http.request<OrganizerLiveSummary>(`/hackathons/${hackathonId}/live-summary`),
      getParticipantLiveStatus: (hackathonId: string) =>
        http.request<ParticipantLiveStatus>(`/hackathons/${hackathonId}/participant-live`),
      listOrganizerAnnouncements: (hackathonId: string) =>
        http.request<OrganizerAnnouncementItem[]>(`/hackathons/${hackathonId}/announcements`),
      publishAnnouncement: (
        hackathonId: string,
        body: {
          target: AnnouncementTarget;
          isPinned?: boolean;
          translations: Array<{ language: LanguageCode; title: string; content: string }>;
        },
      ) =>
        http.request<unknown>(`/hackathons/${hackathonId}/announcements`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      moderateAnnouncement: (hackathonId: string, announcementId: string, isHidden: boolean, reason?: string) =>
        http.request<unknown>(`/hackathons/${hackathonId}/announcements/${announcementId}/moderation`, {
          method: 'PATCH',
          body: JSON.stringify({ isHidden, reason }),
        }),
    },

    support: {
      createRequest: (hackathonId: string, participationId: string, body: { subject: string; message: string }) =>
        http.request<SupportRequestItem>(`/hackathons/${hackathonId}/participations/${participationId}/support`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      listRequests: (hackathonId: string) =>
        http.request<SupportRequestItem[]>(`/hackathons/${hackathonId}/support`),
      claimRequest: (hackathonId: string, requestId: string) =>
        http.request<SupportRequestItem>(`/hackathons/${hackathonId}/support/${requestId}/claim`, { method: 'POST' }),
      resolveRequest: (hackathonId: string, requestId: string, resolutionNote: string) =>
        http.request<SupportRequestItem>(`/hackathons/${hackathonId}/support/${requestId}/resolve`, {
          method: 'POST',
          body: JSON.stringify({ resolutionNote }),
        }),
      cancelRequest: (hackathonId: string, requestId: string) =>
        http.request<SupportRequestItem>(`/hackathons/${hackathonId}/support/${requestId}/cancel`, { method: 'POST' }),
    },

    notifications: {
      getMyProfile: () => http.request<AuthUserProfile>('/profile/me'),
      updateMyProfile: (body: {
        firstName?: string;
        lastName?: string;
        profileType?: ProfileType;
        institution?: string;
        city?: string;
        bio?: string;
        avatarUrl?: string;
        preferredLanguage?: LanguageCode;
        isPubliclyVisible?: boolean;
      }) => http.request<AuthUserProfile>('/profile/me', { method: 'PATCH', body: JSON.stringify(body) }),
      getMyHistory: () => http.request<ParticipationHistoryItem[]>('/profile/me/history'),
      listChannelsAndPreferences: () =>
        http.request<{
          channels: NotificationChannelItem[];
          preferences: NotificationPreferenceItem[];
          opportunityAlert: OpportunityAlertConfig | null;
        }>('/notifications/channels'),
      registerChannel: (channel: NotificationChannelType, identifier: string) =>
        http.request<unknown>('/notifications/channels', {
          method: 'POST',
          body: JSON.stringify({ channel, identifier }),
        }),
      verifyChannel: (channel: NotificationChannelType, code: string, consentAccepted: boolean) =>
        http.request<unknown>('/notifications/channels/verify', {
          method: 'POST',
          body: JSON.stringify({ channel, code, consentAccepted }),
        }),
      revokeConsent: (channel: NotificationChannelType) =>
        http.request<ApiMessageResponse>(`/notifications/channels/${channel}/consent`, { method: 'DELETE' }),
      upsertPreference: (eventType: string, channel: NotificationChannelType, enabled: boolean) =>
        http.request<unknown>('/notifications/preferences', {
          method: 'PUT',
          body: JSON.stringify({ eventType, channel, enabled }),
        }),
      upsertOpportunityAlert: (body: OpportunityAlertConfig) =>
        http.request<OpportunityAlertConfig>('/notifications/opportunities', {
          method: 'PUT',
          body: JSON.stringify(body),
        }),
      listInbox: () => http.request<InboxNotificationItem[]>('/notifications/inbox'),
      markAsRead: (id: string) =>
        http.request<InboxNotificationItem>(`/notifications/${id}/read`, { method: 'PATCH' }),
      unsubscribeOneClick: (uid: string, eventType: string, channel: NotificationChannelType, sig: string) =>
        http.request<{ unsubscribed: boolean; message: string }>(
          `/notifications/unsubscribe${buildQuery({ uid, eventType, channel, sig })}`,
          { method: 'POST' },
        ),
    },

    admin: {
      getPublicPlatformStatus: () => http.request<PlatformPublicStatus>('/public/platform-status'),
      submitFeedback: (category: string, message: string) =>
        http.request<ApiMessageResponse>('/feedback', {
          method: 'POST',
          body: JSON.stringify({ category, message }),
        }),
      createReport: (targetType: string, targetId: string, reason: string) =>
        http.request<ContentReportItem>('/reports', {
          method: 'POST',
          body: JSON.stringify({ targetType, targetId, reason }),
        }),
      getMetrics: () => http.request<AdminMetricsSummary>('/admin/metrics'),
      listUsers: (search?: string) =>
        http.request<AdminUserListItem[]>(`/admin/users${buildQuery({ search })}`),
      forcePasswordReset: (id: string) =>
        http.request<ApiMessageResponse>(`/admin/users/${id}/force-password-reset`, { method: 'POST' }),
      queryAuditLogs: (query?: { actorId?: string; action?: string; targetType?: string }) =>
        http.request<AuditLogItem[]>(
          `/admin/audit-logs${buildQuery({
            actorId: query?.actorId,
            action: query?.action,
            targetType: query?.targetType,
          })}`,
        ),
      suspendOrganization: (id: string, reason: string) =>
        http.request<unknown>(`/admin/organizations/${id}/suspend`, { method: 'POST', body: JSON.stringify({ reason }) }),
      unsuspendOrganization: (id: string) =>
        http.request<unknown>(`/admin/organizations/${id}/unsuspend`, { method: 'POST' }),
      suspendHackathon: (id: string, reason: string) =>
        http.request<unknown>(`/admin/hackathons/${id}/suspend`, { method: 'POST', body: JSON.stringify({ reason }) }),
      unsuspendHackathon: (id: string) =>
        http.request<unknown>(`/admin/hackathons/${id}/unsuspend`, { method: 'POST' }),
      suspendUser: (id: string, reason: string) =>
        http.request<unknown>(`/admin/users/${id}/suspend`, { method: 'POST', body: JSON.stringify({ reason }) }),
      unsuspendUser: (id: string) =>
        http.request<unknown>(`/admin/users/${id}/unsuspend`, { method: 'POST' }),
      setMaintenanceMode: (enabled: boolean, messageFr?: string, messageEn?: string) =>
        http.request<PlatformPublicStatus>('/admin/settings/maintenance', {
          method: 'PUT',
          body: JSON.stringify({ enabled, messageFr, messageEn }),
        }),
      updatePlatformBounds: (body: {
        maxFilesPerSubmission: number;
        maxFileSizeMb: number;
        allowedFileFormats: string[];
        activeLanguages: LanguageCode[];
      }) => http.request<unknown>('/admin/settings/bounds', { method: 'PUT', body: JSON.stringify(body) }),
      listReports: () => http.request<ContentReportItem[]>('/admin/reports'),
      handleReport: (id: string, status: ContentReportStatus, hidePublicTarget?: boolean) =>
        http.request<ContentReportItem>(`/admin/reports/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status, hidePublicTarget }),
        }),
      getModerationProjectsMetadata: (hackathonId?: string) =>
        http.request<ProjectModerationMetadataItem[]>(
          `/admin/moderation/projects-metadata${buildQuery({ hackathonId })}`,
        ),
      listFeedbacks: () => http.request<AdminFeedbackItem[]>('/admin/feedbacks'),
      handleFeedback: (id: string, status: 'NEW' | 'REVIEWED' | 'RESOLVED', adminNote?: string) =>
        http.request<AdminFeedbackItem>(`/admin/feedbacks/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status, adminNote }),
        }),
      recordBackupStatus: (artifactName: string, checksumSha256: string, verifiedRestore: boolean) =>
        http.request<unknown>('/admin/operations/backup-record', {
          method: 'POST',
          body: JSON.stringify({ artifactName, checksumSha256, verifiedRestore }),
        }),
      rotateEncryptionKeys: () =>
        http.request<{ targetVersion: number; rotatedChannels: number; rotatedTwoFactorSecrets: number }>(
          '/admin/security/rotate-keys',
          { method: 'POST' },
        ),
      recordUxTelemetry: (pathName: string, loadMs: number, deviceType: 'MOBILE' | 'DESKTOP') =>
        http.request<{ recorded: boolean }>('/telemetry/ux', {
          method: 'POST',
          body: JSON.stringify({ path: pathName, loadMs, deviceType }),
        }),
    },
  };
}

export type FasoHackSdk = ReturnType<typeof createFasoHackClient>;
