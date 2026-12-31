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
import { RolesPolicy } from '../roles/roles.policy.js';
import { CreateZoneDto, UpdateZoneDto } from '../shared/dtos/zone.dto.js';
import type { UserDocument } from '../infrastructure/models/user.schema.js';
import { ZonesService } from './zones.service.js';

@Controller('zones')
@ApiTags('Zones')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AuthorizationGuard)
export class ZonesController {
  constructor(private readonly zonesService: ZonesService) {}

  @Post()
  @Can(RolesPolicy, 'hasPermission', () => ['zones:create'])
  @ApiOperation({ summary: 'Create a zone' })
  @ApiCreatedResponse({ description: 'Zone created' })
  create(@Body() body: CreateZoneDto, @Req() request: { user: UserDocument }) {
    return this.zonesService.create(body, request.user._id);
  }

  @Get()
  @Can(RolesPolicy, 'hasPermission', () => ['zones:read'])
  @ApiOperation({ summary: 'List zones' })
  @ApiOkResponse({ description: 'Zones returned' })
  list() {
    return this.zonesService.list();
  }

  @Get(':id')
  @Can(RolesPolicy, 'hasPermission', () => ['zones:read'])
  @ApiOperation({ summary: 'Get a zone by ID' })
  @ApiOkResponse({ description: 'Zone returned' })
  get(@Param('id') id: string) {
    return this.zonesService.get(id);
  }

  @Patch(':id')
  @Can(RolesPolicy, 'hasPermission', () => ['zones:update'])
  @ApiOperation({ summary: 'Update a zone' })
  @ApiOkResponse({ description: 'Zone updated' })
  update(
    @Param('id') id: string,
    @Body() body: UpdateZoneDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.zonesService.update(id, body, request.user._id);
  }

  @Delete(':id')
  @Can(RolesPolicy, 'hasPermission', () => ['zones:delete'])
  @ApiOperation({ summary: 'Delete a zone' })
  @ApiOkResponse({ description: 'Zone deleted' })
  delete(@Param('id') id: string, @Req() request: { user: UserDocument }) {
    return this.zonesService.delete(id, request.user._id);
  }
}
