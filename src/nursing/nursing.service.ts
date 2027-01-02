import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  ConsultationRequest,
  ConsultationRequestDocument,
} from '../infrastructure/models/consultation-request.schema.js';
import { Consultation } from '../infrastructure/models/consultation.schema.js';
import {
  NURSING_SERVICE_TYPES,
  NursingServiceRecord,
  NursingServiceType,
} from '../infrastructure/models/nursing-service-record.schema.js';
import { QueueEntry } from '../infrastructure/models/queue-entry.schema.js';
import {
  CompleteNursingRequestDto,
  CreateNursingServiceRecordDto,
} from '../shared/dtos/nursing.dto.js';

const NURSING_REQUEST_TYPES = ['vital_signs', 'injection'] as const;
const NURSING_REQUEST_STATUSES = [
  'requested',
  'in_progress',
  'completed',
] as const;
const VITAL_SIGN_FIELDS = [
  'systolicBloodPressureMmHg',
  'diastolicBloodPressureMmHg',
  'temperatureCelsius',
  'heartRateBpm',
  'respiratoryRatePerMinute',
  'oxygenSaturationPercent',
  'weightKg',
  'heightCm',
] as const;
const VITAL_SIGN_FIELD_SET = new Set<string>(VITAL_SIGN_FIELDS);

export type NursingQueueStatus = 'waiting' | 'in_progress' | 'completed';

@Injectable()
export class NursingService {
  constructor(
    @InjectModel(ConsultationRequest.name)
    private readonly requestModel: Model<ConsultationRequest>,
    @InjectModel(NursingServiceRecord.name)
    private readonly recordModel: Model<NursingServiceRecord>,
    @InjectModel(QueueEntry.name)
    private readonly queueModel: Model<QueueEntry>,
    @InjectModel(Consultation.name)
    private readonly consultationModel: Model<Consultation>,
  ) {}

  async listRequests(status?: string) {
    const filter: Record<string, unknown> = {
      type: { $in: NURSING_REQUEST_TYPES },
      status: { $in: NURSING_REQUEST_STATUSES },
      isDeleted: { $ne: true },
    };
    if (status !== undefined) {
      filter.status = this.toRequestStatus(status);
    }

    const requests = await this.requestModel
      .find(filter)
      .sort({ createdAt: 1 })
      .populate(this.populateRequestPaths())
      .exec();
    return requests.map((request) => this.toWorklistItem(request));
  }

  async getRequest(requestId: string) {
    const request = await this.findNursingRequest(requestId);
    await request.populate(this.populateRequestPaths());
    return this.toWorklistItem(request);
  }

  async startRequest(requestId: string, actorId: Types.ObjectId) {
    const request = await this.findNursingRequest(requestId);
    if (request.status !== 'requested') {
      throw new ConflictException(
        'Only waiting Nursing requests can be started',
      );
    }

    const startedAt = new Date();
    const updatedRequest = await this.requestModel
      .findOneAndUpdate(
        {
          _id: request._id,
          type: { $in: NURSING_REQUEST_TYPES },
          status: 'requested',
          isDeleted: { $ne: true },
        },
        {
          $set: {
            status: 'in_progress',
            processingStartedAt: startedAt,
            processingStartedBy: actorId,
            updatedBy: actorId,
          },
        },
        { new: true },
      )
      .exec();
    if (!updatedRequest) {
      throw new ConflictException(
        'This Nursing request has already been started',
      );
    }
    await updatedRequest.populate(this.populateRequestPaths());
    return this.toWorklistItem(updatedRequest);
  }

  async completeRequest(
    requestId: string,
    input: CompleteNursingRequestDto,
    actorId: Types.ObjectId,
  ) {
    const request = await this.findNursingRequest(requestId);
    if (request.status !== 'in_progress') {
      throw new ConflictException(
        'Only in-progress Nursing requests can be completed',
      );
    }

    const resultDetails =
      request.type === 'vital_signs'
        ? this.validateVitalSigns(input.resultDetails)
        : this.validateInjectionResult(input.resultDetails);
    const resultNotes = this.validateOptionalNotes(input.resultNotes);
    if (request.type === 'injection' && !resultNotes) {
      throw new BadRequestException(
        'Result notes are required when completing an injection request',
      );
    }

    const completedAt = new Date();
    const updatedRequest = await this.requestModel
      .findOneAndUpdate(
        {
          _id: request._id,
          type: { $in: NURSING_REQUEST_TYPES },
          status: 'in_progress',
          isDeleted: { $ne: true },
        },
        {
          $set: {
            resultDetails,
            resultNotes,
            status: 'completed',
            completedAt,
            completedBy: actorId,
            updatedBy: actorId,
          },
        },
        { new: true },
      )
      .exec();
    if (!updatedRequest) {
      throw new ConflictException(
        'This Nursing request is no longer in progress',
      );
    }
    await updatedRequest.populate(this.populateRequestPaths());
    return this.toWorklistItem(updatedRequest);
  }

  async listVisitRecords(queueEntryId: string) {
    const queueEntry = await this.findQueueEntry(queueEntryId);
    const records = await this.recordModel
      .find({
        queueEntryId: queueEntry._id,
        isDeleted: { $ne: true },
      })
      .sort({ performedAt: -1 })
      .populate('performedBy', 'name email')
      .exec();
    return records;
  }

