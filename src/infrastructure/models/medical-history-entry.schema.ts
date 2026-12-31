import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { AuditPlugin, Auditable } from '../plugins/audit.plugin.js';

export const MEDICAL_HISTORY_TYPES = [
  'condition',
  'allergy',
  'surgery',
  'current_medication',
] as const;

export type MedicalHistoryType = (typeof MEDICAL_HISTORY_TYPES)[number];

@Schema({ timestamps: true })
export class MedicalHistoryEntry extends Auditable {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Worshipper',
    required: true,
  })
  worshipperId: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: true,
  })
  recordedBy: Types.ObjectId;

  @Prop({
    type: String,
    required: true,
    enum: MEDICAL_HISTORY_TYPES,
  })
  type: MedicalHistoryType;

  @Prop({ required: true, trim: true, maxlength: 200 })
  title: string;

  @Prop({ trim: true, maxlength: 4000 })
  details?: string;

  @Prop({ default: true })
  isCurrent: boolean;
}

export type MedicalHistoryEntryDocument = HydratedDocument<MedicalHistoryEntry>;
export const MedicalHistoryEntrySchema =
  SchemaFactory.createForClass(MedicalHistoryEntry);
MedicalHistoryEntrySchema.plugin(AuditPlugin);
MedicalHistoryEntrySchema.index({ worshipperId: 1, isCurrent: 1, type: 1 });
