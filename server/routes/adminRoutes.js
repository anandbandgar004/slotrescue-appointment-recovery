import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validateMiddleware.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { getAnalytics, getActivityLogs } from '../controllers/adminController.js';

const router = Router();

const listActivityLogsSchema = z.object({
  query: z.object({
    action: z.string().trim().max(80).optional(),
    entityType: z
      .enum([
        'Appointment',
        'RecoveryOffer',
        'AppointmentSlot',
        'Service',
        'WaitlistEntry',
        'User',
      ])
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  }),
});

router.use(protect, authorize('ADMIN'));

router.get('/analytics', getAnalytics);
router.get('/activity-logs', validate(listActivityLogsSchema), getActivityLogs);

export default router;
