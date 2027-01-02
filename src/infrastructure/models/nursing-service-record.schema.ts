import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { AuditPlugin, Auditable } from '../plugins/audit.plugin.js';

export const NURSING_SERVICE_TYPES = [
  'vital_signs',
  'wound_dressing',
  'nursing_observation',
  'basic_emergency_care',
  'other',
] as const;

export type NursingServiceType = (typeof NURSING_SERVICE_TYPES)[number];

@Schema({ timestamps: true })
export class NursingServiceRecord extends Auditable {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'QueueEntry',
    required: true,
  })
  queueEntryId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Consultation' })
  consultationId?: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Worshipper',
    required: true,
  })
  worshipperId: Types.ObjectId;

  @Prop({
    type: String,
    required: true,
    enum: NURSING_SERVICE_TYPES,
  })
  type: NursingServiceType;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  details: Record<string, unknown>;

  @Prop({ trim: true, maxlength: 4000 })
  notes?: string;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: true,
  })
  performedBy: Types.ObjectId;

  @Prop({ required: true, default: Date.now })
  performedAt: Date;
}

export type NursingServiceRecordDocument =
  HydratedDocument<NursingServiceRecord>;
export const NursingServiceRecordSchema =
  SchemaFactory.createForClass(NursingServiceRecord);
NursingServiceRecordSchema.plugin(AuditPlugin);
NursingServiceRecordSchema.index({ queueEntryId: 1, createdAt: -1 });
NursingServiceRecordSchema.index({ worshipperId: 1, createdAt: -1 });
