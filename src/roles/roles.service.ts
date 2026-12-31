import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Role, RoleDocument } from '../infrastructure/models/role.schema.js';
import { User } from '../infrastructure/models/user.schema.js';

const PERMISSION_PATTERN = /^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/;

@Injectable()
export class RolesService {
  constructor(
    @InjectModel(Role.name) private readonly roleModel: Model<Role>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
  ) {}

  async list(): Promise<RoleDocument[]> {
    return this.roleModel.find().sort({ name: 1 }).exec();
  }

  async create(
    name: string,
    permissions: string[],
    actorId: Types.ObjectId,
  ): Promise<RoleDocument> {
    const normalizedName = this.normalizeName(name);
    this.validatePermissions(permissions);

    try {
      return await this.roleModel.create({
        name: normalizedName,
        permissions: [...new Set(permissions)],
        createdBy: actorId,
        updatedBy: actorId,
      });
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException('A role with this name already exists');
      }
      throw error;
    }
  }

  async update(
    id: string,
    changes: { name?: string; permissions?: string[] },
    actorId: Types.ObjectId,
  ): Promise<RoleDocument> {
    const role = await this.findRole(id);
    if (role.name === 'admin') {
      throw new BadRequestException(
        'The built-in admin role cannot be changed',
      );
    }

    if (changes.name !== undefined) {
      changes.name = this.normalizeName(changes.name);
    }
    if (changes.permissions !== undefined) {
      this.validatePermissions(changes.permissions);
      changes.permissions = [...new Set(changes.permissions)];
    }

    try {
      Object.assign(role, changes);
      role.updatedBy = actorId;
      return await role.save();
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException('A role with this name already exists');
      }
      throw error;
    }
  }

  async assignToUser(
    userId: string,
    roleIds: string[],
    actorId: Types.ObjectId,
  ): Promise<void> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('Invalid user ID');
    }
    if (
      !Array.isArray(roleIds) ||
      roleIds.some((id) => !Types.ObjectId.isValid(id))
    ) {
      throw new BadRequestException('Role IDs must be valid MongoDB IDs');
    }

    const user = await this.userModel.findById(userId).select('_id').exec();
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const uniqueRoleIds = [...new Set(roleIds)];
    const roles = await this.roleModel
      .find({ _id: { $in: uniqueRoleIds } })
      .select('_id')
      .exec();
    if (roles.length !== uniqueRoleIds.length) {
      throw new NotFoundException('One or more roles were not found');
    }

    await this.userModel
      .findByIdAndUpdate(userId, {
        roleIds: uniqueRoleIds.map((id) => new Types.ObjectId(id)),
        updatedBy: actorId,
      })
      .exec();
  }

  async userHasPermission(
    roleIds: Types.ObjectId[] | undefined,
    permission: string,
  ): Promise<boolean> {
    if (!roleIds?.length) {
      return false;
    }

    return this.roleModel
      .exists({
        _id: { $in: roleIds },
        permissions: permission,
      })
      .then(Boolean);
  }

  private async findRole(id: string): Promise<RoleDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid role ID');
    }

    const role = await this.roleModel.findById(id).exec();
    if (!role) {
      throw new NotFoundException('Role not found');
    }
    return role;
  }

  private normalizeName(name: string): string {
    if (
      typeof name !== 'string' ||
      !/^[a-zA-Z0-9][a-zA-Z0-9 -]{1,63}$/.test(name.trim())
    ) {
      throw new BadRequestException(
        'Role name must be 2-64 characters and contain only letters, numbers, spaces, or hyphens',
      );
    }
    return name.trim().toLowerCase().replace(/\s+/g, '-');
  }

  private validatePermissions(permissions: string[]): void {
    if (
      !Array.isArray(permissions) ||
      permissions.some(
        (permission) =>
          typeof permission !== 'string' ||
          !PERMISSION_PATTERN.test(permission),
      )
    ) {
      throw new BadRequestException(
        'Each permission must use resource:action format, such as worshippers:read',
      );
    }
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    );
  }
}
