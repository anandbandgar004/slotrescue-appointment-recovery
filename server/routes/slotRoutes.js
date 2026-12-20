import { Router } from 'express';
import validate from '../middleware/validateMiddleware.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import {
  generateSlotsSchema,
  listSlotsSchema,
  updateSlotSchema,
  slotIdParamSchema,
} from '../validators/slotValidators.js';
import {
  getSlots,
  postGenerateSlots,
  patchSlot,
  removeSlot,
} from '../controllers/slotController.js';

const router = Router();

router.use(protect);

router.get('/', validate(listSlotsSchema), getSlots);
router.post('/generate', authorize('ADMIN'), validate(generateSlotsSchema), postGenerateSlots);
router.patch('/:id', authorize('ADMIN'), validate(updateSlotSchema), patchSlot);
router.delete('/:id', authorize('ADMIN'), validate(slotIdParamSchema), removeSlot);

export default router;
