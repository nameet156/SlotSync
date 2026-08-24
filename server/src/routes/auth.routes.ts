import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/authenticate.js';
import { rateLimiter } from '../middleware/rateLimiter.js';
import { registerSchema, loginSchema, refreshSchema } from '../schemas/auth.schema.js';
import * as authController from '../controllers/auth.controller.js';

const router = Router();

// Public routes — rate limited to defend against brute-force and credential stuffing
// Login: 5 attempts/min per IP is tight but acceptable; legitimate users rarely
// need more than 1-2 attempts per minute.
router.post('/register', rateLimiter(10, 60, 'ip'), validate(registerSchema), authController.register);
router.post('/login', rateLimiter(5, 60, 'ip'), validate(loginSchema), authController.login);
router.post('/refresh', rateLimiter(20, 60, 'ip'), validate(refreshSchema), authController.refreshTokens);

// Authenticated routes
router.post('/logout', authenticate, validate(refreshSchema), authController.logout);
router.post('/logout-all', authenticate, authController.logoutAll);

export default router;
