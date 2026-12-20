import { Router } from 'express';
import validate from '../middleware/validateMiddleware.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import {
  joinWaitlistSchema,
  listMyWaitlistSchema,
  listAdminWaitlistSchema,
  waitlistIdParamSchema,
} from '../validators/waitlistValidators.js';
import {
  postWaitlist,
  getMyWaitlist,
  getAllWaitlist,
  deleteWaitlistEntry,
} from '../controllers/waitlistController.js';

const router = Router();

router.use(protect);

router.post('/', authorize('PATIENT'), validate(joinWaitlistSchema), postWaitlist);
router.get('/my', authorize('PATIENT'), validate(listMyWaitlistSchema), getMyWaitlist);
router.delete(
  '/:id',
  authorize('PATIENT'),
  validate(waitlistIdParamSchema),
  deleteWaitlistEntry
);
router.get('/', authorize('ADMIN'), validate(listAdminWaitlistSchema), getAllWaitlist);

export default router;
