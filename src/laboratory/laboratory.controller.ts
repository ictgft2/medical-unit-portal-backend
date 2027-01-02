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
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { UserDocument } from '../infrastructure/models/user.schema.js';
import { RolesPolicy } from '../roles/roles.policy.js';
import { UpdateLaboratoryResultDto } from '../shared/dtos/laboratory.dto.js';
import { LaboratoryService } from './laboratory.service.js';

@Controller('laboratory')
@ApiTags('Laboratory')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AuthorizationGuard)
export class LaboratoryController {
  constructor(private readonly laboratoryService: LaboratoryService) {}

  @Get('requests')
  @Can(RolesPolicy, 'hasPermission', () => ['laboratory:read'])
  @ApiOperation({
    summary: 'List laboratory requests by queue status',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['waiting', 'in_progress', 'completed'],
  })
  @ApiOkResponse({ description: 'Laboratory worklist returned' })
  list(@Query('status') status?: string) {
    return this.laboratoryService.list(status);
  }

  @Get('requests/:requestId')
  @Can(RolesPolicy, 'hasPermission', () => ['laboratory:read'])
  @ApiOperation({ summary: 'Get a laboratory request' })
  @ApiOkResponse({ description: 'Laboratory request returned' })
  get(@Param('requestId') requestId: string) {
    return this.laboratoryService.get(requestId);
  }

  @Post('requests/:requestId/confirm-identity')
  @Can(RolesPolicy, 'hasPermission', () => ['laboratory:manage'])
  @ApiOperation({
    summary: 'Confirm worshipper identity and begin processing',
  })
  @ApiOkResponse({ description: 'Identity confirmed' })
  confirmIdentity(
    @Param('requestId') requestId: string,
    @Req() request: { user: UserDocument },
  ) {
    return this.laboratoryService.confirmIdentity(requestId, request.user._id);
  }

  @Post('requests/:requestId/sample-collection')
  @Can(RolesPolicy, 'hasPermission', () => ['laboratory:manage'])
  @ApiOperation({ summary: 'Record sample collection' })
  @ApiOkResponse({ description: 'Sample collection recorded' })
  recordSampleCollection(
    @Param('requestId') requestId: string,
    @Req() request: { user: UserDocument },
  ) {
    return this.laboratoryService.recordSampleCollection(
      requestId,
      request.user._id,
    );
  }

  @Patch('requests/:requestId/result')
  @Can(RolesPolicy, 'hasPermission', () => ['laboratory:manage'])
  @ApiOperation({ summary: 'Save or edit a laboratory result draft' })
  @ApiOkResponse({ description: 'Laboratory result draft saved' })
  saveResult(
    @Param('requestId') requestId: string,
    @Body() body: UpdateLaboratoryResultDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.laboratoryService.saveResult(requestId, body, request.user._id);
  }

  @Post('requests/:requestId/submit')
  @Can(RolesPolicy, 'hasPermission', () => ['laboratory:manage'])
  @ApiOperation({
    summary: 'Submit the result and complete the laboratory request',
  })
  @ApiOkResponse({ description: 'Laboratory result submitted' })
  submitResult(
    @Param('requestId') requestId: string,
    @Req() request: { user: UserDocument },
  ) {
    return this.laboratoryService.submitResult(requestId, request.user._id);
  }
}
