import { userRepository } from '../repositories/user.repository.js';
import { refreshTokenRepository } from '../repositories/refreshToken.repository.js';
import { tenantRepository } from '../repositories/tenant.repository.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken, hashToken } from '../lib/jwt.js';
import { UnauthorizedError, NotFoundError, ConflictError } from '../errors/index.js';
import { UserRole } from '../types/roles.js';
import type { IUser } from '../models/user.model.js';
import type { RegisterDTO, LoginDTO } from '../schemas/auth.schema.js';

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

interface AuthResult extends AuthTokens {
  user: Omit<IUser, 'passwordHash'>;
}

export class AuthService {
  private buildTokens(user: IUser): AuthTokens {
    const tenantId = user.tenantId ? String(user.tenantId) : null;

    const accessToken = signAccessToken({
      sub: String(user._id),
      tenantId,
      role: user.role,
    });

    const { token: refreshToken } = signRefreshToken({
      sub: String(user._id),
      tenantId,
    });

    return { accessToken, refreshToken };
  }

  private async storeRefreshToken(
    user: IUser,
    rawRefreshToken: string,
    userAgent?: string,
  ): Promise<void> {
    const tokenHash = hashToken(rawRefreshToken);
    await refreshTokenRepository.create({
      userId: String(user._id),
      tokenHash,
      tenantId: user.tenantId ? String(user.tenantId) : null,
      userAgent,
    });
  }

  async register(
    dto: RegisterDTO,
    userAgent?: string,
  ): Promise<AuthResult> {
    // Resolve tenant
    const tenant = await tenantRepository.findBySlug(dto.tenantSlug);
    if (!tenant) throw new NotFoundError(`Tenant '${dto.tenantSlug}'`);
    if (!tenant.isActive) throw new UnauthorizedError('Tenant account is inactive');

    // Check email uniqueness within tenant
    const existing = await userRepository.findByEmail(String(tenant._id), dto.email);
    if (existing) throw new ConflictError('A user with this email already exists in this tenant');

    // Create user
    const user = await userRepository.create({
      tenantId: String(tenant._id),
      email: dto.email,
      password: dto.password,
      role: dto.role,
      firstName: dto.firstName,
      lastName: dto.lastName,
    });

    const { accessToken, refreshToken } = this.buildTokens(user);
    await this.storeRefreshToken(user, refreshToken, userAgent);

    return { user, accessToken, refreshToken };
  }

  async login(dto: LoginDTO, userAgent?: string): Promise<AuthResult> {
    // Resolve tenant
    const tenant = await tenantRepository.findBySlug(dto.tenantSlug);
    if (!tenant) throw new UnauthorizedError('Invalid credentials');
    if (!tenant.isActive) throw new UnauthorizedError('Tenant account is inactive');

    // Find user with password included
    const user = await userRepository.findByEmailWithPassword(String(tenant._id), dto.email);
    if (!user) throw new UnauthorizedError('Invalid credentials');
    if (!user.isActive) throw new UnauthorizedError('Your account is inactive');

    // Verify password
    const valid = await userRepository.verifyPassword(user, dto.password);
    if (!valid) throw new UnauthorizedError('Invalid credentials');

    const { accessToken, refreshToken } = this.buildTokens(user);
    await this.storeRefreshToken(user, refreshToken, userAgent);

    return { user, accessToken, refreshToken };
  }

  /**
   * Refresh token rotation:
   * 1. Verify JWT signature
   * 2. Lookup stored hash — if not found, token was already used or revoked
   * 3. Delete old stored token
   * 4. Issue new access + refresh token pair
   * 5. Store new refresh token hash
   *
   * This means a stolen refresh token can only be used ONCE.
   */
  async refreshTokens(rawRefreshToken: string, userAgent?: string): Promise<AuthTokens> {
    // Verify JWT
    const payload = verifyRefreshToken(rawRefreshToken);

    // Check stored hash
    const tokenHash = hashToken(rawRefreshToken);
    const stored = await refreshTokenRepository.findByHash(tokenHash);
    if (!stored) {
      throw new UnauthorizedError('Refresh token has been revoked or already used');
    }

    // Find the user
    const user = await userRepository.findById(payload.tenantId, payload.sub);
    if (!user || !user.isActive) {
      throw new UnauthorizedError('User not found or inactive');
    }

    // Rotate: delete old, issue new
    await refreshTokenRepository.deleteByHash(tokenHash);
    const { accessToken, refreshToken: newRefreshToken } = this.buildTokens(user);
    await this.storeRefreshToken(user, newRefreshToken, userAgent);

    return { accessToken, refreshToken: newRefreshToken };
  }

  async logout(rawRefreshToken: string): Promise<void> {
    const tokenHash = hashToken(rawRefreshToken);
    await refreshTokenRepository.deleteByHash(tokenHash);
  }

  async logoutAll(userId: string): Promise<void> {
    await refreshTokenRepository.deleteAllByUserId(userId);
  }
}

export const authService = new AuthService();
