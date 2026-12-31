import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';
import { AuditPlugin, Auditable } from '../plugins/audit.plugin.js';

@Schema({ timestamps: true })
export class Zone extends Auditable {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'Area',
    default: null,
  })
  areaId: Types.ObjectId | null;
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  name: string;
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  address: string;
}

export type ZoneDocument = HydratedDocument<Zone>;
export const ZoneSchema = SchemaFactory.createForClass(Zone);
ZoneSchema.plugin(AuditPlugin);
