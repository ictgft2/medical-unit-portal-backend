import { ConflictException } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { QueueCounter } from '../infrastructure/models/queue-counter.schema.js';
import { QueueEntry } from '../infrastructure/models/queue-entry.schema.js';
import { Worshipper } from '../infrastructure/models/worshipper.schema.js';
import { QueuesService } from './queues.service.js';

describe('QueuesService', () => {
  const worshipper = { _id: new Types.ObjectId() };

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
        status: 'waiting',
        createdBy: actorId,
      }),
    );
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
      {} as Model<Worshipper>,
    );

    await service.callNext(new Types.ObjectId());

    expect(findOneAndUpdate).toHaveBeenCalledWith(
      {
        queueDate: new Date().toISOString().slice(0, 10),
        status: 'waiting',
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
});

function selectQuery(value: { _id: Types.ObjectId } | null) {
  return {
    select: vi.fn().mockReturnValue({
      exec: vi.fn().mockResolvedValue(value),
    }),
  };
}
