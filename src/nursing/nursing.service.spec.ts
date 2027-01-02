import { BadRequestException } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { ConsultationRequest } from '../infrastructure/models/consultation-request.schema.js';
import { Consultation } from '../infrastructure/models/consultation.schema.js';
import { NursingServiceRecord } from '../infrastructure/models/nursing-service-record.schema.js';
import { QueueEntry } from '../infrastructure/models/queue-entry.schema.js';
import { NursingService } from './nursing.service.js';

describe('NursingService', () => {
  it('routes doctor-requested vital and injection services into the Nursing worklist', async () => {
    const request = {
      status: 'requested',
      type: 'vital_signs',
      toObject: vi.fn().mockReturnValue({
        status: 'requested',
        type: 'vital_signs',
      }),
    };
    const exec = vi.fn().mockResolvedValue([request]);
    const populate = vi.fn().mockReturnValue({ exec });
    const sort = vi.fn().mockReturnValue({ populate });
    const find = vi.fn().mockReturnValue({ sort });
    const service = createService({ requestModel: { find } });

    const worklist = await service.listRequests('waiting');

    expect(find).toHaveBeenCalledWith({
      type: { $in: ['vital_signs', 'injection'] },
      status: 'requested',
      isDeleted: { $ne: true },
    });
    expect(worklist[0].queueStatus).toBe('waiting');
  });

  it('records nurse-initiated services against the queue visit and its worshipper', async () => {
    const queueEntry = {
      _id: new Types.ObjectId(),
      worshipperId: new Types.ObjectId(),
    };
    const create = vi.fn().mockImplementation(async (record) => record);
    const service = createService({
      queueModel: {
        findOne: vi.fn().mockReturnValue(selectQuery(queueEntry)),
      },
      consultationModel: {
        findOne: vi.fn().mockReturnValue(selectQuery(null)),
      },
      recordModel: { create },
    });
    const actorId = new Types.ObjectId();

    await service.createVisitRecord(
      queueEntry._id.toString(),
      {
        type: 'vital_signs',
        details: {
          systolicBloodPressureMmHg: 120,
          diastolicBloodPressureMmHg: 80,
          temperatureCelsius: 37,
          heartRateBpm: 72,
          oxygenSaturationPercent: 98,
        },
      },
      actorId,
    );

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        queueEntryId: queueEntry._id,
        worshipperId: queueEntry.worshipperId,
        type: 'vital_signs',
        performedBy: actorId,
        details: {
          systolicBloodPressureMmHg: 120,
          diastolicBloodPressureMmHg: 80,
          temperatureCelsius: 37,
          heartRateBpm: 72,
          oxygenSaturationPercent: 98,
        },
      }),
    );
  });

  it('rejects partial blood pressure readings', async () => {
    const queueEntry = {
      _id: new Types.ObjectId(),
      worshipperId: new Types.ObjectId(),
    };
    const create = vi.fn();
    const service = createService({
      queueModel: {
        findOne: vi.fn().mockReturnValue(selectQuery(queueEntry)),
      },
      consultationModel: {
        findOne: vi.fn().mockReturnValue(selectQuery(null)),
      },
      recordModel: { create },
    });

    await expect(
      service.createVisitRecord(
        queueEntry._id.toString(),
        {
          type: 'vital_signs',
          details: { systolicBloodPressureMmHg: 120 },
        },
        new Types.ObjectId(),
      ),
    ).rejects.toThrow(BadRequestException);
    expect(create).not.toHaveBeenCalled();
  });

  it('submits vital readings on the doctor request as soon as Nursing completes it', async () => {
    const requestId = new Types.ObjectId();
    const request = {
      _id: requestId,
      type: 'vital_signs',
      status: 'in_progress',
    };
    const updatedRequest = {
      status: 'completed',
      resultDetails: {
        systolicBloodPressureMmHg: 120,
        diastolicBloodPressureMmHg: 80,
        heartRateBpm: 72,
        oxygenSaturationPercent: 98,
      },
      toObject: vi.fn().mockReturnValue({
        status: 'completed',
        resultDetails: request,
      }),
      populate: vi.fn().mockResolvedValue(undefined),
    };
    const findOneAndUpdate = vi.fn().mockReturnValue(execQuery(updatedRequest));
    const service = createService({
      requestModel: {
        findOne: vi.fn().mockReturnValue(execQuery(request)),
        findOneAndUpdate,
      },
    });

    const result = await service.completeRequest(
      requestId.toString(),
      {
        resultDetails: {
          systolicBloodPressureMmHg: 120,
          diastolicBloodPressureMmHg: 80,
          heartRateBpm: 72,
          oxygenSaturationPercent: 98,
        },
      },
      new Types.ObjectId(),
    );

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: requestId,
        type: { $in: ['vital_signs', 'injection'] },
        status: 'in_progress',
        isDeleted: { $ne: true },
      },
      expect.objectContaining({
        $set: expect.objectContaining({
          status: 'completed',
          resultDetails: {
            systolicBloodPressureMmHg: 120,
            diastolicBloodPressureMmHg: 80,
            heartRateBpm: 72,
            oxygenSaturationPercent: 98,
          },
        }),
      }),
      { new: true },
    );
    expect(result.queueStatus).toBe('completed');
  });
});

function createService(models: {
  requestModel?: Partial<Model<ConsultationRequest>>;
  recordModel?: Partial<Model<NursingServiceRecord>>;
  queueModel?: Partial<Model<QueueEntry>>;
  consultationModel?: Partial<Model<Consultation>>;
}): NursingService {
  return new NursingService(
    (models.requestModel ?? {}) as Model<ConsultationRequest>,
    (models.recordModel ?? {}) as Model<NursingServiceRecord>,
    (models.queueModel ?? {}) as Model<QueueEntry>,
    (models.consultationModel ?? {}) as Model<Consultation>,
  );
}

function execQuery(value: unknown) {
  return {
    exec: vi.fn().mockResolvedValue(value),
  };
}

function selectQuery(value: unknown) {
  return {
    select: vi.fn().mockReturnValue(execQuery(value)),
  };
}
