import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { Area } from '../infrastructure/models/area.schema.js';
import { Worshipper } from '../infrastructure/models/worshipper.schema.js';
import { Zone } from '../infrastructure/models/zone.schema.js';
import { CreateWorshipperDto } from '../shared/dtos/worshipper.dto.js';
import { WorshippersService } from './worshippers.service.js';

describe('WorshippersService', () => {
  const area = { _id: new Types.ObjectId() };
  const zone = { _id: new Types.ObjectId() };
  const input: CreateWorshipperDto = {
    fullName: '  Jane Doe ',
    age: 34,
    gender: 'Female',
    phoneNumber: ' +1 555-555-5555 ',
    email: ' Jane.Doe@Example.com ',
    areaId: area._id.toString(),
    zoneId: zone._id.toString(),
  };

  it('searches non-deleted records by number, name, email, or phone with a result cap', async () => {
    const matches = [{ _id: new Types.ObjectId() }];
    const exec = vi.fn().mockResolvedValue(matches);
    const select = vi.fn().mockReturnValue({ exec });
    const limit = vi.fn().mockReturnValue({ select });
    const sort = vi.fn().mockReturnValue({ limit });
    const find = vi.fn().mockReturnValue({ sort });
    const service = new WorshippersService(
      { find } as unknown as Model<Worshipper>,
      {} as Model<Area>,
      {} as Model<Zone>,
    );

    await expect(service.search('Jane (Doe)')).resolves.toEqual(matches);

    expect(find).toHaveBeenCalledWith({
      isDeleted: { $ne: true },
      $or: [
        { worshipperNumber: /Jane \(Doe\)/i },
        { fullName: /Jane \(Doe\)/i },
        { dateOfBirth: /Jane \(Doe\)/i },
        { email: /Jane \(Doe\)/i },
        { phoneNumber: /JaneDoe/i },
      ],
    });
    expect(limit).toHaveBeenCalledWith(20);
    expect(select).toHaveBeenCalledWith(
      '_id worshipperNumber fullName age dateOfBirth gender phoneNumber email areaId zoneId isActive',
    );
  });

  it('rejects empty search queries', async () => {
    const find = vi.fn();
    const service = new WorshippersService(
      { find } as unknown as Model<Worshipper>,
      {} as Model<Area>,
      {} as Model<Zone>,
    );

    await expect(service.search('  ')).rejects.toThrow(BadRequestException);
    expect(find).not.toHaveBeenCalled();
  });

  it('does not turn punctuation-only phone queries into a match-all search', async () => {
    const exec = vi.fn().mockResolvedValue([]);
    const select = vi.fn().mockReturnValue({ exec });
    const limit = vi.fn().mockReturnValue({ select });
    const sort = vi.fn().mockReturnValue({ limit });
    const find = vi.fn().mockReturnValue({ sort });
    const service = new WorshippersService(
      { find } as unknown as Model<Worshipper>,
      {} as Model<Area>,
      {} as Model<Zone>,
    );

    await service.search('---');

    expect(find).toHaveBeenCalledWith({
      isDeleted: { $ne: true },
      $or: [
        { worshipperNumber: /---/i },
        { fullName: /---/i },
        { dateOfBirth: /---/i },
        { email: /---/i },
      ],
    });
  });

  it('creates a worshipper linked to a zone in the selected area', async () => {
    const findWorshipper = vi.fn().mockReturnValue(query(null));
    const findArea = vi.fn().mockReturnValue(query(area));
    const findZone = vi.fn().mockReturnValue(query(zone));
    const create = vi.fn().mockResolvedValue({ _id: new Types.ObjectId() });
    const service = createService(findWorshipper, findArea, findZone, create);
    const actorId = new Types.ObjectId();

    await service.create(input, actorId);

    expect(findZone).toHaveBeenCalledWith(
      expect.objectContaining({ areaId: area._id }),
    );
    expect(findWorshipper).toHaveBeenCalledWith(
      expect.objectContaining({
        $or: expect.arrayContaining([
          expect.objectContaining({
            fullName: 'Jane Doe',
            age: 34,
            gender: 'Female',
            areaId: area._id,
            zoneId: zone._id,
          }),
          { email: 'jane.doe@example.com' },
          { phoneNumber: '+15555555555' },
        ]),
      }),
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: 'Jane Doe',
        phoneNumber: '+15555555555',
        email: 'jane.doe@example.com',
        areaId: area._id,
        zoneId: zone._id,
        createdBy: actorId,
        updatedBy: actorId,
      }),
    );
    expect(create.mock.calls[0][0].worshipperNumber).toMatch(/^W-[A-F0-9]{8}$/);
  });

  it('calculates and stores age from an optional date of birth', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-02T12:00:00.000Z'));

    try {
      const create = vi.fn().mockResolvedValue({});
      const service = createService(
        vi.fn().mockReturnValue(query(null)),
        vi.fn().mockReturnValue(query(area)),
        vi.fn().mockReturnValue(query(zone)),
        create,
      );

      await service.create(
        {
          fullName: input.fullName,
          age: undefined,
          gender: input.gender,
          phoneNumber: input.phoneNumber,
          email: input.email,
          dateOfBirth: '1960-01-02',
          areaId: input.areaId,
          zoneId: input.zoneId,
        },
        new Types.ObjectId(),
      );

      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          age: 67,
          dateOfBirth: '1960-01-02',
        }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects a date of birth that does not match a supplied age', async () => {
    const service = createService(vi.fn(), vi.fn(), vi.fn(), vi.fn());

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-02T12:00:00.000Z'));
    try {
      await expect(
        service.create(
          {
            fullName: input.fullName,
            age: 40,
            gender: input.gender,
            phoneNumber: input.phoneNumber,
            email: input.email,
            dateOfBirth: '2000-01-02',
            areaId: input.areaId,
            zoneId: input.zoneId,
          },
          new Types.ObjectId(),
        ),
      ).rejects.toThrow(BadRequestException);
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects a zone that does not belong to the selected area', async () => {
    const findWorshipper = vi.fn().mockReturnValue(query(null));
    const findArea = vi.fn().mockReturnValue(query(area));
    const findZone = vi.fn().mockReturnValue(query(null));
    const create = vi.fn();
    const service = createService(findWorshipper, findArea, findZone, create);

    await expect(service.create(input, new Types.ObjectId())).rejects.toThrow(
      NotFoundException,
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects matching worshipper details before insertion', async () => {
    const findWorshipper = vi
      .fn()
      .mockReturnValue(query({ _id: new Types.ObjectId() }));
    const findArea = vi.fn().mockReturnValue(query(area));
    const findZone = vi.fn().mockReturnValue(query(zone));
    const create = vi.fn();
    const service = createService(findWorshipper, findArea, findZone, create);

    await expect(service.create(input, new Types.ObjectId())).rejects.toThrow(
      ConflictException,
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('retries generated worshipper numbers when the unique index collides', async () => {
    const findWorshipper = vi.fn().mockReturnValue(query(null));
    const findArea = vi.fn().mockReturnValue(query(area));
    const findZone = vi.fn().mockReturnValue(query(zone));
    const create = vi
      .fn()
      .mockRejectedValue({ code: 11000, keyPattern: { worshipperNumber: 1 } });
    const service = createService(findWorshipper, findArea, findZone, create);

    await expect(service.create(input, new Types.ObjectId())).rejects.toThrow(
      ConflictException,
    );
    expect(create).toHaveBeenCalledTimes(5);
  });

  it('rejects ages outside the supported range', async () => {
    const service = createService(vi.fn(), vi.fn(), vi.fn(), vi.fn());

    await expect(
      service.create(
        {
          fullName: input.fullName,
          age: 121,
          gender: input.gender,
          areaId: input.areaId,
          zoneId: input.zoneId,
        },
        new Types.ObjectId(),
      ),
    ).rejects.toThrow(BadRequestException);
  });
});

function query(value: { _id: Types.ObjectId } | null) {
  return {
    select: vi.fn().mockReturnValue({
      exec: vi.fn().mockResolvedValue(value),
    }),
  };
}

function createService(
  findWorshipper: ReturnType<typeof vi.fn>,
  findArea: ReturnType<typeof vi.fn>,
  findZone: ReturnType<typeof vi.fn>,
  create: ReturnType<typeof vi.fn>,
  existsNumber: ReturnType<typeof vi.fn> = vi.fn().mockReturnValue({
    exec: vi.fn().mockResolvedValue(null),
  }),
): WorshippersService {
  return new WorshippersService(
    {
      findOne: findWorshipper,
      create,
      exists: existsNumber,
    } as unknown as Model<Worshipper>,
    { findOne: findArea } as unknown as Model<Area>,
    { findOne: findZone } as unknown as Model<Zone>,
  );
}
