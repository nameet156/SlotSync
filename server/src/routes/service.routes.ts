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

// All service routes require a resolved tenant
router.use(authenticate, requireTenant);

const allRoles = [
  UserRole.TENANT_OWNER,
  UserRole.TENANT_ADMIN,
  UserRole.STAFF,
  UserRole.CUSTOMER,
  UserRole.SUPER_ADMIN,
];
const adminRoles = [UserRole.TENANT_OWNER, UserRole.TENANT_ADMIN, UserRole.SUPER_ADMIN];
const ownerRoles = [UserRole.TENANT_OWNER, UserRole.SUPER_ADMIN];

router.get('/', authorize(...allRoles), serviceController.listServices);

router.get(
  '/:id',
  validate(serviceIdParamSchema),
  authorize(...allRoles),
  serviceController.getService,
);

router.post(
  '/',
  authorize(...adminRoles),
  validate(createServiceSchema),
  serviceController.createService,
);

router.patch(
  '/:id',
  authorize(...adminRoles),
  validate(updateServiceSchema),
  serviceController.updateService,
);

// Soft-delete: TenantOwner only (destructive)
router.delete(
  '/:id',
  validate(serviceIdParamSchema),
  authorize(...ownerRoles),
  serviceController.deactivateService,
);

export default router;
