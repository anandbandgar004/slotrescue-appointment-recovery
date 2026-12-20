import { Router } from 'express';
import validate from '../middleware/validateMiddleware.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import {
  offerIdParamSchema,
  listMyOffersSchema,
  listAdminOffersSchema,
} from '../validators/offerValidators.js';
import {
  getMyOffers,
  postAcceptOffer,
  postDeclineOffer,
  getAllOffers,
} from '../controllers/offerController.js';

const router = Router();

router.use(protect);

router.get('/my', authorize('PATIENT'), validate(listMyOffersSchema), getMyOffers);
router.post('/:id/accept', authorize('PATIENT'), validate(offerIdParamSchema), postAcceptOffer);
router.post('/:id/decline', authorize('PATIENT'), validate(offerIdParamSchema), postDeclineOffer);
router.get('/', authorize('ADMIN'), validate(listAdminOffersSchema), getAllOffers);

export default router;
