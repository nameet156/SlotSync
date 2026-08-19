import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { createTenantSchema, updateTenantSchema } from '../schemas/tenant.schema.js';
import { UserRole } from '../types/roles.js';
import * as tenantController from '../controllers/tenant.controller.js';

const router = Router();

// All tenant management is SuperAdmin only (except getTenant for TenantOwner)
router.post(
  '/',
  authenticate,
  authorize(UserRole.SUPER_ADMIN),
  validate(createTenantSchema),
  tenantController.createTenant,
);

router.get(
  '/',
  authenticate,
  authorize(UserRole.SUPER_ADMIN),
  tenantController.listTenants,
);

router.get(
  '/:slug',
  authenticate,
  authorize(UserRole.SUPER_ADMIN, UserRole.TENANT_OWNER),
  tenantController.getTenant,
);

router.patch(
  '/:slug',
  authenticate,
  authorize(UserRole.SUPER_ADMIN, UserRole.TENANT_OWNER),
  validate(updateTenantSchema),
  tenantController.updateTenant,
);

export default router;
