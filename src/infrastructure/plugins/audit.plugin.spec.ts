import { AreaSchema } from '../models/area.schema.js';
import { RoleSchema } from '../models/role.schema.js';
import { UserSchema } from '../models/user.schema.js';
import { ZoneSchema } from '../models/zone.schema.js';
import { WorshipperSchema } from '../models/worshipper.schema.js';

describe('AuditPlugin', () => {
  it.each([AreaSchema, ZoneSchema, RoleSchema, UserSchema, WorshipperSchema])(
    'adds audit fields with defaults to each schema',
    (schema) => {
      expect(schema.options.timestamps).toBe(true);
      expect(schema.path('createdAt')).toBeDefined();
      expect(schema.path('updatedAt')).toBeDefined();
      expect(schema.path('createdBy')?.options.ref).toBe('User');
      expect(schema.path('updatedBy')?.options.ref).toBe('User');
      expect(schema.path('isActive')?.options.default).toBe(true);
      expect(schema.path('isDeleted')?.options.default).toBe(false);
    },
  );
});
