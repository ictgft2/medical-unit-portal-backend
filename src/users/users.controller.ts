import { AuthorizationGuard, Can } from '@nestjs/authorization';
import {
  Controller,
  Get,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { UserDocument } from '../infrastructure/models/user.schema.js';
import { RolesPolicy } from '../roles/roles.policy.js';

@Controller('users')
@ApiTags('Users')
@ApiBearerAuth()
export class UsersController {
  @Get('me')
  @UseGuards(AuthGuard('jwt'), AuthorizationGuard)
  @Can(RolesPolicy, 'hasPermission', () => ['users:read'])
  @ApiOperation({ summary: 'Get the signed-in user profile' })
  @ApiOkResponse({ description: 'Current user profile returned' })
  getCurrentUser(@Req() request: { user: UserDocument }) {
    const user = request.user;
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      roleIds: user.roleIds,
    };
  }
}
