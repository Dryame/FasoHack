import { SetMetadata } from '@nestjs/common';
import { GlobalRole } from '@prisma/client';

export const IS_PUBLIC_KEY = 'isPublic';
export const ALLOW_CHALLENGE_KEY = 'allowTwoFactorChallenge';
export const REQUIRED_ROLES_KEY = 'requiredGlobalRoles';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const AllowTwoFactorChallenge = () => SetMetadata(ALLOW_CHALLENGE_KEY, true);
export const RequireGlobalRoles = (...roles: GlobalRole[]) => SetMetadata(REQUIRED_ROLES_KEY, roles);
