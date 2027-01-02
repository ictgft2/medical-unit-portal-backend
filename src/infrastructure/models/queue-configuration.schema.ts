import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { AuditPlugin, Auditable } from '../plugins/audit.plugin.js';

@Schema({ timestamps: true })
export class QueueConfiguration extends Auditable {
  @Prop({ required: true, unique: true, enum: ['queue'] })
  key: 'queue';

  @Prop({ required: true, min: 1, max: 120, default: 65 })
  elderlyPriorityAge: number;
}

export type QueueConfigurationDocument = HydratedDocument<QueueConfiguration>;
export const QueueConfigurationSchema =
  SchemaFactory.createForClass(QueueConfiguration);
QueueConfigurationSchema.plugin(AuditPlugin);
