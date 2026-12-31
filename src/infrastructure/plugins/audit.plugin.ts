import { Schema as MongooseSchema, Types, type Schema } from 'mongoose';

export abstract class Auditable {
  declare createdAt?: Date;
  declare updatedAt?: Date;
  declare createdBy?: Types.ObjectId | null;
  declare updatedBy?: Types.ObjectId | null;
  declare isActive?: boolean;
  declare isDeleted?: boolean;
}

export function AuditPlugin(schema: Schema): void {
  schema.set('timestamps', true);
  schema.add({
    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false },
    createdBy: {
      type: MongooseSchema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: MongooseSchema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  });
}
