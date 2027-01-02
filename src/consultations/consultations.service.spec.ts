import { ConflictException } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { Consultation } from '../infrastructure/models/consultation.schema.js';
import { ConsultationRequest } from '../infrastructure/models/consultation-request.schema.js';
import { MedicalHistoryEntry } from '../infrastructure/models/medical-history-entry.schema.js';
import { NursingServiceRecord } from '../infrastructure/models/nursing-service-record.schema.js';
import { Prescription } from '../infrastructure/models/prescription.schema.js';
import { QueueEntry } from '../infrastructure/models/queue-entry.schema.js';
import { Worshipper } from '../infrastructure/models/worshipper.schema.js';
import { ConsultationsService } from './consultations.service.js';

describe('ConsultationsService', () => {
  it.each(['available', 'not_available'] as const)(
    'records medicine availability as %s without recording dispensing',
    async (availabilityStatus) => {
      const consultationId = new Types.ObjectId();
      const prescription = {
        status: 'active',
        save: vi.fn().mockResolvedValue(undefined),
      };
      const consultationModel = {
        findOne: vi.fn().mockReturnValue(execQuery({ _id: consultationId })),
      };
      const prescriptionModel = {
        findOne: vi.fn().mockReturnValue(execQuery(prescription)),
      };
      const service = createService({ consultationModel, prescriptionModel });
      const actorId = new Types.ObjectId();

      await service.updatePrescriptionAvailability(
        consultationId.toString(),
        new Types.ObjectId().toString(),
        availabilityStatus,
        actorId,
      );

      expect(prescription.availabilityStatus).toBe(availabilityStatus);
      expect(prescription.availabilityCheckedAt).toBeInstanceOf(Date);
      expect(prescription.availabilityCheckedBy).toBe(actorId);
      expect(prescription.updatedBy).toBe(actorId);
      expect(prescription).not.toHaveProperty('dispensedQuantity');
      expect(prescription.save).toHaveBeenCalledOnce();
    },
  );

  it('returns completed results and outstanding requests for the current visit independently', async () => {
    const consultation = {
      _id: new Types.ObjectId(),
      worshipperId: new Types.ObjectId(),
      queueEntryId: new Types.ObjectId(),
      status: 'in_progress',
      populate: vi.fn().mockResolvedValue(undefined),
    };
    const completedLab = {
      _id: new Types.ObjectId(),
      consultationId: consultation._id,
      type: 'laboratory',
      status: 'completed',
      resultDetails: { result: 'Normal' },
    };
    const pendingVitals = {
      _id: new Types.ObjectId(),
      consultationId: consultation._id,
      type: 'vital_signs',
      status: 'in_progress',
    };
    const nursingVitals = {
      queueEntryId: consultation.queueEntryId,
      type: 'vital_signs',
      details: { heartRateBpm: 75 },
    };
    const consultationModel = {
      findOne: vi.fn().mockReturnValue(execQuery(consultation)),
      find: vi.fn().mockReturnValue(sortedQuery([])),
    };
    const requestModel = {
      find: vi.fn().mockReturnValue(sortedQuery([completedLab, pendingVitals])),
    };
    const service = createService({
      consultationModel,
      requestModel,
      historyModel: { find: vi.fn().mockReturnValue(sortedQuery([])) },
      prescriptionModel: { find: vi.fn().mockReturnValue(sortedQuery([])) },
      nursingRecordModel: {
        find: vi.fn().mockReturnValue(sortedQuery([nursingVitals])),
      },
    });

    const context = await service.context(consultation._id.toString());

    expect(context.completedRequests).toEqual([completedLab]);
    expect(context.outstandingRequests).toEqual([pendingVitals]);
    expect(context.nursingRecords).toEqual([nursingVitals]);
    expect(requestModel.find).toHaveBeenCalledWith({
      consultationId: consultation._id,
      isDeleted: { $ne: true },
    });
  });

  it('creates a consultation linked to an in-progress queue and worshipper', async () => {
    const queueEntry = {
      _id: new Types.ObjectId(),
      worshipperId: new Types.ObjectId(),
    };
    const consultationModel = {
      exists: vi.fn().mockReturnValue(execQuery(null)),
      create: vi.fn().mockResolvedValue({ _id: new Types.ObjectId() }),
    };
    const queueModel = {
      findOne: vi.fn().mockReturnValue(selectQuery(queueEntry)),
    };
    const worshipperModel = {
      findOne: vi
        .fn()
        .mockReturnValue(selectQuery({ _id: queueEntry.worshipperId })),
    };
    const service = createService({
      consultationModel,
      queueModel,
      worshipperModel,
    });
    const doctorId = new Types.ObjectId();

    await service.create({ queueEntryId: queueEntry._id.toString() }, doctorId);

    expect(consultationModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        queueEntryId: queueEntry._id,
        worshipperId: queueEntry.worshipperId,
        doctorId,
        status: 'in_progress',
      }),
    );
  });

  it('allows multiple service requests of different types per consultation', async () => {
    const consultation = {
      _id: new Types.ObjectId(),
      worshipperId: new Types.ObjectId(),
      status: 'in_progress',
    };
    const consultationModel = {
      findOne: vi.fn().mockReturnValue(execQuery(consultation)),
    };
    const createRequest = vi
      .fn()
      .mockImplementation(async (request) => request);
    const requestModel = { create: createRequest };
    const service = createService({ consultationModel, requestModel });
    const doctorId = new Types.ObjectId();

    await service.createRequest(
      consultation._id.toString(),
      {
        type: 'laboratory',
        details: { testName: 'Complete blood count' },
      },
      doctorId,
    );
    await service.createRequest(
      consultation._id.toString(),
      {
        type: 'vital_signs',
        details: { heartRateBpm: 72 },
      },
      doctorId,
    );

    expect(createRequest).toHaveBeenCalledTimes(2);
    expect(createRequest).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        consultationId: consultation._id,
        type: 'laboratory',
        requestedBy: doctorId,
      }),
    );
    expect(createRequest).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        consultationId: consultation._id,
        type: 'vital_signs',
        details: { heartRateBpm: 72, notes: undefined },
      }),
    );
  });

  it('requires laboratory and Nursing requests to be updated through their unit workflows', async () => {
    const consultationId = new Types.ObjectId();
    const request = {
      _id: new Types.ObjectId(),
      type: 'laboratory',
      status: 'requested',
    };
    const consultationModel = {
      findOne: vi
        .fn()
        .mockReturnValue(
          execQuery({ _id: consultationId, status: 'in_progress' }),
        ),
    };
    const requestModel = {
      findOne: vi.fn().mockReturnValue(execQuery(request)),
    };
    const service = createService({ consultationModel, requestModel });

    await expect(
      service.updateRequest(
        consultationId.toString(),
        request._id.toString(),
        { status: 'completed', resultNotes: 'Result' },
        new Types.ObjectId(),
      ),
    ).rejects.toThrow(ConflictException);
  });
});

