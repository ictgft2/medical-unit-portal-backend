import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  LaboratoryRequestWorkflow,
  ConsultationRequest,
  ConsultationRequestDocument,
} from '../infrastructure/models/consultation-request.schema.js';
import { UpdateLaboratoryResultDto } from '../shared/dtos/laboratory.dto.js';

const LABORATORY_QUEUE_STATUSES = [
  'requested',
  'in_progress',
  'completed',
] as const;

export type LaboratoryQueueStatus = 'waiting' | 'in_progress' | 'completed';

@Injectable()
export class LaboratoryService {
  constructor(
    @InjectModel(ConsultationRequest.name)
    private readonly requestModel: Model<ConsultationRequest>,
  ) {}

  async list(status?: string) {
    const filter: Record<string, unknown> = {
      type: 'laboratory',
      status: { $in: LABORATORY_QUEUE_STATUSES },
      isDeleted: { $ne: true },
    };
    if (status !== undefined) {
      filter.status = this.toRequestStatus(status);
    }

    const requests = await this.requestModel
      .find(filter)
      .sort({ createdAt: 1 })
      .populate(this.populatePaths())
      .exec();
    return requests.map((request) => this.toWorklistItem(request));
  }

  async get(requestId: string) {
    const request = await this.findLaboratoryRequest(requestId);
    await request.populate(this.populatePaths());
    return this.toWorklistItem(request);
  }

  async confirmIdentity(requestId: string, actorId: Types.ObjectId) {
    const request = await this.findLaboratoryRequest(requestId);
    if (request.status !== 'requested') {
      throw new ConflictException(
        'Identity can only be confirmed for a waiting laboratory request',
      );
    }

    request.laboratoryWorkflow ??= new LaboratoryRequestWorkflow();
    request.laboratoryWorkflow.identityConfirmedAt = new Date();
    request.laboratoryWorkflow.identityConfirmedBy = actorId;
    request.status = 'in_progress';
    request.updatedBy = actorId;
    await request.save();
    await request.populate(this.populatePaths());
    return this.toWorklistItem(request);
  }

  async recordSampleCollection(requestId: string, actorId: Types.ObjectId) {
    const request = await this.findLaboratoryRequest(requestId);
    if (request.status !== 'in_progress') {
      throw new ConflictException(
        'A sample can only be recorded for an in-progress request',
      );
    }
    if (!request.laboratoryWorkflow?.identityConfirmedAt) {
      throw new ConflictException(
        'Confirm the worshipper’s identity before recording sample collection',
      );
    }
    if (request.laboratoryWorkflow.sampleCollectedAt) {
      throw new ConflictException(
        'Sample collection has already been recorded',
      );
    }

    request.laboratoryWorkflow.sampleCollectedAt = new Date();
    request.laboratoryWorkflow.sampleCollectedBy = actorId;
    request.updatedBy = actorId;
    await request.save();
    await request.populate(this.populatePaths());
    return this.toWorklistItem(request);
  }

  async saveResult(
    requestId: string,
    input: UpdateLaboratoryResultDto,
    actorId: Types.ObjectId,
  ) {
    const request = await this.findLaboratoryRequest(requestId);
    this.assertReadyForResult(request);

    if (typeof input.resultText !== 'string') {
      throw new BadRequestException('Result must be a string');
    }
    const resultText = input.resultText.trim();
    if (resultText.length === 0 || resultText.length > 4000) {
      throw new BadRequestException('Result must contain 1 to 4000 characters');
    }

    request.resultNotes = resultText;
    request.updatedBy = actorId;
    await request.save();
    await request.populate(this.populatePaths());
    return this.toWorklistItem(request);
  }

  async submitResult(requestId: string, actorId: Types.ObjectId) {
    const request = await this.findLaboratoryRequest(requestId);
    this.assertReadyForResult(request);
    if (!request.resultNotes?.trim()) {
      throw new ConflictException(
        'Enter a result before submitting the laboratory request',
      );
    }

    request.status = 'completed';
    request.completedAt = new Date();
    request.completedBy = actorId;
    request.updatedBy = actorId;
    await request.save();
    await request.populate(this.populatePaths());
    return this.toWorklistItem(request);
  }

  private async findLaboratoryRequest(
    requestId: string,
  ): Promise<ConsultationRequestDocument> {
    if (!Types.ObjectId.isValid(requestId)) {
      throw new BadRequestException('Invalid laboratory request ID');
    }

    const request = await this.requestModel
      .findOne({
        _id: requestId,
        type: 'laboratory',
        isDeleted: { $ne: true },
      })
      .exec();
    if (!request) {
      throw new NotFoundException('Laboratory request not found');
    }
    return request;
  }

  private assertReadyForResult(request: ConsultationRequestDocument): void {
    if (request.status !== 'in_progress') {
      throw new ConflictException(
        'Results can only be entered for an in-progress laboratory request',
      );
    }
    if (!request.laboratoryWorkflow?.identityConfirmedAt) {
      throw new ConflictException(
        'Confirm the worshipper’s identity before entering a result',
      );
    }
    if (!request.laboratoryWorkflow.sampleCollectedAt) {
      throw new ConflictException(
        'Record sample collection before entering a result',
      );
    }
  }

  private toRequestStatus(status: string): LaboratoryQueueStatus | 'requested' {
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

  private populatePaths() {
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
