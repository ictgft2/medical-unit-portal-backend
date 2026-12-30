import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { UsersService } from '../users/users.service.js';
import { UserDocument } from '../infrastructure/models/user.schema.js';

interface AuthPayload {
  sub: string;
  email: string;
  name?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async signup(name: string | undefined, email: string, password: string) {
    if (!email || !password) {
      throw new UnauthorizedException('Email and password are required');
    }

    try {
      const user = await this.usersService.create({
        email,
        passwordHash: this.hashPassword(password),
        name,
      });
      return this.createAuthResult(user);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 11000
      ) {
        throw new ConflictException('Email already registered');
      }
      throw error;
    }
  }

  async login(email: string, password: string) {
    if (!email || !password) {
      throw new UnauthorizedException('Email and password are required');
    }

    const user = await this.usersService.findByEmail(email);
    if (!user || !this.verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.createAuthResult(user);
  }

  async forgotPassword(email: string) {
    const user = await this.usersService.findByEmail(email);

    if (user) {
      const resetToken = randomBytes(32).toString('hex');
      await this.usersService.setResetToken(
        user.id,
        this.hashResetToken(resetToken),
        new Date(Date.now() + 15 * 60 * 1000),
      );
      return {
        message: 'If the account exists, password reset instructions were sent',
        resetToken,
      };
    }

    return {
      message: 'If the account exists, password reset instructions were sent',
    };
  }

  async resetPassword(resetToken: string, password: string) {
    const user = await this.usersService.findByResetToken(
      this.hashResetToken(resetToken),
    );
    if (!user || !password) {
      throw new UnauthorizedException('Invalid reset token');
    }

    await this.usersService.updatePassword(
      user.id,
      this.hashPassword(password),
    );
    return { message: 'Password updated successfully' };
  }

  async validateUser(payload: AuthPayload): Promise<UserDocument | null> {
    return this.usersService.findById(payload.sub);
  }

  async refresh(user: AuthPayload & { refreshToken: string }) {
    const refreshTokenHash = this.hashResetToken(user.refreshToken);
    const storedUser =
      await this.usersService.findByRefreshTokenHash(refreshTokenHash);
    if (!storedUser || storedUser.id !== user.sub) {
      throw new UnauthorizedException();
    }

    return this.createTokens(storedUser);
  }

  private async createAuthResult(user: UserDocument) {
    const tokens = await this.createTokens(user);
    await this.usersService.setRefreshTokenHash(
      user.id,
      this.hashResetToken(tokens.refreshToken),
    );
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
      ...tokens,
    };
  }

  private async createTokens(user: UserDocument) {
    const payload: AuthPayload = {
      sub: user.id,
      email: user.email,
      name: user.name,
    };
    const accessSecret = this.configService.get<string>(
      'ACCESSTOKEN_SECRET_KEY',
    );
    const refreshSecret = this.configService.get<string>(
      'REFRESHTOKEN_SECRET_KEY',
    );

    if (!accessSecret || !refreshSecret) {
      throw new Error(
        'ACCESSTOKEN_SECRET_KEY and REFRESHTOKEN_SECRET_KEY must be configured',
      );
    }

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: accessSecret,
        expiresIn: 900,
      }),
      this.jwtService.signAsync(payload, {
        secret: refreshSecret,
        expiresIn: 604800,
      }),
    ]);

    return { accessToken, refreshToken };
  }

  private hashPassword(password: string): string {
    const salt = randomBytes(16).toString('hex');
    const derivedKey = scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derivedKey}`;
  }

  private verifyPassword(password: string, storedHash: string): boolean {
    const [salt, key] = storedHash.split(':');
    if (!salt || !key) {
      return false;
    }

    const derivedKey = scryptSync(password, salt, 64);
    const storedKey = Buffer.from(key, 'hex');
    return (
      storedKey.length === derivedKey.length &&
      timingSafeEqual(storedKey, derivedKey)
    );
  }

  private hashResetToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
