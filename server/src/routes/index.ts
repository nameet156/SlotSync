import { Router } from 'express';
import healthRouter from './health.routes.js';
import authRouter from './auth.routes.js';
import tenantRouter from './tenant.routes.js';
import userRouter from './user.routes.js';
import serviceRouter from './service.routes.js';
import staffRouter from './staff.routes.js';
import bookingRouter from './booking.routes.js';

const router = Router();

router.use('/health', healthRouter);
router.use('/auth', authRouter);
router.use('/tenants', tenantRouter);
router.use('/users', userRouter);
router.use('/services', serviceRouter);
router.use('/staff', staffRouter);
// Note: slots lives at /api/slots (inside bookingRouter at /slots)
router.use('/bookings', bookingRouter);

export default router;
