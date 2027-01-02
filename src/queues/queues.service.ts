import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { QueueCounter } from '../infrastructure/models/queue-counter.schema.js';
import { QueueConfiguration } from '../infrastructure/models/queue-configuration.schema.js';
import {
  QueueEntry,
  QueueEntryDocument,
  QueuePriorityReason,
  QueueStatus,
} from '../infrastructure/models/queue-entry.schema.js';
import { Worshipper } from '../infrastructure/models/worshipper.schema.js';
import { calculateAge } from '../shared/utils/age.js';

const DEFAULT_ELDERLY_PRIORITY_AGE = 65;
const STAFF_PRIORITY_REASONS = new Set(['nursing_mother', 'emergency']);

@Injectable()
export class QueuesService {
  constructor(
    @InjectModel(QueueEntry.name)
    private readonly queueModel: Model<QueueEntry>,
    @InjectModel(QueueCounter.name)
    private readonly counterModel: Model<QueueCounter>,
    @InjectModel(QueueConfiguration.name)
    private readonly configurationModel: Model<QueueConfiguration>,
    @InjectModel(Worshipper.name)
    private readonly worshipperModel: Model<Worshipper>,
  ) {}

  async list(date?: string): Promise<QueueEntryDocument[]> {
    const queueDate = this.resolveQueueDate(date);
    return this.queueModel
      .find({ queueDate })
      .sort({ priorityRank: -1, queueNumber: 1 })
      .populate('worshipperId', 'fullName worshipperNumber')
      .exec();
  }

  async listEmergencies(date?: string): Promise<QueueEntryDocument[]> {
    const queueDate = this.resolveQueueDate(date);
    return this.queueModel
      .find({
        queueDate,
        status: 'waiting',
        priorityReasons: 'emergency',
      })
      .sort({ queueNumber: 1 })
      .populate('worshipperId', 'fullName worshipperNumber')
      .exec();
  }

  async getSettings(actorId: Types.ObjectId): Promise<QueueConfiguration> {
    return this.getOrCreateConfiguration(actorId);
  }

