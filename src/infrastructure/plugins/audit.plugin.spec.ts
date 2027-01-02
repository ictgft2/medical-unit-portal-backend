import { AreaSchema } from '../models/area.schema.js';
import { ConsultationRequestSchema } from '../models/consultation-request.schema.js';
import { ConsultationSchema } from '../models/consultation.schema.js';
import { MedicalHistoryEntrySchema } from '../models/medical-history-entry.schema.js';
import { NursingServiceRecordSchema } from '../models/nursing-service-record.schema.js';
import { PrescriptionSchema } from '../models/prescription.schema.js';
import { QueueCounterSchema } from '../models/queue-counter.schema.js';
import { QueueConfigurationSchema } from '../models/queue-configuration.schema.js';
import { QueueEntrySchema } from '../models/queue-entry.schema.js';
import { RoleSchema } from '../models/role.schema.js';
import { UserSchema } from '../models/user.schema.js';
import { ZoneSchema } from '../models/zone.schema.js';
import { WorshipperSchema } from '../models/worshipper.schema.js';

describe('AuditPlugin', () => {
  it.each([
    AreaSchema,
    ZoneSchema,
    RoleSchema,
    UserSchema,
    WorshipperSchema,
    QueueCounterSchema,
    QueueConfigurationSchema,
    QueueEntrySchema,
    ConsultationSchema,
    ConsultationRequestSchema,
    PrescriptionSchema,
    MedicalHistoryEntrySchema,
    NursingServiceRecordSchema,
  ])('adds audit fields with defaults to each schema', (schema) => {
    expect(schema.options.timestamps).toBe(true);
    expect(schema.path('createdAt')).toBeDefined();
    expect(schema.path('updatedAt')).toBeDefined();
    expect(schema.path('createdBy')?.options.ref).toBe('User');
    expect(schema.path('updatedBy')?.options.ref).toBe('User');
    expect(schema.path('isActive')?.options.default).toBe(true);
    expect(schema.path('isDeleted')?.options.default).toBe(false);
  });
});
