import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { AuditPlugin, Auditable } from '../plugins/audit.plugin.js';

export const PRESCRIPTION_STATUSES = ['active', 'discontinued'] as const;

export type PrescriptionStatus = (typeof PRESCRIPTION_STATUSES)[number];
export const MEDICINE_AVAILABILITY_STATUSES = [
  'available',
  'not_available',
] as const;
export type MedicineAvailabilityStatus =
  (typeof MEDICINE_AVAILABILITY_STATUSES)[number];

@Schema({ timestamps: true })
export class Prescription extends Auditable {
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
  prescribedBy: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 200 })
  medicationName: string;

  @Prop({ trim: true, maxlength: 100 })
  strength?: string;

  @Prop({ required: true, trim: true, maxlength: 200 })
  dose: string;

  @Prop({ required: true, trim: true, maxlength: 100 })
  route: string;

  @Prop({ required: true, trim: true, maxlength: 200 })
  frequency: string;

  @Prop({ required: true, trim: true, maxlength: 100 })
  duration: string;

  @Prop({ min: 1 })
  quantity?: number;

  @Prop({ trim: true, maxlength: 2000 })
  instructions?: string;

  @Prop({
    type: String,
    required: true,
    enum: PRESCRIPTION_STATUSES,
    default: 'active',
  })
  status: PrescriptionStatus;

  @Prop({ type: String, enum: MEDICINE_AVAILABILITY_STATUSES })
  availabilityStatus?: MedicineAvailabilityStatus;

  @Prop()
  availabilityCheckedAt?: Date;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  availabilityCheckedBy?: Types.ObjectId;

  @Prop()
  discontinuedAt?: Date;
}

export type PrescriptionDocument = HydratedDocument<Prescription>;
export const PrescriptionSchema = SchemaFactory.createForClass(Prescription);
PrescriptionSchema.plugin(AuditPlugin);
PrescriptionSchema.index({ consultationId: 1, createdAt: 1 });
PrescriptionSchema.index({ worshipperId: 1, createdAt: -1 });
