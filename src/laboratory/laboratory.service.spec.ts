import { ConflictException } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { ConsultationRequest } from '../infrastructure/models/consultation-request.schema.js';
import { LaboratoryService } from './laboratory.service.js';

describe('LaboratoryService', () => {
  it('lists only laboratory requests and presents requested status as waiting', async () => {
    const request = {
      status: 'requested',
      toObject: vi.fn().mockReturnValue({
        status: 'requested',
        type: 'laboratory',
      }),
    };
    const exec = vi.fn().mockResolvedValue([request]);
    const populate = vi.fn().mockReturnValue({ exec });
    const sort = vi.fn().mockReturnValue({ populate });
    const find = vi.fn().mockReturnValue({ sort });
    const service = createService({ find });

    const worklist = await service.list('waiting');

    expect(find).toHaveBeenCalledWith({
      type: 'laboratory',
      status: 'requested',
      isDeleted: { $ne: true },
    });
    expect(worklist).toEqual([
      { status: 'requested', type: 'laboratory', queueStatus: 'waiting' },
    ]);
  });

  it('requires identity and sample collection, then submits an editable result directly as completed', async () => {
    const request = {
      _id: new Types.ObjectId(),
      type: 'laboratory',
      status: 'requested',
      resultNotes: undefined as string | undefined,
      laboratoryWorkflow: undefined as
        | {
            identityConfirmedAt?: Date;
            identityConfirmedBy?: Types.ObjectId;
            sampleCollectedAt?: Date;
            sampleCollectedBy?: Types.ObjectId;
          }
        | undefined,
      save: vi.fn().mockImplementation(async () => request),
      populate: vi.fn().mockResolvedValue(undefined),
      toObject: vi.fn().mockImplementation(() => ({
        status: request.status,
        resultNotes: request.resultNotes,
        laboratoryWorkflow: request.laboratoryWorkflow,
      })),
    };
    const findOne = vi.fn().mockReturnValue(execQuery(request));
    const service = createService({ findOne });
    const requestId = request._id.toString();
    const actorId = new Types.ObjectId();

    await expect(
      service.saveResult(requestId, { resultText: 'Pending sample' }, actorId),
    ).rejects.toThrow(ConflictException);

    await service.confirmIdentity(requestId, actorId);
    await service.recordSampleCollection(requestId, actorId);
    await service.saveResult(
      requestId,
      { resultText: 'Initial result' },
      actorId,
    );
    await service.saveResult(
      requestId,
      { resultText: 'Final result' },
      actorId,
    );
    const submitted = await service.submitResult(requestId, actorId);

    expect(request.status).toBe('completed');
    expect(request.resultNotes).toBe('Final result');
    expect(request.laboratoryWorkflow?.identityConfirmedBy).toBe(actorId);
    expect(request.laboratoryWorkflow?.sampleCollectedBy).toBe(actorId);
    expect(request.completedBy).toBe(actorId);
    expect(submitted.queueStatus).toBe('completed');
    await expect(
      service.saveResult(requestId, { resultText: 'Changed later' }, actorId),
    ).rejects.toThrow(ConflictException);
  });
});

function createService(
  model: Partial<Model<ConsultationRequest>>,
): LaboratoryService {
  return new LaboratoryService(model as Model<ConsultationRequest>);
}

function execQuery(value: unknown) {
  return {
    exec: vi.fn().mockResolvedValue(value),
  };
}
