import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { AuditPlugin, Auditable } from '../plugins/audit.plugin.js';

export const QUEUE_STATUSES = [
  'waiting',
  'in_progress',
  'completed',
  'on_hold',
] as const;

export type QueueStatus = (typeof QUEUE_STATUSES)[number];
export const QUEUE_PRIORITY_REASONS = [
  'elderly',
  'nursing_mother',
  'emergency',
] as const;
export type QueuePriorityReason = (typeof QUEUE_PRIORITY_REASONS)[number];

@Schema({ timestamps: true })
export class QueueEntry extends Auditable {
  @Prop({ required: true, match: /^\d{4}-\d{2}-\d{2}$/ })
  queueDate: string;

  @Prop({ required: true, min: 1 })
  queueNumber: number;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Worshipper',
    required: true,
  })
  worshipperId: Types.ObjectId;

  @Prop({ type: [String], enum: QUEUE_PRIORITY_REASONS, default: [] })
  priorityReasons: QueuePriorityReason[];

  @Prop({ required: true, min: 0, max: 1, default: 0 })
  priorityRank: number;

  @Prop({ min: 1, max: 120 })
  elderlyPriorityAgeThreshold?: number;

  @Prop()
  priorityMarkedAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  priorityMarkedBy?: Types.ObjectId;

  @Prop({
    type: String,
    required: true,
    enum: QUEUE_STATUSES,
    default: 'waiting',
  })
  status: QueueStatus;

  @Prop()
  startedAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  startedBy?: Types.ObjectId;

  @Prop()
  completedAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  completedBy?: Types.ObjectId;

  @Prop()
  onHoldAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  onHoldBy?: Types.ObjectId;

  @Prop()
  resumedAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  resumedBy?: Types.ObjectId;
}

export type QueueEntryDocument = HydratedDocument<QueueEntry>;
export const QueueEntrySchema = SchemaFactory.createForClass(QueueEntry);
QueueEntrySchema.plugin(AuditPlugin);
QueueEntrySchema.index({ queueDate: 1, queueNumber: 1 }, { unique: true });
QueueEntrySchema.index({ queueDate: 1, status: 1, queueNumber: 1 });
QueueEntrySchema.index(
  { queueDate: 1, worshipperId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['waiting', 'in_progress', 'on_hold'] },
    },
  },
);
