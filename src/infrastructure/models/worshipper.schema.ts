import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';
import { AuditPlugin, Auditable } from '../plugins/audit.plugin.js';

@Schema({ timestamps: true })
export class Worshipper extends Auditable {
  @Prop({ required: true, trim: true, maxlength: 120 })
  fullName: string;

  @Prop({ required: true, min: 0, max: 120 })
  age: number;

  @Prop({ trim: true, match: /^\d{4}-\d{2}-\d{2}$/ })
  dateOfBirth?: string;

  @Prop({ required: true, enum: ['Male', 'Female'] })
  gender: 'Male' | 'Female';

  @Prop({ required: true, unique: true, trim: true, maxlength: 10 })
  worshipperNumber: string;

  @Prop({ trim: true, maxlength: 32 })
  phoneNumber?: string;

  @Prop({ trim: true, lowercase: true, maxlength: 254 })
  email?: string;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Area',
    required: true,
  })
  areaId: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Zone',
    required: true,
  })
  zoneId: Types.ObjectId;
}

export type WorshipperDocument = HydratedDocument<Worshipper>;
export const WorshipperSchema = SchemaFactory.createForClass(Worshipper);
WorshipperSchema.plugin(AuditPlugin);
WorshipperSchema.index(
  { email: 1 },
  {
    unique: true,
    partialFilterExpression: { email: { $type: 'string' }, isDeleted: false },
  },
);
WorshipperSchema.index(
  { phoneNumber: 1 },
  {
    unique: true,
    partialFilterExpression: {
      phoneNumber: { $type: 'string' },
      isDeleted: false,
    },
  },
);
WorshipperSchema.index(
  { fullName: 1, age: 1, gender: 1, areaId: 1, zoneId: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false } },
);
