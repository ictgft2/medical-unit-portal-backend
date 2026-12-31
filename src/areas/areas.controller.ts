import { AuthorizationGuard, Can } from '@nestjs/authorization';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CreateAreaDto, UpdateAreaDto } from '../shared/dtos/area.dto.js';
import { RolesPolicy } from '../roles/roles.policy.js';
import { AreasService } from './areas.service.js';
import type { UserDocument } from '../infrastructure/models/user.schema.js';

@Controller('areas')
@ApiTags('Areas')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AuthorizationGuard)
export class AreasController {
  constructor(private readonly areasService: AreasService) {}

  @Post()
  @Can(RolesPolicy, 'hasPermission', () => ['areas:create'])
  @ApiOperation({ summary: 'Create an area' })
  @ApiCreatedResponse({ description: 'Area created' })
  create(@Body() body: CreateAreaDto, @Req() request: { user: UserDocument }) {
    return this.areasService.create(body, request.user._id);
  }

  @Get()
  @Can(RolesPolicy, 'hasPermission', () => ['areas:read'])
  @ApiOperation({ summary: 'List areas' })
  @ApiOkResponse({ description: 'Areas returned' })
  list() {
    return this.areasService.list();
  }

  @Get(':id')
  @Can(RolesPolicy, 'hasPermission', () => ['areas:read'])
  @ApiOperation({ summary: 'Get an area by ID' })
  @ApiOkResponse({ description: 'Area returned' })
  get(@Param('id') id: string) {
    return this.areasService.get(id);
  }

  @Patch(':id')
  @Can(RolesPolicy, 'hasPermission', () => ['areas:update'])
  @ApiOperation({ summary: 'Update an area' })
  @ApiOkResponse({ description: 'Area updated' })
  update(
    @Param('id') id: string,
    @Body() body: UpdateAreaDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.areasService.update(id, body, request.user._id);
  }

  @Delete(':id')
  @Can(RolesPolicy, 'hasPermission', () => ['areas:delete'])
  @ApiOperation({ summary: 'Delete an area without linked zones' })
  @ApiOkResponse({ description: 'Area deleted' })
  delete(@Param('id') id: string, @Req() request: { user: UserDocument }) {
    return this.areasService.delete(id, request.user._id);
  }
}