  async updateSettings(
    elderlyPriorityAge: number,
    actorId: Types.ObjectId,
  ): Promise<QueueConfiguration> {
    if (
      !Number.isInteger(elderlyPriorityAge) ||
      elderlyPriorityAge < 1 ||
      elderlyPriorityAge > 120
    ) {
      throw new BadRequestException(
        'Elderly priority age must be a whole number between 1 and 120',
      );
    }

    const configuration = await this.configurationModel
      .findOneAndUpdate(
        { key: 'queue' },
        {
          $set: { elderlyPriorityAge, updatedBy: actorId },
          $setOnInsert: { key: 'queue', createdBy: actorId },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      .exec();
    if (!configuration) {
      throw new Error('Queue configuration update returned no document');
    }
    return configuration;
  }

  async get(id: string): Promise<QueueEntryDocument> {
    const entry = await this.findById(id);
    return entry.populate('worshipperId', 'fullName worshipperNumber');
  }

  async enqueue(
    worshipperId: string,
    actorId: Types.ObjectId,
    requestedReasons: ('nursing_mother' | 'emergency')[] = [],
  ): Promise<QueueEntryDocument> {
    if (!Types.ObjectId.isValid(worshipperId)) {
      throw new BadRequestException('Invalid worshipper ID');
    }
    if (
      !Array.isArray(requestedReasons) ||
      requestedReasons.some((reason) => !STAFF_PRIORITY_REASONS.has(reason)) ||
      new Set(requestedReasons).size !== requestedReasons.length
    ) {
      throw new BadRequestException('Invalid queue priority reasons');
    }

    const worshipper = await this.worshipperModel
      .findOne({
        _id: worshipperId,
        isActive: { $ne: false },
        isDeleted: { $ne: true },
      })
      .select('_id age dateOfBirth')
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

    const configuration = await this.getOrCreateConfiguration(actorId);
    const worshipperAge = this.currentAge(worshipper);
    const priorityReasons: QueuePriorityReason[] = [
      ...(worshipperAge >= configuration.elderlyPriorityAge
        ? ['elderly' as const]
        : []),
      ...requestedReasons,
    ];
    const queueNumber = await this.nextNumber(queueDate, actorId);
    try {
      return await this.queueModel.create({
        queueDate,
        queueNumber,
        worshipperId: worshipper._id,
        priorityReasons,
        priorityRank: priorityReasons.length > 0 ? 1 : 0,
        elderlyPriorityAgeThreshold: configuration.elderlyPriorityAge,
        ...(priorityReasons.length > 0
          ? { priorityMarkedAt: new Date(), priorityMarkedBy: actorId }
          : {}),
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
        {
          queueDate,
          status: 'waiting',
          priorityReasons: { $ne: 'emergency' },
        },
        {
          $set: {
            status: 'in_progress',
            startedAt: new Date(),
            startedBy: actorId,
            updatedBy: actorId,
          },
        },
        { sort: { priorityRank: -1, queueNumber: 1 }, new: true },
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

  async callNextEmergency(
    actorId: Types.ObjectId,
  ): Promise<QueueEntryDocument> {
    const queueDate = this.resolveQueueDate();
    const entry = await this.queueModel
      .findOneAndUpdate(
        {
          queueDate,
          status: 'waiting',
          priorityReasons: 'emergency',
        },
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
        'No emergency cases are waiting for clinical staff',
      );
    }
    return entry;
  }

  async updatePriority(
    id: string,
    requestedReasons: ('nursing_mother' | 'emergency')[],
    actorId: Types.ObjectId,
  ): Promise<QueueEntryDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid queue entry ID');
    }
    if (
      !Array.isArray(requestedReasons) ||
      requestedReasons.some((reason) => !STAFF_PRIORITY_REASONS.has(reason)) ||
      new Set(requestedReasons).size !== requestedReasons.length
    ) {
      throw new BadRequestException(
        'Priority reasons may only include nursing_mother and emergency without duplicates',
      );
    }

    const entry = await this.queueModel
      .findOne({ _id: id, status: 'waiting' })
      .select('_id worshipperId elderlyPriorityAgeThreshold')
      .exec();
    if (!entry) {
      throw new NotFoundException(
        'Priority can only be changed for a waiting queue entry',
      );
    }
    const worshipper = await this.worshipperModel
      .findById(entry.worshipperId)
      .select('age dateOfBirth')
      .exec();
    if (!worshipper) {
      throw new NotFoundException('Worshipper not found');
    }
    const configuration = await this.getOrCreateConfiguration(actorId);
    const elderlyPriorityAge =
      entry.elderlyPriorityAgeThreshold ?? configuration.elderlyPriorityAge;
    const worshipperAge = this.currentAge(worshipper);
    const priorityReasons: QueuePriorityReason[] = [
      ...(worshipperAge >= elderlyPriorityAge ? ['elderly' as const] : []),
      ...requestedReasons,
    ];

    const priorityUpdate: Record<string, unknown> = {
      $set: {
        priorityReasons,
        priorityRank: priorityReasons.some((reason) => reason !== 'emergency')
          ? 1
          : 0,
        elderlyPriorityAgeThreshold: elderlyPriorityAge,
        updatedBy: actorId,
        ...(priorityReasons.length > 0
          ? { priorityMarkedAt: new Date(), priorityMarkedBy: actorId }
          : {}),
      },
    };
    if (priorityReasons.length === 0) {
      priorityUpdate.$unset = { priorityMarkedAt: 1, priorityMarkedBy: 1 };
    }

    const updatedEntry = await this.queueModel
      .findOneAndUpdate({ _id: entry._id, status: 'waiting' }, priorityUpdate, {
        new: true,
      })
      .populate('worshipperId', 'fullName worshipperNumber')
      .exec();
    if (!updatedEntry) {
      throw new NotFoundException(
        'Priority can only be changed for a waiting queue entry',
      );
    }
    return updatedEntry;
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

  private async getOrCreateConfiguration(
    actorId: Types.ObjectId,
  ): Promise<QueueConfiguration> {
    const configuration = await this.configurationModel
      .findOneAndUpdate(
        { key: 'queue' },
        {
          $setOnInsert: {
            key: 'queue',
            elderlyPriorityAge: DEFAULT_ELDERLY_PRIORITY_AGE,
            createdBy: actorId,
            updatedBy: actorId,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      .exec();
    if (!configuration) {
      throw new Error('Queue configuration lookup returned no document');
    }
    return configuration;
  }

  private currentAge(worshipper: Pick<Worshipper, 'age' | 'dateOfBirth'>) {
    return worshipper.dateOfBirth
      ? calculateAge(worshipper.dateOfBirth)
      : worshipper.age;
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
