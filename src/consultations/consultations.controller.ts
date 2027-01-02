import { AuthorizationGuard, Can } from '@nestjs/authorization';
import {
  Body,
  Controller,
  Delete,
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
import {
  CreateConsultationRequestDto,
  UpdateConsultationRequestDto,
} from '../shared/dtos/consultation-request.dto.js';
import {
  CreateConsultationDto,
  UpdateConsultationDto,
} from '../shared/dtos/consultation.dto.js';
import {
  CreatePrescriptionDto,
  UpdatePrescriptionAvailabilityDto,
  UpdatePrescriptionDto,
} from '../shared/dtos/prescription.dto.js';
import {
  CreateMedicalHistoryEntryDto,
  UpdateMedicalHistoryEntryDto,
} from '../shared/dtos/medical-history.dto.js';
import { ConsultationsService } from './consultations.service.js';

@Controller('consultations')
@ApiTags('Consultations')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AuthorizationGuard)
export class ConsultationsController {
  constructor(private readonly consultationsService: ConsultationsService) {}

  @Post()
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:manage'])
  @ApiOperation({ summary: 'Start a consultation from an active queue entry' })
  @ApiCreatedResponse({ description: 'Consultation created' })
  create(
    @Body() body: CreateConsultationDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.consultationsService.create(body, request.user._id);
  }

  @Get()
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:read'])
  @ApiOperation({ summary: 'List consultations, optionally by worshipper' })
  @ApiOkResponse({ description: 'Consultations returned' })
  list(@Query('worshipperId') worshipperId?: string) {
    return this.consultationsService.list(worshipperId);
  }

  @Get(':id/context')
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:read'])
  @ApiOperation({
    summary: 'Get current clinical context, previous visits, and results',
  })
  @ApiOkResponse({ description: 'Clinical context returned' })
  context(@Param('id') id: string) {
    return this.consultationsService.context(id);
  }

  @Get(':id')
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:read'])
  @ApiOperation({ summary: 'Get a consultation' })
  @ApiOkResponse({ description: 'Consultation returned' })
  get(@Param('id') id: string) {
    return this.consultationsService.get(id);
  }

  @Patch(':id')
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:manage'])
  @ApiOperation({ summary: 'Update consultation notes and plan' })
  @ApiOkResponse({ description: 'Consultation updated' })
  update(
    @Param('id') id: string,
    @Body() body: UpdateConsultationDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.consultationsService.update(id, body, request.user._id);
  }

  @Delete(':id')
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:manage'])
  @ApiOperation({ summary: 'Soft-delete a consultation' })
  @ApiOkResponse({ description: 'Consultation deleted' })
  delete(@Param('id') id: string, @Req() request: { user: UserDocument }) {
    return this.consultationsService.delete(id, request.user._id);
  }

  @Post(':id/requests')
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:manage'])
  @ApiOperation({ summary: 'Create a service request for this consultation' })
  @ApiCreatedResponse({ description: 'Service request created' })
  createRequest(
    @Param('id') id: string,
    @Body() body: CreateConsultationRequestDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.consultationsService.createRequest(id, body, request.user._id);
  }

  @Get(':id/requests')
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:read'])
  @ApiOperation({ summary: 'List service requests for this consultation' })
  @ApiOkResponse({ description: 'Service requests returned' })
  listRequests(
    @Param('id') id: string,
    @Query('outstanding') outstanding?: string,
  ) {
    return this.consultationsService.listRequests(id, outstanding === 'true');
  }

  @Patch(':id/requests/:requestId')
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:manage'])
  @ApiOperation({ summary: 'Record service request status and results' })
  @ApiOkResponse({ description: 'Service request updated' })
  updateRequest(
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Body() body: UpdateConsultationRequestDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.consultationsService.updateRequest(
      id,
      requestId,
      body,
      request.user._id,
    );
  }

  @Post(':id/prescriptions')
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:manage'])
  @ApiOperation({ summary: 'Prescribe medication during this consultation' })
  @ApiCreatedResponse({ description: 'Prescription created' })
  createPrescription(
    @Param('id') id: string,
    @Body() body: CreatePrescriptionDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.consultationsService.createPrescription(
      id,
      body,
      request.user._id,
    );
  }

  @Get(':id/prescriptions')
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:read'])
  @ApiOperation({ summary: 'List prescriptions for this consultation' })
  @ApiOkResponse({ description: 'Prescriptions returned' })
  listPrescriptions(@Param('id') id: string) {
    return this.consultationsService.listPrescriptions(id);
  }

  @Patch(':id/prescriptions/:prescriptionId/availability')
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:manage'])
  @ApiOperation({
    summary: 'Record whether a prescribed medicine is available across stores',
  })
  @ApiOkResponse({ description: 'Medicine availability recorded' })
  updatePrescriptionAvailability(
    @Param('id') id: string,
    @Param('prescriptionId') prescriptionId: string,
    @Body() body: UpdatePrescriptionAvailabilityDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.consultationsService.updatePrescriptionAvailability(
      id,
      prescriptionId,
      body.availabilityStatus,
      request.user._id,
    );
  }

  @Patch(':id/prescriptions/:prescriptionId')
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:manage'])
  @ApiOperation({ summary: 'Update or discontinue a prescription' })
  @ApiOkResponse({ description: 'Prescription updated' })
  updatePrescription(
    @Param('id') id: string,
    @Param('prescriptionId') prescriptionId: string,
    @Body() body: UpdatePrescriptionDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.consultationsService.updatePrescription(
      id,
      prescriptionId,
      body,
      request.user._id,
    );
  }
}

@Controller('worshippers/:worshipperId/medical-history')
@ApiTags('Medical history')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AuthorizationGuard)
export class WorshipperMedicalHistoryController {
  constructor(private readonly consultationsService: ConsultationsService) {}

  @Get()
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:read'])
  @ApiOperation({ summary: 'List a worshipper’s medical history' })
  @ApiOkResponse({ description: 'Medical history returned' })
  list(@Param('worshipperId') worshipperId: string) {
    return this.consultationsService.listMedicalHistory(worshipperId);
  }

  @Post()
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:manage'])
  @ApiOperation({ summary: 'Add a medical history entry' })
  @ApiCreatedResponse({ description: 'Medical history entry created' })
  create(
    @Param('worshipperId') worshipperId: string,
    @Body() body: CreateMedicalHistoryEntryDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.consultationsService.createMedicalHistory(
      worshipperId,
      body,
      request.user._id,
    );
  }

  @Patch(':entryId')
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:manage'])
  @ApiOperation({ summary: 'Update a medical history entry' })
  @ApiOkResponse({ description: 'Medical history entry updated' })
  update(
    @Param('worshipperId') worshipperId: string,
    @Param('entryId') entryId: string,
    @Body() body: UpdateMedicalHistoryEntryDto,
    @Req() request: { user: UserDocument },
  ) {
    return this.consultationsService.updateMedicalHistory(
      worshipperId,
      entryId,
      body,
      request.user._id,
    );
  }

  @Delete(':entryId')
  @Can(RolesPolicy, 'hasPermission', () => ['consultations:manage'])
  @ApiOperation({ summary: 'Soft-delete a medical history entry' })
  @ApiOkResponse({ description: 'Medical history entry deleted' })
  delete(
    @Param('worshipperId') worshipperId: string,
    @Param('entryId') entryId: string,
    @Req() request: { user: UserDocument },
  ) {
    return this.consultationsService.deleteMedicalHistory(
      worshipperId,
      entryId,
      request.user._id,
    );
  }
}
