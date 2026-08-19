import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { requireTenant } from '../middleware/resolveTenant.js';
import { UserRole } from '../types/roles.js';
import * as userController from '../controllers/user.controller.js';

const router = Router();

// GET /api/users/me — any authenticated user
router.get('/me', authenticate, userController.getMe);

// GET /api/users — list all users in the current tenant
router.get(
  '/',
  authenticate,
  requireTenant,
  authorize(UserRole.TENANT_ADMIN, UserRole.TENANT_OWNER, UserRole.SUPER_ADMIN),
  userController.listUsers,
);

export default router;
