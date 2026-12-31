import { ConflictException } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { Area } from '../infrastructure/models/area.schema.js';
import { Zone } from '../infrastructure/models/zone.schema.js';
import { ZonesService } from './zones.service.js';

describe('ZonesService', () => {
  it('checks for an existing name or address before creating a zone', async () => {
    const areaId = new Types.ObjectId();
    const findArea = vi.fn().mockReturnValue({
      exec: vi.fn().mockResolvedValue({ _id: areaId }),
    });
    const findOne = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue({ _id: new Types.ObjectId() }),
      }),
    });
    const create = vi.fn();
    const zoneModel = { findOne, create } as unknown as Model<Zone>;
    const areaModel = { exists: findArea } as unknown as Model<Area>;
    const service = new ZonesService(zoneModel, areaModel);

    await expect(
      service.create(
        {
          name: 'Emergency',
          address: '123 Main Street',
          areaId: areaId.toString(),
        },
        new Types.ObjectId(),
      ),
    ).rejects.toThrow(ConflictException);

    expect(findOne).toHaveBeenCalledWith({
      $or: [{ name: 'emergency' }, { address: '123 main street' }],
    });
    expect(create).not.toHaveBeenCalled();
  });

  it('soft-deletes a zone', async () => {
    const zone = {
      _id: new Types.ObjectId(),
      isActive: true,
      isDeleted: false,
      updatedBy: null,
      save: vi.fn().mockResolvedValue(undefined),
    };
    const zoneModel = {
      findOne: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue(zone),
      }),
    } as unknown as Model<Zone>;
    const areaModel = {} as Model<Area>;
    const service = new ZonesService(zoneModel, areaModel);
    const actorId = new Types.ObjectId();

    await service.delete(zone._id.toString(), actorId);

    expect(zone.isDeleted).toBe(true);
    expect(zone.isActive).toBe(false);
    expect(zone.updatedBy).toBe(actorId);
    expect(zone.save).toHaveBeenCalledOnce();
  });
});
