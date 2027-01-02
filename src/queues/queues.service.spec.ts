import { ConflictException } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { QueueCounter } from '../infrastructure/models/queue-counter.schema.js';
import { QueueConfiguration } from '../infrastructure/models/queue-configuration.schema.js';
import { QueueEntry } from '../infrastructure/models/queue-entry.schema.js';
import { Worshipper } from '../infrastructure/models/worshipper.schema.js';
import { QueuesService } from './queues.service.js';

describe('QueuesService', () => {
  const worshipper = { _id: new Types.ObjectId(), age: 34 };

  it('allocates a daily number when enqueuing a worshipper', async () => {
    const findWorshipper = vi.fn().mockReturnValue(selectQuery(worshipper));
    const findQueueEntry = vi.fn().mockReturnValue(selectQuery(null));
    const create = vi.fn().mockResolvedValue({ queueNumber: 1 });
    const queueModel = {
      findOne: findQueueEntry,
      create,
    } as unknown as Model<QueueEntry>;
    const findOneAndUpdate = vi.fn().mockReturnValue({
      exec: vi.fn().mockResolvedValue({ lastNumber: 1 }),
    });
    const counterModel = {
      findOneAndUpdate,
    } as unknown as Model<QueueCounter>;
    const worshipperModel = {
      findOne: findWorshipper,
    } as unknown as Model<Worshipper>;
    const service = new QueuesService(
      queueModel,
      counterModel,
      createConfigurationModel(),
      worshipperModel,
    );
    const actorId = new Types.ObjectId();

    await service.enqueue(worshipper._id.toString(), actorId);

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { queueDate: new Date().toISOString().slice(0, 10) },
      expect.objectContaining({
        $inc: { lastNumber: 1 },
        $setOnInsert: { createdBy: actorId },
      }),
      expect.objectContaining({ upsert: true, new: true }),
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        queueNumber: 1,
        worshipperId: worshipper._id,
        priorityReasons: [],
        priorityRank: 0,
        elderlyPriorityAgeThreshold: 65,
        status: 'waiting',
        createdBy: actorId,
      }),
    );
  });

  it('marks worshippers at the configured age as elderly priority at check-in', async () => {
    const elder = { _id: new Types.ObjectId(), age: 65 };
    const findWorshipper = vi.fn().mockReturnValue(selectQuery(elder));
    const create = vi.fn().mockResolvedValue({});
    const queueModel = {
      findOne: vi.fn().mockReturnValue(selectQuery(null)),
      create,
    } as unknown as Model<QueueEntry>;
    const counterModel = {
      findOneAndUpdate: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue({ lastNumber: 1 }),
      }),
    } as unknown as Model<QueueCounter>;
    const service = new QueuesService(
      queueModel,
      counterModel,
      createConfigurationModel(65),
      { findOne: findWorshipper } as unknown as Model<Worshipper>,
    );
    const actorId = new Types.ObjectId();

    await service.enqueue(elder._id.toString(), actorId);

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        priorityReasons: ['elderly'],
        priorityRank: 1,
        elderlyPriorityAgeThreshold: 65,
        priorityMarkedBy: actorId,
      }),
    );
  });

  it('uses date of birth instead of a stale stored age for priority', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-02T12:00:00.000Z'));
    try {
      const worshipperWithDob = {
        _id: new Types.ObjectId(),
        age: 34,
        dateOfBirth: '1960-01-02',
      };
      const create = vi.fn().mockResolvedValue({});
      const service = new QueuesService(
        {
          findOne: vi.fn().mockReturnValue(selectQuery(null)),
          create,
        } as unknown as Model<QueueEntry>,
        {
          findOneAndUpdate: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue({ lastNumber: 1 }),
          }),
        } as unknown as Model<QueueCounter>,
        createConfigurationModel(65),
        {
          findOne: vi.fn().mockReturnValue(selectQuery(worshipperWithDob)),
        } as unknown as Model<Worshipper>,
      );

      await service.enqueue(
        worshipperWithDob._id.toString(),
        new Types.ObjectId(),
      );

      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          priorityReasons: ['elderly'],
          priorityRank: 1,
        }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not allocate another active queue entry for the same worshipper', async () => {
    const findQueueEntry = vi
      .fn()
      .mockReturnValue(selectQuery({ _id: new Types.ObjectId() }));
    const create = vi.fn();
    const queueModel = {
      findOne: findQueueEntry,
      create,
    } as unknown as Model<QueueEntry>;
    const findOneAndUpdate = vi.fn();
    const counterModel = {
      findOneAndUpdate,
    } as unknown as Model<QueueCounter>;
    const worshipperModel = {
      findOne: vi.fn().mockReturnValue(selectQuery(worshipper)),
    } as unknown as Model<Worshipper>;
    const service = new QueuesService(
      queueModel,
      counterModel,
      createConfigurationModel(),
      worshipperModel,
    );

    await expect(
      service.enqueue(worshipper._id.toString(), new Types.ObjectId()),
    ).rejects.toThrow(ConflictException);
    expect(findOneAndUpdate).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('calls the oldest waiting entry first', async () => {
    const entry = { queueNumber: 1, status: 'in_progress' };
    const exec = vi.fn().mockResolvedValue(entry);
    const populate = vi.fn().mockReturnValue({ exec });
    const findOneAndUpdate = vi.fn().mockReturnValue({ populate });
    const queueModel = { findOneAndUpdate } as unknown as Model<QueueEntry>;
    const service = new QueuesService(
      queueModel,
      {} as Model<QueueCounter>,
      {} as Model<QueueConfiguration>,
      {} as Model<Worshipper>,
    );

    await service.callNext(new Types.ObjectId());

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      {
        queueDate: new Date().toISOString().slice(0, 10),
        status: 'waiting',
        priorityReasons: { $ne: 'emergency' },
      },
      expect.objectContaining({
        $set: expect.objectContaining({
          status: 'in_progress',
          startedBy: expect.any(Types.ObjectId),
        }),
      }),
      { sort: { priorityRank: -1, queueNumber: 1 }, new: true },
    );
  });

  it('claims emergencies through the separate clinical worklist', async () => {
    const exec = vi.fn().mockResolvedValue({ status: 'in_progress' });
    const populate = vi.fn().mockReturnValue({ exec });
    const findOneAndUpdate = vi.fn().mockReturnValue({ populate });
    const service = new QueuesService(
      { findOneAndUpdate } as unknown as Model<QueueEntry>,
      {} as Model<QueueCounter>,
      {} as Model<QueueConfiguration>,
      {} as Model<Worshipper>,
    );

    await service.callNextEmergency(new Types.ObjectId());

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      {
        queueDate: new Date().toISOString().slice(0, 10),
        status: 'waiting',
        priorityReasons: 'emergency',
      },
      expect.objectContaining({
        $set: expect.objectContaining({
          status: 'in_progress',
          startedBy: expect.any(Types.ObjectId),
        }),
      }),
      { sort: { queueNumber: 1 }, new: true },
    );
  });

  it('persists a changed elderly cutoff', async () => {
    const exec = vi.fn().mockResolvedValue({ elderlyPriorityAge: 70 });
    const findOneAndUpdate = vi.fn().mockReturnValue({ exec });
    const service = new QueuesService(
      {} as Model<QueueEntry>,
      {} as Model<QueueCounter>,
      { findOneAndUpdate } as unknown as Model<QueueConfiguration>,
      {} as Model<Worshipper>,
    );
    const actorId = new Types.ObjectId();

    await service.updateSettings(70, actorId);

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { key: 'queue' },
      {
        $set: { elderlyPriorityAge: 70, updatedBy: actorId },
        $setOnInsert: { key: 'queue', createdBy: actorId },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  });
});

function createConfigurationModel(age = 65) {
  return {
    findOneAndUpdate: vi.fn().mockReturnValue({
      exec: vi.fn().mockResolvedValue({ elderlyPriorityAge: age }),
    }),
  } as unknown as Model<QueueConfiguration>;
}

function selectQuery(value: { _id: Types.ObjectId } | null) {
  return {
    select: vi.fn().mockReturnValue({
      exec: vi.fn().mockResolvedValue(value),
    }),
  };
}
