import mongoose from 'mongoose';
import env from '../config/env.js';
import {
  Appointment,
  AppointmentSlot,
  Service,
  Notification,
  ActivityLog,
} from '../models/index.js';
import AppError from '../utils/AppError.js';
import { offerNextCandidate } from './recoveryService.js';

export const bookAppointment = async (slotId, patientId) => {
  const session = await mongoose.startSession();
  let createdAppointment;

  try {
    await session.withTransaction(async () => {
      const now = new Date();

      const slot = await AppointmentSlot.findOneAndUpdate(
        { _id: slotId, status: 'AVAILABLE', startTime: { $gt: now } },
        { $set: { status: 'BOOKED', isRecovered: false } },
        { new: true, session }
      );

      if (!slot) {
        const existingSlot = await AppointmentSlot.findById(slotId).session(session);
        if (!existingSlot) {
          throw new AppError('Appointment slot not found.', 404);
        }
        if (existingSlot.startTime <= now || existingSlot.status === 'EXPIRED') {
          throw new AppError('Cannot book a past or expired appointment slot.', 400);
        }
        throw new AppError('This appointment slot is no longer available.', 409);
      }

      const service = await Service.findById(slot.serviceId).session(session);
      if (!service || !service.isActive) {
        throw new AppError('This clinic service is currently inactive.', 400);
      }

      // Check for overlapping confirmed appointments for the same patient
      const confirmedAppointments = await Appointment.find({
        patientId,
        status: 'CONFIRMED',
      })
        .populate('slotId', 'startTime endTime')
        .session(session);

      const hasOverlap = confirmedAppointments.some(
        (appt) =>
          appt.slotId &&
          appt.slotId.startTime < slot.endTime &&
          appt.slotId.endTime > slot.startTime
      );

      if (hasOverlap) {
        throw new AppError(
          'You already have a confirmed appointment overlapping this time slot.',
          409
        );
      }

      const [appointment] = await Appointment.create(
        [
          {
            slotId: slot._id,
            serviceId: slot.serviceId,
            patientId,
            status: 'CONFIRMED',
            wasRecovered: false,
          },
        ],
        { session }
      );

      await Notification.create(
        [
          {
            userId: patientId,
            type: 'BOOKING_CONFIRMED',
            title: 'Appointment Confirmed',
            message: `Your appointment for ${service.name} on ${slot.date} at ${slot.startTimeHHmm} is confirmed.`,
            relatedEntityId: appointment._id,
          },
        ],
        { session }
      );

      await ActivityLog.create(
        [
          {
            actorId: patientId,
            action: 'APPOINTMENT_BOOKED',
            entityType: 'Appointment',
            entityId: appointment._id,
            details: { slotId: slot._id, serviceId: slot.serviceId },
          },
        ],
        { session }
      );

      createdAppointment = appointment;
    });
  } finally {
    await session.endSession();
  }

  return Appointment.findById(createdAppointment._id)
    .populate('slotId', 'date startTime endTime startTimeHHmm endTimeHHmm status')
    .populate('serviceId', 'name category durationMinutes');
};

export const listMyAppointments = async (patientId, { status, page = 1, limit = 20 }) => {
  const filter = { patientId };
  if (status) filter.status = status;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Appointment.find(filter)
      .populate('slotId', 'date startTime endTime startTimeHHmm endTimeHHmm status isRecovered')
      .populate('serviceId', 'name category durationMinutes')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Appointment.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
};

export const listAllAppointments = async ({
  status,
  serviceId,
  wasRecovered,
  date,
  page = 1,
  limit = 20,
}) => {
  const filter = {};
  if (status) filter.status = status;
  if (serviceId) filter.serviceId = serviceId;
  if (wasRecovered !== undefined) filter.wasRecovered = wasRecovered;

  if (date) {
    const matchingSlots = await AppointmentSlot.find({ date }).select('_id').lean();
    filter.slotId = { $in: matchingSlots.map((s) => s._id) };
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Appointment.find(filter)
      .populate('patientId', 'name email phone')
      .populate('slotId', 'date startTime endTime startTimeHHmm endTimeHHmm status isRecovered')
      .populate('serviceId', 'name category durationMinutes')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Appointment.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
};

export const cancelAppointment = async (appointmentId, actor, reason = '') => {
  const session = await mongoose.startSession();
  let updatedAppointment;

  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const appointment = await Appointment.findById(appointmentId).session(session);

      if (!appointment) {
        throw new AppError('Appointment not found.', 404);
      }

      if (
        actor.role === 'PATIENT' &&
        appointment.patientId.toString() !== actor._id.toString()
      ) {
        throw new AppError('You do not have permission to cancel this appointment.', 403);
      }

      if (appointment.status !== 'CONFIRMED') {
        throw new AppError(
          `Cannot cancel an appointment with status ${appointment.status}.`,
          409
        );
      }

      const slot = await AppointmentSlot.findById(appointment.slotId).session(session);
      if (!slot) {
        throw new AppError('Associated appointment slot not found.', 404);
      }

      if (slot.startTime <= now) {
        throw new AppError('Past or already-started appointments cannot be cancelled.', 400);
      }

      const leadMs = env.MIN_RECOVERY_LEAD_MINUTES * 60 * 1000;
      const canAttemptRecovery = slot.startTime.getTime() - now.getTime() > leadMs;

      appointment.status = 'CANCELLED';
      appointment.cancelledAt = now;
      appointment.cancellationReason = reason;
      appointment.recoveryAttempted = canAttemptRecovery;
      await appointment.save({ session });

      slot.status = canAttemptRecovery ? 'RECOVERING' : 'AVAILABLE';
      slot.isRecovered = false;
      await slot.save({ session });

      await Notification.create(
        [
          {
            userId: appointment.patientId,
            type: 'APPOINTMENT_CANCELLED',
            title: 'Appointment Cancelled',
            message: `Your appointment on ${slot.date} at ${slot.startTimeHHmm} has been cancelled.`,
            relatedEntityId: appointment._id,
          },
        ],
        { session }
      );

      await ActivityLog.create(
        [
          {
            actorId: actor._id,
            action: 'APPOINTMENT_CANCELLED',
            entityType: 'Appointment',
            entityId: appointment._id,
            details: { slotId: slot._id, reason, recoveryAttempted: canAttemptRecovery },
          },
        ],
        { session }
      );

      if (canAttemptRecovery) {
        await offerNextCandidate(slot._id, appointment._id, session, actor._id);
      }

      updatedAppointment = appointment;
    });
  } finally {
    await session.endSession();
  }

  return Appointment.findById(updatedAppointment._id)
    .populate('slotId', 'date startTime endTime startTimeHHmm endTimeHHmm status')
    .populate('serviceId', 'name category durationMinutes');
};
