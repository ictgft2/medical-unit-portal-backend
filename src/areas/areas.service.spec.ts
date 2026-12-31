import { ConflictException } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { Area } from '../infrastructure/models/area.schema.js';
import { Zone } from '../infrastructure/models/zone.schema.js';
import { AreasService } from './areas.service.js';

describe('AreasService', () => {
  it('checks for an existing name or address before creating an area', async () => {
    const findOne = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue({ _id: new Types.ObjectId() }),
      }),
    });
    const create = vi.fn();
    const areaModel = { findOne, create } as unknown as Model<Area>;
    const service = new AreasService(areaModel, {} as Model<Zone>);

    await expect(
      service.create(
        { name: 'North Campus', address: '123 Main Street' },
        new Types.ObjectId(),
      ),
    ).rejects.toThrow(ConflictException);

    expect(findOne).toHaveBeenCalledWith({
      $or: [{ name: 'north campus' }, { address: '123 main street' }],
    });
    expect(create).not.toHaveBeenCalled();
  });

  it('soft-deletes an area when no live zones reference it', async () => {
    const area = {
      _id: new Types.ObjectId(),
      isActive: true,
      isDeleted: false,
      updatedBy: null,
      save: vi.fn().mockResolvedValue(undefined),
    };
    const areaModel = {
      findOne: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue(area),
      }),
    } as unknown as Model<Area>;
    const exists = vi.fn().mockReturnValue({
      exec: vi.fn().mockResolvedValue(null),
    });
    const zoneModel = {
      exists,
    } as unknown as Model<Zone>;
    const service = new AreasService(areaModel, zoneModel);
    const actorId = new Types.ObjectId();

    await service.delete(area._id.toString(), actorId);

    expect(area.isDeleted).toBe(true);
    expect(area.isActive).toBe(false);
    expect(area.updatedBy).toBe(actorId);
    expect(area.save).toHaveBeenCalledOnce();
    expect(exists).toHaveBeenCalledWith({
      areaId: area._id,
      isDeleted: { $ne: true },
    });
  });
});
