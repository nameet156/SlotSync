import { Router } from 'express';
import healthRouter from './health.routes.js';
import authRouter from './auth.routes.js';
import tenantRouter from './tenant.routes.js';
import userRouter from './user.routes.js';
import serviceRouter from './service.routes.js';
import staffRouter from './staff.routes.js';

const router = Router();

router.use('/health', healthRouter);
router.use('/auth', authRouter);
router.use('/tenants', tenantRouter);
router.use('/users', userRouter);
router.use('/services', serviceRouter);
router.use('/staff', staffRouter);

export default router;
