import { RefreshToken, IRefreshToken } from '../models/refreshToken.model.js';
import { env } from '../config/env.js';
import ms from 'ms';

export interface CreateRefreshTokenDTO {
  userId: string;
  tokenHash: string;
  tenantId?: string | null;
  userAgent?: string;
}

export class RefreshTokenRepository {
  async create(data: CreateRefreshTokenDTO): Promise<IRefreshToken> {
    // Parse the JWT_REFRESH_EXPIRY string (e.g. '7d') to milliseconds
    const expiryMs = ms(env.JWT_REFRESH_EXPIRY as ms.StringValue);
    const expiresAt = new Date(Date.now() + expiryMs);

    return RefreshToken.create({
      userId: data.userId,
      tokenHash: data.tokenHash,
      tenantId: data.tenantId ?? null,
      userAgent: data.userAgent,
      expiresAt,
    });
  }

  async findByHash(tokenHash: string): Promise<IRefreshToken | null> {
    return RefreshToken.findOne({ tokenHash });
  }

  async deleteByHash(tokenHash: string): Promise<void> {
    await RefreshToken.deleteOne({ tokenHash });
  }

  async deleteAllByUserId(userId: string): Promise<void> {
    await RefreshToken.deleteMany({ userId });
  }
}

export const refreshTokenRepository = new RefreshTokenRepository();