function createService(models: {
  consultationModel?: Partial<Model<Consultation>>;
  requestModel?: Partial<Model<ConsultationRequest>>;
  prescriptionModel?: Partial<Model<Prescription>>;
  historyModel?: Partial<Model<MedicalHistoryEntry>>;
  nursingRecordModel?: Partial<Model<NursingServiceRecord>>;
  queueModel?: Partial<Model<QueueEntry>>;
  worshipperModel?: Partial<Model<Worshipper>>;
}): ConsultationsService {
  return new ConsultationsService(
    (models.consultationModel ?? {}) as Model<Consultation>,
    (models.requestModel ?? {}) as Model<ConsultationRequest>,
    (models.prescriptionModel ?? {}) as Model<Prescription>,
    (models.historyModel ?? {}) as Model<MedicalHistoryEntry>,
    (models.nursingRecordModel ?? {}) as Model<NursingServiceRecord>,
    (models.queueModel ?? {}) as Model<QueueEntry>,
    (models.worshipperModel ?? {}) as Model<Worshipper>,
  );
}

function execQuery(value: unknown) {
  return {
    exec: vi.fn().mockResolvedValue(value),
  };
}

function sortedQuery(value: unknown) {
  const exec = vi.fn().mockResolvedValue(value);
  const sorted = {
    exec,
    populate: vi.fn().mockReturnValue({ exec }),
  };
  const sort = vi.fn().mockReturnValue(sorted);
  return { sort };
}

function selectQuery(value: unknown) {
  return {
    select: vi.fn().mockReturnValue(execQuery(value)),
  };
}