  async createVisitRecord(
    queueEntryId: string,
    input: CreateNursingServiceRecordDto,
    actorId: Types.ObjectId,
  ): Promise<NursingServiceRecord> {
    const queueEntry = await this.findQueueEntry(queueEntryId);
    const type = this.validateServiceType(input.type);
    const details =
      type === 'vital_signs'
        ? this.validateVitalSigns(input.details)
        : this.validateInterventionDetails(input.details);
    const notes = this.validateOptionalNotes(input.notes);
    const consultation = await this.consultationModel
      .findOne({
        queueEntryId: queueEntry._id,
        isDeleted: { $ne: true },
      })
      .select('_id')
      .exec();

    return this.recordModel.create({
      queueEntryId: queueEntry._id,
      ...(consultation ? { consultationId: consultation._id } : {}),
      worshipperId: queueEntry.worshipperId,
      type,
      details,
      notes,
      performedBy: actorId,
      performedAt: new Date(),
      createdBy: actorId,
      updatedBy: actorId,
    });
  }

  private async findNursingRequest(
    requestId: string,
  ): Promise<ConsultationRequestDocument> {
    if (!Types.ObjectId.isValid(requestId)) {
      throw new BadRequestException('Invalid Nursing request ID');
    }

    const request = await this.requestModel
      .findOne({
        _id: requestId,
        type: { $in: NURSING_REQUEST_TYPES },
        isDeleted: { $ne: true },
      })
      .exec();
    if (!request) {
      throw new NotFoundException('Nursing request not found');
    }
    return request;
  }

  private async findQueueEntry(queueEntryId: string) {
    if (!Types.ObjectId.isValid(queueEntryId)) {
      throw new BadRequestException('Invalid queue entry ID');
    }
    const queueEntry = await this.queueModel
      .findOne({
        _id: queueEntryId,
        isDeleted: { $ne: true },
      })
      .select('_id worshipperId')
      .exec();
    if (!queueEntry) {
      throw new NotFoundException('Queue entry not found');
    }
    return queueEntry;
  }

  private validateServiceType(type: NursingServiceType): NursingServiceType {
    if (!NURSING_SERVICE_TYPES.includes(type)) {
      throw new BadRequestException('Unsupported Nursing service type');
    }
    return type;
  }

  private validateVitalSigns(
    input: Record<string, unknown> | undefined,
  ): Record<string, number> {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new BadRequestException('Vital sign readings must be an object');
    }

    const readings: Record<string, number> = {};
    for (const [field, value] of Object.entries(input)) {
      if (!VITAL_SIGN_FIELD_SET.has(field)) {
        throw new BadRequestException(`Unsupported vital sign field: ${field}`);
      }
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
        throw new BadRequestException(`${field} must be a non-negative number`);
      }
      if (field === 'oxygenSaturationPercent' && value > 100) {
        throw new BadRequestException(
          'Oxygen saturation must be between 0 and 100',
        );
      }
      readings[field] = value;
    }
    if (Object.keys(readings).length === 0) {
      throw new BadRequestException('At least one vital sign is required');
    }
    if (
      'systolicBloodPressureMmHg' in readings !==
      'diastolicBloodPressureMmHg' in readings
    ) {
      throw new BadRequestException(
        'Both systolic and diastolic blood pressure must be recorded together',
      );
    }
    return readings;
  }

  private validateInjectionResult(
    input: Record<string, unknown> | undefined,
  ): Record<string, unknown> {
    if (input === undefined) {
      return {};
    }
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new BadRequestException('Injection result must be an object');
    }
    return input;
  }

  private validateInterventionDetails(
    input: Record<string, unknown>,
  ): Record<string, unknown> {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new BadRequestException('Service details must be an object');
    }
    const description = input.description;
    if (
      typeof description !== 'string' ||
      description.trim().length === 0 ||
      description.trim().length > 2000
    ) {
      throw new BadRequestException(
        'Service details must include a description of at most 2000 characters',
      );
    }
    return { ...input, description: description.trim() };
  }

  private validateOptionalNotes(notes: string | undefined): string | undefined {
    if (notes === undefined) {
      return undefined;
    }
    if (typeof notes !== 'string' || notes.trim().length > 4000) {
      throw new BadRequestException(
        'Notes must be a string of at most 4000 characters',
      );
    }
    const normalized = notes.trim();
    return normalized.length > 0 ? normalized : undefined;
  }

  private toRequestStatus(status: string): string {
    if (status === 'waiting') {
      return 'requested';
    }
    if (status === 'in_progress' || status === 'completed') {
      return status;
    }
    throw new BadRequestException(
      'Status must be waiting, in_progress, or completed',
    );
  }

  private toWorklistItem(request: ConsultationRequestDocument) {
    const item = request.toObject();
    return Object.assign(item, {
      queueStatus: item.status === 'requested' ? 'waiting' : item.status,
    });
  }

  private populateRequestPaths() {
    return [
      {
        path: 'worshipperId',
        select: 'fullName worshipperNumber age dateOfBirth gender',
      },
      {
        path: 'consultationId',
        select: 'status createdAt queueEntryId',
        populate: {
          path: 'queueEntryId',
          select: 'queueDate queueNumber status',
        },
      },
    ];
  }
}
