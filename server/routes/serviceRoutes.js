import { Router } from 'express';
import validate from '../middleware/validateMiddleware.js';
import { protect, optionalProtect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import {
  createServiceSchema,
  updateServiceSchema,
} from '../validators/serviceValidators.js';
import {
  getServices,
  postService,
  patchService,
} from '../controllers/serviceController.js';

const router = Router();

router.get('/', optionalProtect, getServices);
router.post('/', protect, authorize('ADMIN'), validate(createServiceSchema), postService);
router.patch('/:id', protect, authorize('ADMIN'), validate(updateServiceSchema), patchService);

export default router;
