import { Router } from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { getAnalytics, getActivityLogs } from '../controllers/adminController.js';

const router = Router();

router.use(protect, authorize('ADMIN'));

router.get('/analytics', getAnalytics);
router.get('/activity-logs', getActivityLogs);

export default router;
