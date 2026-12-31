import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { AuditPlugin, Auditable } from '../plugins/audit.plugin.js';

@Schema({ timestamps: true })
export class Area extends Auditable {
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  name: string;
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  address: string;
}

export type AreaDocument = HydratedDocument<Area>;
export const AreaSchema = SchemaFactory.createForClass(Area);
AreaSchema.plugin(AuditPlugin);
