import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { AuditPlugin, Auditable } from '../plugins/audit.plugin.js';

@Schema({ timestamps: true })
export class Role extends Auditable {
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  name: string;

  @Prop({ type: [String], required: true, default: [] })
  permissions: string[];
}

export type RoleDocument = HydratedDocument<Role>;
export const RoleSchema = SchemaFactory.createForClass(Role);
RoleSchema.plugin(AuditPlugin);
