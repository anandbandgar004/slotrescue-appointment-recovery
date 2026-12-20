import asyncHandler from '../utils/asyncHandler.js';
import {
  bookAppointment,
  listMyAppointments,
  listAllAppointments,
  cancelAppointment,
} from '../services/appointmentService.js';

export const postAppointment = asyncHandler(async (req, res) => {
  const appointment = await bookAppointment(req.body.slotId, req.user._id);

  res.status(201).json({
    success: true,
    message: 'Appointment booked successfully',
    data: { appointment },
  });
});

export const getMyAppointments = asyncHandler(async (req, res) => {
  const result = await listMyAppointments(req.user._id, req.query);

  res.status(200).json({
    success: true,
    message: 'Your appointments retrieved successfully',
    data: result,
  });
});

export const getAllAppointments = asyncHandler(async (req, res) => {
  const result = await listAllAppointments(req.query);

  res.status(200).json({
    success: true,
    message: 'Appointments retrieved successfully',
    data: result,
  });
});

export const postCancelAppointment = asyncHandler(async (req, res) => {
  const appointment = await cancelAppointment(
    req.params.id,
    req.user,
    req.body.reason
  );

  res.status(200).json({
    success: true,
    message: 'Appointment cancelled successfully',
    data: { appointment },
  });
});
