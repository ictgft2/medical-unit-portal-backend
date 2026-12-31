import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Area, AreaDocument } from '../infrastructure/models/area.schema.js';
import { Zone } from '../infrastructure/models/zone.schema.js';
import type { CreateAreaDto, UpdateAreaDto } from '../shared/dtos/area.dto.js';

@Injectable()
export class AreasService {
  constructor(
    @InjectModel(Area.name) private readonly areaModel: Model<Area>,
    @InjectModel(Zone.name) private readonly zoneModel: Model<Zone>,
  ) {}

  async list(): Promise<AreaDocument[]> {
    return this.areaModel
      .find({ isDeleted: { $ne: true } })
      .sort({ name: 1 })
      .exec();
  }

  async get(id: string): Promise<AreaDocument> {
    return this.findArea(id);
  }

  async create(
    input: CreateAreaDto,
    actorId: Types.ObjectId,
  ): Promise<AreaDocument> {
    const area = {
      name: this.normalizeField(input.name, 'name'),
      address: this.normalizeField(input.address, 'address'),
      isActive: this.normalizeIsActive(input.isActive),
      createdBy: actorId,
      updatedBy: actorId,
    };

    const duplicate = await this.areaModel
      .findOne({
        $or: [{ name: area.name }, { address: area.address }],
      })
      .select('_id')
      .exec();
    if (duplicate) {
      throw new ConflictException(
        'An area with this name or address already exists',
      );
    }

    try {
      return await this.areaModel.create(area);
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException(
          'An area with this name or address already exists',
        );
      }
      throw error;
    }
  }

  async update(
    id: string,
    changes: UpdateAreaDto,
    actorId: Types.ObjectId,
  ): Promise<AreaDocument> {
    const area = await this.findArea(id);
    const update: Partial<Area> = {};
    if (changes.name !== undefined) {
      update.name = this.normalizeField(changes.name, 'name');
    }
    if (changes.address !== undefined) {
      update.address = this.normalizeField(changes.address, 'address');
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
      const duplicate = await this.areaModel
        .findOne({
          _id: { $ne: area._id },
          $or: duplicateCriteria,
        })
        .select('_id')
        .exec();
      if (duplicate) {
        throw new ConflictException(
          'An area with this name or address already exists',
        );
      }
    }

    try {
      Object.assign(area, update);
      return await area.save();
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException(
          'An area with this name or address already exists',
        );
      }
      throw error;
    }
  }

  async delete(
    id: string,
    actorId: Types.ObjectId,
  ): Promise<{ message: string }> {
    const area = await this.findArea(id);
    const linkedZone = await this.zoneModel
      .exists({ areaId: area._id, isDeleted: { $ne: true } })
      .exec();
    if (linkedZone) {
      throw new ConflictException(
        'Remove this area from its zones before deleting it',
      );
    }

    area.isActive = false;
    area.isDeleted = true;
    area.updatedBy = actorId;
    await area.save();
    return { message: 'Area deleted' };
  }

  private async findArea(id: string): Promise<AreaDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid area ID');
    }

    const area = await this.areaModel
      .findOne({ _id: id, isDeleted: { $ne: true } })
      .exec();
    if (!area) {
      throw new NotFoundException('Area not found');
    }
    return area;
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
