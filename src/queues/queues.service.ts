import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { QueueCounter } from '../infrastructure/models/queue-counter.schema.js';
import {
  QueueEntry,
  QueueEntryDocument,
  QueueStatus,
} from '../infrastructure/models/queue-entry.schema.js';
import { Worshipper } from '../infrastructure/models/worshipper.schema.js';

@Injectable()
export class QueuesService {
  constructor(
    @InjectModel(QueueEntry.name)
    private readonly queueModel: Model<QueueEntry>,
    @InjectModel(QueueCounter.name)
    private readonly counterModel: Model<QueueCounter>,
    @InjectModel(Worshipper.name)
    private readonly worshipperModel: Model<Worshipper>,
  ) {}

  async list(date?: string): Promise<QueueEntryDocument[]> {
    const queueDate = this.resolveQueueDate(date);
    return this.queueModel
      .find({ queueDate })
      .sort({ queueNumber: 1 })
      .populate('worshipperId', 'fullName worshipperNumber')
      .exec();
  }

  async get(id: string): Promise<QueueEntryDocument> {
    const entry = await this.findById(id);
    return entry.populate('worshipperId', 'fullName worshipperNumber');
  }

  async enqueue(
    worshipperId: string,
    actorId: Types.ObjectId,
  ): Promise<QueueEntryDocument> {
    if (!Types.ObjectId.isValid(worshipperId)) {
      throw new BadRequestException('Invalid worshipper ID');
    }

    const worshipper = await this.worshipperModel
      .findOne({
        _id: worshipperId,
        isActive: { $ne: false },
        isDeleted: { $ne: true },
      })
      .select('_id')
      .exec();
    if (!worshipper) {
      throw new NotFoundException('Active worshipper not found');
    }

    const queueDate = this.resolveQueueDate();
    const existingEntry = await this.queueModel
      .findOne({
        queueDate,
        worshipperId: worshipper._id,
        status: { $in: ['waiting', 'in_progress', 'on_hold'] },
      })
      .select('_id')
      .exec();
    if (existingEntry) {
      throw new ConflictException(
        'Worshipper already has an active queue entry today',
      );
    }

    const queueNumber = await this.nextNumber(queueDate, actorId);
    try {
      return await this.queueModel.create({
        queueDate,
        queueNumber,
        worshipperId: worshipper._id,
        status: 'waiting',
        createdBy: actorId,
        updatedBy: actorId,
      });
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException(
          'Worshipper already has an active queue entry today',
        );
      }
      throw error;
    }
  }

  async callNext(actorId: Types.ObjectId): Promise<QueueEntryDocument> {
    const queueDate = this.resolveQueueDate();
    const entry = await this.queueModel
      .findOneAndUpdate(
        { queueDate, status: 'waiting' },
        {
          $set: {
            status: 'in_progress',
            startedAt: new Date(),
            startedBy: actorId,
            updatedBy: actorId,
          },
        },
        { sort: { queueNumber: 1 }, new: true },
      )
      .populate('worshipperId', 'fullName worshipperNumber')
      .exec();

    if (!entry) {
      throw new NotFoundException(
        'No worshippers are waiting in today’s queue',
      );
    }
    return entry;
  }

  async complete(
    id: string,
    actorId: Types.ObjectId,
  ): Promise<QueueEntryDocument> {
    return this.transition(
      id,
      'in_progress',
      'completed',
      'completedAt',
      'completedBy',
      actorId,
    );
  }

  async hold(id: string, actorId: Types.ObjectId): Promise<QueueEntryDocument> {
    return this.transition(
      id,
      'in_progress',
      'on_hold',
      'onHoldAt',
      'onHoldBy',
      actorId,
    );
  }

  async resume(
    id: string,
    actorId: Types.ObjectId,
  ): Promise<QueueEntryDocument> {
    return this.transition(
      id,
      'on_hold',
      'in_progress',
      'resumedAt',
      'resumedBy',
      actorId,
    );
  }

  private async transition(
    id: string,
    from: QueueStatus,
    to: QueueStatus,
    timestampField: 'completedAt' | 'onHoldAt' | 'resumedAt',
    actorField: 'completedBy' | 'onHoldBy' | 'resumedBy',
    actorId: Types.ObjectId,
  ): Promise<QueueEntryDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid queue entry ID');
    }

    const entry = await this.queueModel
      .findOneAndUpdate(
        { _id: id, status: from },
        {
          $set: {
            status: to,
            [timestampField]: new Date(),
            [actorField]: actorId,
            updatedBy: actorId,
          },
        },
        { new: true },
      )
      .populate('worshipperId', 'fullName worshipperNumber')
      .exec();

    if (!entry) {
      throw new NotFoundException(
        `Queue entry not found or cannot transition from ${from}`,
      );
    }
    return entry;
  }

  private async nextNumber(
    queueDate: string,
    actorId: Types.ObjectId,
  ): Promise<number> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const counter = await this.counterModel
          .findOneAndUpdate(
            { queueDate },
            {
              $inc: { lastNumber: 1 },
              $set: { updatedBy: actorId },
              $setOnInsert: { createdBy: actorId },
            },
            { upsert: true, new: true },
          )
          .exec();
        if (!counter) {
          throw new Error('Queue counter update returned no document');
        }
        return counter.lastNumber;
      } catch (error) {
        if (!this.isDuplicateKeyError(error) || attempt === 4) {
          throw error;
        }
      }
    }
    throw new ConflictException('Could not allocate a queue number');
  }

  private async findById(id: string): Promise<QueueEntryDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid queue entry ID');
    }
    const entry = await this.queueModel.findById(id).exec();
    if (!entry) {
      throw new NotFoundException('Queue entry not found');
    }
    return entry;
  }

  private resolveQueueDate(date?: string): string {
    if (date === undefined) {
      return new Date().toISOString().slice(0, 10);
    }
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date
    ) {
      throw new BadRequestException('Date must be a valid YYYY-MM-DD value');
    }
    return date;
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    );
  }
}
