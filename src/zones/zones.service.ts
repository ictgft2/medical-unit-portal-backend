import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Area } from '../infrastructure/models/area.schema.js';
import { Zone, ZoneDocument } from '../infrastructure/models/zone.schema.js';
import type { CreateZoneDto, UpdateZoneDto } from '../shared/dtos/zone.dto.js';

@Injectable()
export class ZonesService {
  constructor(
    @InjectModel(Zone.name) private readonly zoneModel: Model<Zone>,
    @InjectModel(Area.name) private readonly areaModel: Model<Area>,
  ) {}

  async list(): Promise<ZoneDocument[]> {
    return this.zoneModel
      .find({ isDeleted: { $ne: true } })
      .sort({ name: 1 })
      .exec();
  }

  async get(id: string): Promise<ZoneDocument> {
    return this.findZone(id);
  }

  async create(
    input: CreateZoneDto,
    actorId: Types.ObjectId,
  ): Promise<ZoneDocument> {
    const zone = {
      name: this.normalizeField(input.name, 'name'),
      address: this.normalizeField(input.address, 'address'),
      areaId: await this.validateAreaId(input.areaId),
      isActive: this.normalizeIsActive(input.isActive),
      createdBy: actorId,
      updatedBy: actorId,
    };

    const duplicate = await this.zoneModel
      .findOne({
        $or: [{ name: zone.name }, { address: zone.address }],
      })
      .select('_id')
      .exec();
    if (duplicate) {
      throw new ConflictException(
        'A zone with this name or address already exists',
      );
    }

    try {
      return await this.zoneModel.create(zone);
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException(
          'A zone with this name or address already exists',
        );
      }
      throw error;
    }
  }

  async update(
    id: string,
    changes: UpdateZoneDto,
    actorId: Types.ObjectId,
  ): Promise<ZoneDocument> {
    const zone = await this.findZone(id);
    const update: Partial<Zone> = {};
    if (changes.name !== undefined) {
      update.name = this.normalizeField(changes.name, 'name');
    }
    if (changes.address !== undefined) {
      update.address = this.normalizeField(changes.address, 'address');
    }
    if (changes.areaId !== undefined) {
      update.areaId = await this.validateAreaId(changes.areaId);
    }
    if (changes.isActive !== undefined) {
      update.isActive = this.normalizeIsActive(changes.isActive);
    }
    update.updatedBy = actorId;

    const duplicateCriteria: Array<{ name?: string; address?: string }> = [];
    if (update.name !== undefined) {
      duplicateCriteria.push({ name: update.name });
    }
    if (update.address !== undefined) {
      duplicateCriteria.push({ address: update.address });
    }
    if (duplicateCriteria.length > 0) {
      const duplicate = await this.zoneModel
        .findOne({
          _id: { $ne: zone._id },
          $or: duplicateCriteria,
        })
        .select('_id')
        .exec();
      if (duplicate) {
        throw new ConflictException(
          'A zone with this name or address already exists',
        );
      }
    }

    try {
      Object.assign(zone, update);
      return await zone.save();
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException(
          'A zone with this name or address already exists',
        );
      }
      throw error;
    }
  }

  async delete(
    id: string,
    actorId: Types.ObjectId,
  ): Promise<{ message: string }> {
    const zone = await this.findZone(id);
    zone.isActive = false;
    zone.isDeleted = true;
    zone.updatedBy = actorId;
    await zone.save();
    return { message: 'Zone deleted' };
  }

  private async findZone(id: string): Promise<ZoneDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid zone ID');
    }

    const zone = await this.zoneModel
      .findOne({ _id: id, isDeleted: { $ne: true } })
      .exec();
    if (!zone) {
      throw new NotFoundException('Zone not found');
    }
    return zone;
  }

  private async validateAreaId(
    areaId: string | null | undefined,
  ): Promise<Types.ObjectId | null> {
    if (areaId == null) {
      return null;
    }
    if (typeof areaId !== 'string' || !Types.ObjectId.isValid(areaId)) {
      throw new BadRequestException('Area ID must be a valid MongoDB ID');
    }

    const areaExists = await this.areaModel
      .exists({ _id: areaId, isDeleted: { $ne: true } })
      .exec();
    if (!areaExists) {
      throw new NotFoundException('Area not found');
    }
    return new Types.ObjectId(areaId);
  }

  private normalizeField(value: string, field: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new BadRequestException(`${field} must be a non-empty string`);
    }
    return value.trim().toLowerCase();
  }

  private normalizeIsActive(value: boolean | undefined): boolean | undefined {
    if (value !== undefined && typeof value !== 'boolean') {
      throw new BadRequestException('isActive must be a boolean');
    }
    return value;
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    );
  }
}
