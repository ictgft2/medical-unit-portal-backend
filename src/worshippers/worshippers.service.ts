import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Area } from '../infrastructure/models/area.schema.js';
import {
  Worshipper,
  WorshipperDocument,
} from '../infrastructure/models/worshipper.schema.js';
import { Zone } from '../infrastructure/models/zone.schema.js';
import type { CreateWorshipperDto } from '../shared/dtos/worshipper.dto.js';
import { calculateAge } from '../shared/utils/age.js';

@Injectable()
export class WorshippersService {
  constructor(
    @InjectModel(Worshipper.name)
    private readonly worshipperModel: Model<Worshipper>,
    @InjectModel(Area.name) private readonly areaModel: Model<Area>,
    @InjectModel(Zone.name) private readonly zoneModel: Model<Zone>,
  ) {}

  async search(query: string): Promise<WorshipperDocument[]> {
    if (typeof query !== 'string' || query.trim().length === 0) {
      throw new BadRequestException('Search query must not be empty');
    }

    const searchTerm = query.trim();
    if (searchTerm.length > 254) {
      throw new BadRequestException(
        'Search query must be at most 254 characters',
      );
    }

    const phoneTerm = searchTerm.replace(/[\s().-]/g, '');
    const textPattern = new RegExp(this.escapeRegex(searchTerm), 'i');
    const searchCriteria: Record<string, RegExp>[] = [
      { worshipperNumber: textPattern },
      { fullName: textPattern },
      { dateOfBirth: textPattern },
      { email: textPattern },
    ];
    if (phoneTerm.length > 0) {
      searchCriteria.push({
        phoneNumber: new RegExp(this.escapeRegex(phoneTerm), 'i'),
      });
    }

    const matches = await this.worshipperModel
      .find({
        isDeleted: { $ne: true },
        $or: searchCriteria,
      })
      .sort({ createdAt: -1 })
      .limit(20)
      .select(
        '_id worshipperNumber fullName age dateOfBirth gender phoneNumber email areaId zoneId isActive',
      )
      .exec();
    return matches.map((worshipper) => {
      if (worshipper.dateOfBirth) {
        worshipper.age = calculateAge(worshipper.dateOfBirth);
      }
      return worshipper;
    });
  }

  async create(
    input: CreateWorshipperDto,
    actorId: Types.ObjectId,
  ): Promise<WorshipperDocument> {
    const fullName = this.validateFullName(input.fullName);
    const dateOfBirth = this.validateDateOfBirth(input.dateOfBirth);
    const age = dateOfBirth
      ? calculateAge(dateOfBirth)
      : this.validateAge(input.age);
    if (dateOfBirth && input.age !== undefined) {
      const suppliedAge = this.validateAge(input.age);
      if (suppliedAge !== age) {
        throw new BadRequestException(
          'Age does not match the supplied date of birth',
        );
      }
    }
    this.validateGender(input.gender);
    const phoneNumber = this.validatePhoneNumber(input.phoneNumber);
    const email = this.validateEmail(input.email);
    this.validateId(input.areaId, 'area');
    this.validateId(input.zoneId, 'zone');

    const area = await this.areaModel
      .findOne({
        _id: input.areaId,
        isActive: { $ne: false },
        isDeleted: { $ne: true },
      })
      .select('_id')
      .exec();
    if (!area) {
      throw new NotFoundException('Active area not found');
    }

    const zone = await this.zoneModel
      .findOne({
        _id: input.zoneId,
        areaId: area._id,
        isActive: { $ne: false },
        isDeleted: { $ne: true },
      })
      .select('_id')
      .exec();
    if (!zone) {
      throw new NotFoundException('Active zone not found in the selected area');
    }

    const duplicateCriteria: Record<string, unknown>[] = [
      {
        fullName,
        age,
        gender: input.gender,
        areaId: area._id,
        zoneId: zone._id,
      },
      ...(dateOfBirth ? [{ fullName, gender: input.gender, dateOfBirth }] : []),
      ...(email ? [{ email }] : []),
      ...(phoneNumber ? [{ phoneNumber }] : []),
    ];

    const duplicate = await this.worshipperModel
      .findOne({
        isDeleted: { $ne: true },
        $or: duplicateCriteria,
      })
      .select('_id')
      .exec();
    if (duplicate) {
      throw new ConflictException(
        'A worshipper with matching details already exists',
      );
    }

    const newWorshipper = {
      fullName,
      age,
      dateOfBirth,
      gender: input.gender,
      phoneNumber,
      email,
      areaId: area._id,
      zoneId: zone._id,
      createdBy: actorId,
      updatedBy: actorId,
    };

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const worshipperNumber = await this.generateWorshipperNumber();
      try {
        return await this.worshipperModel.create({
          ...newWorshipper,
          worshipperNumber,
        });
      } catch (error) {
        if (this.isWorshipperNumberDuplicate(error)) {
          continue;
        }
        if (this.isDuplicateKeyError(error)) {
          throw new ConflictException(
            'A worshipper with matching details already exists',
          );
        }
        throw error;
      }
    }

