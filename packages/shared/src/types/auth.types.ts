import { GlobalRole, ProfileType, UserStatus } from '../enums/auth.enum';

export type RegisterableRole = GlobalRole.USER | GlobalRole.CLIENT_ADMIN;

export interface RegisterPayload {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  profileType: ProfileType;
  globalRole: RegisterableRole;
}

export interface AuthenticatedUserSummary {
  id: string;
  email: string;
  globalRole: GlobalRole;
  status?: UserStatus;
}

export interface ApiMessageResponse {
  message: string;
}
