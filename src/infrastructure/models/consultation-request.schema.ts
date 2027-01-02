import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { AuditPlugin, Auditable } from '../plugins/audit.plugin.js';

export const CONSULTATION_REQUEST_TYPES = [
  'laboratory',
  'vital_signs',
  'injection',
] as const;

export type ConsultationRequestType =
  (typeof CONSULTATION_REQUEST_TYPES)[number];

export const CONSULTATION_REQUEST_STATUSES = [
  'requested',
  'in_progress',
  'completed',
  'cancelled',
] as const;

export type ConsultationRequestStatus =
  (typeof CONSULTATION_REQUEST_STATUSES)[number];

@Schema({ _id: false })
export class LaboratoryRequestWorkflow {
  @Prop()
  identityConfirmedAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  identityConfirmedBy?: Types.ObjectId;

  @Prop()
  sampleCollectedAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  sampleCollectedBy?: Types.ObjectId;
}

export const LaboratoryRequestWorkflowSchema = SchemaFactory.createForClass(
  LaboratoryRequestWorkflow,
);

@Schema({ timestamps: true })
export class ConsultationRequest extends Auditable {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Consultation',
    required: true,
  })
  consultationId: Types.ObjectId;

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
  requestedBy: Types.ObjectId;

  @Prop({
    type: String,
    required: true,
    enum: CONSULTATION_REQUEST_TYPES,
  })
  type: ConsultationRequestType;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  details: Record<string, unknown>;

  @Prop({
    type: String,
    required: true,
    enum: CONSULTATION_REQUEST_STATUSES,
    default: 'requested',
  })
  status: ConsultationRequestStatus;

  @Prop({ type: MongooseSchema.Types.Mixed })
  resultDetails?: Record<string, unknown>;

  @Prop({ trim: true, maxlength: 4000 })
  resultNotes?: string;

  @Prop()
  processingStartedAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  processingStartedBy?: Types.ObjectId;

  @Prop({ type: LaboratoryRequestWorkflowSchema })
  laboratoryWorkflow?: LaboratoryRequestWorkflow;

  @Prop()
  completedAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  completedBy?: Types.ObjectId;
}

export type ConsultationRequestDocument = HydratedDocument<ConsultationRequest>;
export const ConsultationRequestSchema =
  SchemaFactory.createForClass(ConsultationRequest);
ConsultationRequestSchema.plugin(AuditPlugin);
ConsultationRequestSchema.index({ consultationId: 1, createdAt: 1 });
ConsultationRequestSchema.index({ worshipperId: 1, status: 1, createdAt: -1 });
ConsultationRequestSchema.index({ type: 1, status: 1, createdAt: 1 });
