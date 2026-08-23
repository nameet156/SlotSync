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

router.get('/', authorize(...allRoles), staffController.listStaffMembers);

router.get(
  '/:id',
  validate(staffIdParamSchema),
  authorize(...allRoles),
  staffController.getStaffMember,
);

router.post(
  '/',
  authorize(...adminRoles),
  validate(createStaffMemberSchema),
  staffController.createStaffMember,
);

router.patch(
  '/:id',
  authorize(...adminRoles),
  validate(updateStaffMemberSchema),
  staffController.updateStaffMember,
);

router.delete(
  '/:id',
  validate(staffIdParamSchema),
  authorize(...ownerRoles),
  staffController.deactivateStaffMember,
);

// Availability sub-resource
router.get(
  '/:id/availability',
  validate(staffIdParamSchema),
  authorize(...allRoles),
  staffController.getStaffAvailability,
);

router.put(
  '/:id/availability',
  authorize(...adminRoles),
  validate(setAvailabilitySchema),
  staffController.setStaffAvailability,
);

export default router;
