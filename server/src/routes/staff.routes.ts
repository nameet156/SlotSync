import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { requireTenant } from '../middleware/resolveTenant.js';
import { validate } from '../middleware/validate.js';
import {
  createStaffMemberSchema,
  updateStaffMemberSchema,
  staffIdParamSchema,
} from '../schemas/staffMember.schema.js';
import { setAvailabilitySchema } from '../schemas/availability.schema.js';
import { UserRole } from '../types/roles.js';
import * as staffController from '../controllers/staffMember.controller.js';

const router = Router();

const adminRoles = [UserRole.TENANT_OWNER, UserRole.TENANT_ADMIN, UserRole.SUPER_ADMIN];
const ownerRoles = [UserRole.TENANT_OWNER, UserRole.SUPER_ADMIN];

// Public staff discovery routes (scoped to tenant)
router.get('/', requireTenant, staffController.listStaffMembers);

router.get(
  '/:id',
  requireTenant,
  validate(staffIdParamSchema),
  staffController.getStaffMember,
);

router.get(
  '/:id/availability',
  requireTenant,
  validate(staffIdParamSchema),
  staffController.getStaffAvailability,
);

// Authenticated management routes
router.post(
  '/',
  authenticate,
  requireTenant,
  authorize(...adminRoles),
  validate(createStaffMemberSchema),
  staffController.createStaffMember,
);

router.patch(
  '/:id',
  authenticate,
  requireTenant,
  authorize(...adminRoles),
  validate(updateStaffMemberSchema),
  staffController.updateStaffMember,
);

router.delete(
  '/:id',
  authenticate,
  requireTenant,
  authorize(...ownerRoles),
  validate(staffIdParamSchema),
  staffController.deactivateStaffMember,
);

router.put(
  '/:id/availability',
  authenticate,
  requireTenant,
  authorize(...adminRoles),
  validate(setAvailabilitySchema),
  staffController.setStaffAvailability,
);

export default router;