    throw new ConflictException(
      'Could not generate a unique worshipper number; please try again',
    );
  }

  private async generateWorshipperNumber(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const number = `W-${randomBytes(4).toString('hex').toUpperCase()}`;
      const existing = await this.worshipperModel
        .exists({ worshipperNumber: number })
        .exec();
      if (!existing) {
        return number;
      }
    }

    throw new ConflictException(
      'Could not generate a unique worshipper number; please try again',
    );
  }

  private isWorshipperNumberDuplicate(error: unknown): boolean {
    if (
      typeof error !== 'object' ||
      error === null ||
      !('code' in error) ||
      error.code !== 11000 ||
      !('keyPattern' in error)
    ) {
      return false;
    }

    const keyPattern = error.keyPattern;
    return (
      typeof keyPattern === 'object' &&
      keyPattern !== null &&
      'worshipperNumber' in keyPattern
    );
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    );
  }

  private validateFullName(fullName: string): string {
    if (typeof fullName !== 'string' || fullName.trim().length === 0) {
      throw new BadRequestException('Full name must be a non-empty string');
    }
    if (fullName.trim().length > 120) {
      throw new BadRequestException('Full name must be at most 120 characters');
    }
    return fullName.trim();
  }

  private validateAge(age: number | undefined): number {
    if (
      typeof age !== 'number' ||
      !Number.isInteger(age) ||
      age < 0 ||
      age > 120
    ) {
      throw new BadRequestException(
        'Age must be a whole number between 0 and 120 when date of birth is not supplied',
      );
    }
    return age;
  }

  private validateDateOfBirth(
    dateOfBirth: string | undefined,
  ): string | undefined {
    if (dateOfBirth === undefined) {
      return undefined;
    }
    if (typeof dateOfBirth !== 'string') {
      throw new BadRequestException(
        'Date of birth must use the YYYY-MM-DD format',
      );
    }

    const normalized = dateOfBirth.trim();
    if (normalized.length === 0) {
      return undefined;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
      throw new BadRequestException(
        'Date of birth must use the YYYY-MM-DD format',
      );
    }

    try {
      const age = calculateAge(normalized);
      if (age < 0 || age > 120) {
        throw new BadRequestException(
          'Date of birth must represent an age between 0 and 120',
        );
      }
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException(
        'Date of birth must be a valid calendar date',
      );
    }
    return normalized;
  }

  private validateGender(gender: string): void {
    if (gender !== 'Male' && gender !== 'Female') {
      throw new BadRequestException('Gender must be Male or Female');
    }
  }

  private validatePhoneNumber(
    phoneNumber: string | undefined,
  ): string | undefined {
    if (phoneNumber === undefined) {
      return undefined;
    }
    if (typeof phoneNumber !== 'string') {
      throw new BadRequestException('Phone number must be a string');
    }

    const trimmed = phoneNumber.trim();
    const normalized = trimmed.replace(/[\s().-]/g, '');
    const digits = normalized.replace(/\D/g, '');
    if (
      trimmed.length === 0 ||
      trimmed.length > 32 ||
      !/^\+?[\d\s().-]+$/.test(trimmed) ||
      digits.length < 7 ||
      digits.length > 15
    ) {
      throw new BadRequestException('Phone number must contain 7-15 digits');
    }
    return normalized;
  }

  private validateEmail(email: string | undefined): string | undefined {
    if (email === undefined) {
      return undefined;
    }
    if (typeof email !== 'string') {
      throw new BadRequestException('Email must be a string');
    }

    const normalized = email.trim().toLowerCase();
    if (
      normalized.length === 0 ||
      normalized.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
    ) {
      throw new BadRequestException('Email must be a valid email address');
    }
    return normalized;
  }

  private validateId(id: string, field: string): void {
    if (typeof id !== 'string' || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`${field} ID must be a valid MongoDB ID`);
    }
  }

  private escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
