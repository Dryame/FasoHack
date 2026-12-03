export enum OrganizationType {
  UNIVERSITY = 'UNIVERSITY',
  COMPANY = 'COMPANY',
  STARTUP = 'STARTUP',
  OTHER = 'OTHER',
}

export enum OrganizationStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
}

export enum LanguageCode {
  FR = 'FR',
  EN = 'EN',
}

export enum LocationMode {
  ONSITE = 'ONSITE',
  ONLINE = 'ONLINE',
  HYBRID = 'HYBRID',
}

export enum HackathonStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  REGISTRATION_OPEN = 'REGISTRATION_OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  EVALUATION = 'EVALUATION',
  CLOSED = 'CLOSED',
  RESULTS_PUBLISHED = 'RESULTS_PUBLISHED',
  ARCHIVED = 'ARCHIVED',
  CANCELLED = 'CANCELLED',
}

export enum JuryAssignmentMode {
  ALL = 'ALL',
  MANUAL = 'MANUAL',
}

export enum HackathonMemberRole {
  ORGANIZER = 'ORGANIZER',
  JURY = 'JURY',
  MENTOR = 'MENTOR',
}

export enum ParticipationStatus {
  REGISTERED = 'REGISTERED',
  WAITLISTED = 'WAITLISTED',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  WITHDRAWN = 'WITHDRAWN',
  CANCELLED = 'CANCELLED',
}

export enum SubmissionStatus {
  NOT_SUBMITTED = 'NOT_SUBMITTED',
  SUBMITTED = 'SUBMITTED',
  NOT_SUBMITTED_AFTER_DEADLINE = 'NOT_SUBMITTED_AFTER_DEADLINE',
  LOCKED = 'LOCKED',
}

export enum FileScanStatus {
  PENDING = 'PENDING',
  CLEAN = 'CLEAN',
  INFECTED = 'INFECTED',
  ERROR = 'ERROR',
}

export enum ProjectVisibility {
  PRIVATE = 'PRIVATE',
  TEAM = 'TEAM',
  PUBLIC = 'PUBLIC',
}

export enum SupportRequestStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  CANCELLED = 'CANCELLED',
}

export enum AnnouncementTarget {
  ALL = 'ALL',
  ACCEPTED = 'ACCEPTED',
  WAITLISTED = 'WAITLISTED',
}

export enum NotificationChannelType {
  EMAIL = 'EMAIL',
  SMS = 'SMS',
  WHATSAPP = 'WHATSAPP',
}

export enum NotificationStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  RETRYING = 'RETRYING',
}

export enum ContentReportStatus {
  OPEN = 'OPEN',
  REVIEWED = 'REVIEWED',
  DISMISSED = 'DISMISSED',
  ACTIONED = 'ACTIONED',
}

export const NOTIFICATION_EVENT_TYPES = [
  'INVITATION',
  'PARTICIPATION_STATUS',
  'WAITLIST_DECISION',
  'ANNOUNCEMENT',
  'MILESTONE_REMINDER',
  'RESULTS_PUBLISHED',
  'NEW_OPPORTUNITY',
] as const;

export type NotificationEventType = (typeof NOTIFICATION_EVENT_TYPES)[number];

export const ORGANIZATION_PERMISSIONS = [
  'hackathon.create',
  'organisation.members.manage',
  'organisation.audit.read',
] as const;

export const HACKATHON_PERMISSIONS = [
  'hackathon.update',
  'hackathon.publish',
  'hackathon.cancel',
  'hackathon.archive',
  'hackathon.delete_draft',
  'hackathon.staff.manage',
  'hackathon.participants.manage',
  'hackathon.checkin.manage',
  'hackathon.monitor',
  'hackathon.criteria.manage',
  'results.publish',
  'results.publish_details',
  'evaluation.score',
  'support.handle',
] as const;

export const TEAM_PERMISSIONS = [
  'team.update',
  'team.delete',
  'team.transfer_owner',
  'team.members.manage',
  'team.permissions.manage',
  'team.invite',
  'team.register',
  'project.manage',
  'project.visibility',
  'project.view_private',
  'submission.create',
] as const;
