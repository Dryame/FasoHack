// RG02 : Rôles globaux de la plateforme
export enum GlobalRole {
  USER = 'USER',
  CLIENT_ADMIN = 'CLIENT_ADMIN',
  SUPER_ADMIN = 'SUPER_ADMIN',
}

export enum UserStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
}

// Section 2.3 : Types de profil ciblés au Burkina Faso
export enum ProfileType {
  STUDENT = 'STUDENT',
  PUPIL = 'PUPIL',
  SELF_TAUGHT = 'SELF_TAUGHT',
  STARTUP = 'STARTUP',
}

export enum Scope {
  TEAM = 'TEAM',
  HACKATHON = 'HACKATHON',
  ORGANIZATION = 'ORGANIZATION',
  PLATFORM = 'PLATFORM',
}
