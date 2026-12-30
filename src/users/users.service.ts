import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../infrastructure/models/user.schema.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
  ) {}

  async findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email: email.trim().toLowerCase() }).exec();
  }

  async findById(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  async create(
    user: Omit<
      User,
      | 'refreshTokenHash'
      | 'resetTokenHash'
      | 'resetTokenExpiresAt'
      | 'roleIds'
    >,
  ) {
    return this.userModel.create({
      ...user,
      email: user.email.trim().toLowerCase(),
    });
  }

  async updatePassword(id: string, passwordHash: string): Promise<void> {
    await this.userModel
      .findByIdAndUpdate(id, {
        passwordHash,
        refreshTokenHash: undefined,
        resetTokenHash: undefined,
        resetTokenExpiresAt: undefined,
      })
      .exec();
  }

  async setRefreshTokenHash(
    id: string,
    refreshTokenHash: string,
  ): Promise<void> {
    await this.userModel.findByIdAndUpdate(id, { refreshTokenHash }).exec();
  }

  async findByRefreshTokenHash(
    refreshTokenHash: string,
  ): Promise<UserDocument | null> {
    return this.userModel.findOne({ refreshTokenHash }).exec();
  }

  async setResetToken(
    id: string,
    resetTokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.userModel
      .findByIdAndUpdate(id, {
        resetTokenHash,
        resetTokenExpiresAt: expiresAt,
      })
      .exec();
  }

  async findByResetToken(resetTokenHash: string): Promise<UserDocument | null> {
    return this.userModel
      .findOne({
        resetTokenHash,
        resetTokenExpiresAt: { $gt: new Date() },
      })
      .exec();
  }
}
