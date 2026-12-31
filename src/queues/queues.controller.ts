import { AuthorizationGuard, Can } from '@nestjs/authorization';
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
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
import type { UserDocument } from '../infrastructure/models/user.schema.js';
import { RolesPolicy } from '../roles/roles.policy.js';
import { CreateQueueEntryDto } from '../shared/dtos/create-queue-entry.dto.js';
import { QueuesService } from './queues.service.js';

@Controller('queues')
@ApiTags('Queues')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AuthorizationGuard)
export class QueuesController {
  constructor(private readonly queuesService: QueuesService) {}

  @Post()
  @Can(RolesPolicy, 'hasPermission', () => ['queues:create'])
  @ApiOperation({ summary: 'Add a worshipper to today’s queue' })
  @ApiCreatedResponse({ description: 'Queue entry created' })
  enqueue(
    @Body() body: CreateQueueEntryDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.queuesService.enqueue(body.worshipperId, request.user._id);
  }

  @Get()
  @Can(RolesPolicy, 'hasPermission', () => ['queues:read'])
  @ApiOperation({ summary: 'List queue entries for a date (today by default)' })
  @ApiOkResponse({ description: 'Queue entries returned' })
  list(@Query('date') date?: string) {
    return this.queuesService.list(date);
  }

  @Get(':id')
  @Can(RolesPolicy, 'hasPermission', () => ['queues:read'])
  @ApiOperation({ summary: 'Get a queue entry' })
  @ApiOkResponse({ description: 'Queue entry returned' })
  get(@Param('id') id: string) {
    return this.queuesService.get(id);
  }

  @Post('call-next')
  @Can(RolesPolicy, 'hasPermission', () => ['queues:manage'])
  @ApiOperation({ summary: 'Start attending to the next waiting worshipper' })
  @ApiOkResponse({ description: 'Next worshipper marked in progress' })
  callNext(@Req() request: { user: UserDocument }) {
    return this.queuesService.callNext(request.user._id);
  }

  @Patch(':id/hold')
  @Can(RolesPolicy, 'hasPermission', () => ['queues:manage'])
  @ApiOperation({ summary: 'Put an in-progress queue entry on hold' })
  @ApiOkResponse({ description: 'Queue entry put on hold' })
  hold(@Param('id') id: string, @Req() request: { user: UserDocument }) {
    return this.queuesService.hold(id, request.user._id);
  }

  @Patch(':id/resume')
  @Can(RolesPolicy, 'hasPermission', () => ['queues:manage'])
  @ApiOperation({ summary: 'Resume an on-hold queue entry' })
  @ApiOkResponse({ description: 'Queue entry resumed' })
  resume(@Param('id') id: string, @Req() request: { user: UserDocument }) {
    return this.queuesService.resume(id, request.user._id);
  }

  @Patch(':id/complete')
  @Can(RolesPolicy, 'hasPermission', () => ['queues:manage'])
  @ApiOperation({ summary: 'Complete an in-service queue entry' })
  @ApiOkResponse({ description: 'Queue entry completed' })
  complete(@Param('id') id: string, @Req() request: { user: UserDocument }) {
    return this.queuesService.complete(id, request.user._id);
  }
}
