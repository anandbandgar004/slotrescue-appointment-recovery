import { Router } from 'express';
import { z } from 'zod';
import validate from '../middleware/validateMiddleware.js';
import { protect } from '../middleware/authMiddleware.js';
import {
  getMyNotifications,
  patchNotificationRead,
  patchAllNotificationsRead,
} from '../controllers/notificationController.js';

const router = Router();

const listNotificationsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});

const notificationIdSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid notification ID'),
  }),
});

router.use(protect);

router.get('/my', validate(listNotificationsSchema), getMyNotifications);
router.patch('/read-all', patchAllNotificationsRead);
router.patch('/:id/read', validate(notificationIdSchema), patchNotificationRead);

export default router;
