import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { AuditPlugin, Auditable } from '../plugins/audit.plugin.js';

@Schema({ timestamps: true })
export class QueueCounter extends Auditable {
  @Prop({ required: true, unique: true })
  queueDate: string;

  @Prop({ required: true, min: 0 })
  lastNumber: number;
}

export type QueueCounterDocument = HydratedDocument<QueueCounter>;
export const QueueCounterSchema = SchemaFactory.createForClass(QueueCounter);
QueueCounterSchema.plugin(AuditPlugin);
