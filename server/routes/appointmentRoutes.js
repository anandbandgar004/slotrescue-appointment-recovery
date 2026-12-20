import { Router } from 'express';
import validate from '../middleware/validateMiddleware.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import {
  bookAppointmentSchema,
  cancelAppointmentSchema,
  listMyAppointmentsSchema,
  listAdminAppointmentsSchema,
} from '../validators/appointmentValidators.js';
import {
  postAppointment,
  getMyAppointments,
  getAllAppointments,
  postCancelAppointment,
} from '../controllers/appointmentController.js';

const router = Router();

router.use(protect);

router.post('/', authorize('PATIENT'), validate(bookAppointmentSchema), postAppointment);
router.get('/my', authorize('PATIENT'), validate(listMyAppointmentsSchema), getMyAppointments);
router.get('/', authorize('ADMIN'), validate(listAdminAppointmentsSchema), getAllAppointments);
router.post(
  '/:id/cancel',
  authorize('PATIENT', 'ADMIN'),
  validate(cancelAppointmentSchema),
  postCancelAppointment
);

export default router;
