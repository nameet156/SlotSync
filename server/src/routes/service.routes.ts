import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { requireTenant } from '../middleware/resolveTenant.js';
import { validate } from '../middleware/validate.js';
import {
  createServiceSchema,
  updateServiceSchema,
  serviceIdParamSchema,
} from '../schemas/service.schema.js';
import { UserRole } from '../types/roles.js';
import * as serviceController from '../controllers/service.controller.js';

const router = Router();

const adminRoles = [UserRole.TENANT_OWNER, UserRole.TENANT_ADMIN, UserRole.SUPER_ADMIN];
const ownerRoles = [UserRole.TENANT_OWNER, UserRole.SUPER_ADMIN];

// Public catalogue routes (scoped to tenant)
router.get('/', requireTenant, serviceController.listServices);

router.get(
  '/:id',
  requireTenant,
  validate(serviceIdParamSchema),
  serviceController.getService,
);

// Authenticated management routes
router.post(
  '/',
  authenticate,
  requireTenant,
  authorize(...adminRoles),
  validate(createServiceSchema),
  serviceController.createService,
);

router.patch(
  '/:id',
  authenticate,
  requireTenant,
  authorize(...adminRoles),
  validate(updateServiceSchema),
  serviceController.updateService,
);

// Soft-delete: TenantOwner only (destructive)
router.delete(
  '/:id',
  authenticate,
  requireTenant,
  authorize(...ownerRoles),
  validate(serviceIdParamSchema),
  serviceController.deactivateService,
);

export default router;
