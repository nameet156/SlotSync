import { Request, Response } from 'express';
import { authService } from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Auth controllers — thin layer that:
 * 1. Extracts validated input from req.body
 * 2. Delegates to authService
 * 3. Formats HTTP response
 *
 * No business logic here.
 */

export const register = asyncHandler(async (req: Request, res: Response) => {
  const userAgent = req.headers['user-agent'];
  const result = await authService.register(req.body, userAgent);

  res.status(201).json({
    status: 'success',
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const userAgent = req.headers['user-agent'];
  const result = await authService.login(req.body, userAgent);

  res.status(200).json({
    status: 'success',
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
});

export const refreshTokens = asyncHandler(async (req: Request, res: Response) => {
  const userAgent = req.headers['user-agent'];
  const { refreshToken } = req.body as { refreshToken: string };
  const result = await authService.refreshTokens(refreshToken, userAgent);

  res.status(200).json({
    status: 'success',
    data: result,
  });
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = req.body as { refreshToken: string };
  await authService.logout(refreshToken);
  res.status(200).json({ status: 'success', message: 'Logged out successfully' });
});

export const logoutAll = asyncHandler(async (req: Request, res: Response) => {
  await authService.logoutAll(req.user!.id);
  res.status(200).json({ status: 'success', message: 'Logged out of all devices' });
});
