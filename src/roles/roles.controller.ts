import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
  Get,
} from '@nestjs/common';
import { AuthorizationGuard, Can } from '@nestjs/authorization';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  AssignRolesDto,
  CreateRoleDto,
  UpdateRoleDto,
} from '../shared/dtos/role.dto.js';
import type { UserDocument } from '../infrastructure/models/user.schema.js';
import { RolesPolicy } from './roles.policy.js';
import { RolesService } from './roles.service.js';

@Controller('roles')
@ApiTags('Roles')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AuthorizationGuard)
@Can(RolesPolicy, 'hasPermission', () => ['roles:manage'])
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Post()
  @ApiOperation({ summary: 'Create a role with resource permissions' })
  @ApiCreatedResponse({ description: 'Role created' })
  create(@Body() body: CreateRoleDto, @Req() request: { user: UserDocument }) {
    return this.rolesService.create(
      body.name,
      body.permissions,
      request.user._id,
    );
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List available roles and their permissions' })
  @ApiOkResponse({ description: 'Roles returned' })
  list() {
    return this.rolesService.list();
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a role name or permissions' })
  @ApiOkResponse({ description: 'Role updated' })
  update(
    @Param('id') id: string,
    @Body() body: UpdateRoleDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.rolesService.update(id, body, request.user._id);
  }
}

@Controller('users')
@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AuthorizationGuard)
@Can(RolesPolicy, 'hasPermission', () => ['roles:manage'])
export class UserRolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Post(':id/roles')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Replace a user’s assigned roles' })
  @ApiOkResponse({ description: 'User roles updated' })
  assignRoles(
    @Param('id') id: string,
    @Body() body: AssignRolesDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.rolesService
      .assignToUser(id, body.roleIds, request.user._id)
      .then(() => ({ message: 'User roles updated' }));
  }
}
