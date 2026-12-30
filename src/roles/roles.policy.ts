import { Policy } from '@nestjs/authorization';
import type { Types } from 'mongoose';
import { RolesService } from './roles.service.js';

interface AuthorizationUser {
  roleIds?: Types.ObjectId[];
}

@Policy()
export class RolesPolicy {
  constructor(private readonly rolesService: RolesService) {}

  hasPermission(
    user: AuthorizationUser | null,
    permission: string,
  ): Promise<boolean> {
    if (!user) {
      return Promise.resolve(false);
    }
    return this.rolesService.userHasPermission(user.roleIds, permission);
  }
}
