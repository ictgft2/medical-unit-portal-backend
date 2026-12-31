import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateRoleDto {
  @ApiProperty({ example: 'clinic-manager' })
  name: string;

  @ApiProperty({
    type: [String],
    example: ['worshippers:read', 'appointments:update'],
    description: 'Permissions in resource:action format',
  })
  permissions: string[];
}

export class UpdateRoleDto {
  @ApiPropertyOptional({ example: 'clinic-manager' })
  name?: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['worshippers:read', 'appointments:update'],
    description: 'Permissions in resource:action format',
  })
  permissions?: string[];
}

export class AssignRolesDto {
  @ApiProperty({
    type: [String],
    example: ['665f1a4bb8f4e2c6d334a123'],
    description: 'Role IDs to assign. An empty array removes all roles.',
  })
  roleIds: string[];
}
