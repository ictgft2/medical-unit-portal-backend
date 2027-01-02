import { AuthorizationGuard, Can } from '@nestjs/authorization';
import {
  Body,
  Controller,
  Get,
  Param,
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
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { UserDocument } from '../infrastructure/models/user.schema.js';
import { RolesPolicy } from '../roles/roles.policy.js';
import {
  CompleteNursingRequestDto,
  CreateNursingServiceRecordDto,
} from '../shared/dtos/nursing.dto.js';
import { NursingService } from './nursing.service.js';

@Controller('nursing')
@ApiTags('Nursing')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AuthorizationGuard)
export class NursingController {
  constructor(private readonly nursingService: NursingService) {}

  @Get('requests')
  @Can(RolesPolicy, 'hasPermission', () => ['nursing:read'])
  @ApiOperation({ summary: 'List Nursing requests by status' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['waiting', 'in_progress', 'completed'],
  })
  @ApiOkResponse({ description: 'Nursing worklist returned' })
  listRequests(@Query('status') status?: string) {
    return this.nursingService.listRequests(status);
  }

  @Get('requests/:requestId')
  @Can(RolesPolicy, 'hasPermission', () => ['nursing:read'])
  @ApiOperation({ summary: 'Get a Nursing request' })
  @ApiOkResponse({ description: 'Nursing request returned' })
  getRequest(@Param('requestId') requestId: string) {
    return this.nursingService.getRequest(requestId);
  }

  @Post('requests/:requestId/start')
  @Can(RolesPolicy, 'hasPermission', () => ['nursing:manage'])
  @ApiOperation({ summary: 'Start a doctor-requested Nursing service' })
  @ApiOkResponse({ description: 'Nursing request marked in progress' })
  startRequest(
    @Param('requestId') requestId: string,
    @Req() request: { user: UserDocument },
  ) {
    return this.nursingService.startRequest(requestId, request.user._id);
  }

  @Post('requests/:requestId/complete')
  @Can(RolesPolicy, 'hasPermission', () => ['nursing:manage'])
  @ApiOperation({ summary: 'Record service results and complete a request' })
  @ApiOkResponse({ description: 'Nursing request completed' })
  completeRequest(
    @Param('requestId') requestId: string,
    @Body() body: CompleteNursingRequestDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.nursingService.completeRequest(
      requestId,
      body,
      request.user._id,
    );
  }

  @Get('visits/:queueEntryId/records')
  @Can(RolesPolicy, 'hasPermission', () => ['nursing:read'])
  @ApiOperation({ summary: 'List Nursing records for a visit' })
  @ApiOkResponse({ description: 'Nursing records returned' })
  listVisitRecords(@Param('queueEntryId') queueEntryId: string) {
    return this.nursingService.listVisitRecords(queueEntryId);
  }

  @Post('visits/:queueEntryId/records')
  @Can(RolesPolicy, 'hasPermission', () => ['nursing:manage'])
  @ApiOperation({
    summary: 'Record a nursing service against a queue visit',
  })
  @ApiCreatedResponse({ description: 'Nursing service record created' })
  createVisitRecord(
    @Param('queueEntryId') queueEntryId: string,
    @Body() body: CreateNursingServiceRecordDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.nursingService.createVisitRecord(
      queueEntryId,
      body,
      request.user._id,
    );
  }
}
