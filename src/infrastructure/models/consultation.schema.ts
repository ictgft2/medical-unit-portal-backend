import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { AuditPlugin, Auditable } from '../plugins/audit.plugin.js';

export const CONSULTATION_STATUSES = [
  'in_progress',
  'completed',
  'cancelled',
] as const;

export type ConsultationStatus = (typeof CONSULTATION_STATUSES)[number];

@Schema({ timestamps: true })
export class Consultation extends Auditable {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Worshipper',
    required: true,
  })
  worshipperId: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'QueueEntry',
    required: true,
    unique: true,
  })
  queueEntryId: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: true,
  })
  doctorId: Types.ObjectId;

  @Prop({
    type: String,
    required: true,
    enum: CONSULTATION_STATUSES,
    default: 'in_progress',
  })
  status: ConsultationStatus;

  @Prop({ trim: true, maxlength: 4000 })
  consultationNotes?: string;

  @Prop({ trim: true, maxlength: 4000 })
  diagnosis?: string;

  @Prop({ trim: true, maxlength: 4000 })
  treatmentPlan?: string;

  @Prop({ trim: true, maxlength: 4000 })
  instructions?: string;

  @Prop()
  completedAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  completedBy?: Types.ObjectId;

  @Prop()
  cancelledAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  cancelledBy?: Types.ObjectId;
}

export type ConsultationDocument = HydratedDocument<Consultation>;
export const ConsultationSchema = SchemaFactory.createForClass(Consultation);
ConsultationSchema.plugin(AuditPlugin);
ConsultationSchema.index({ worshipperId: 1, createdAt: -1 });
ConsultationSchema.index({ doctorId: 1, status: 1, createdAt: -1 });
