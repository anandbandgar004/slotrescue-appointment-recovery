import mongoose from 'mongoose';
import env from '../config/env.js';
import {
  Appointment,
  AppointmentSlot,
  WaitlistEntry,
  RecoveryOffer,
  Service,
  Notification,
  ActivityLog,
} from '../models/index.js';
import AppError from '../utils/AppError.js';
import { utcToClinicLocal } from '../utils/timeUtils.js';
import { isSlotMatchingWaitlist } from '../utils/matchingUtils.js';

const hasOverlappingConfirmedAppointment = async (patientId, slot, session) => {
  const confirmed = await Appointment.find({
    patientId,
    status: 'CONFIRMED',
  })
    .populate('slotId', 'startTime endTime')
    .session(session);

  return confirmed.some(
    (appt) =>
      appt.slotId &&
      appt.slotId.startTime < slot.endTime &&
      appt.slotId.endTime > slot.startTime
  );
};

/**
 * Core candidate selection & offer creation. Must be called inside an active Mongoose session/transaction.
 */
export const offerNextCandidate = async (
  slotId,
  cancelledAppointmentId,
  session,
  actorId = null
) => {
  const now = new Date();
  const leadMs = env.MIN_RECOVERY_LEAD_MINUTES * 60 * 1000;

  const slot = await AppointmentSlot.findById(slotId).session(session);
  if (!slot || slot.status !== 'RECOVERING') {
    return null;
  }

  if (slot.startTime.getTime() <= now.getTime()) {
    slot.status = 'EXPIRED';
    await slot.save({ session });
    await ActivityLog.create(
      [
        {
          actorId,
          action: 'SLOT_EXPIRED_ON_CASCADE',
          entityType: 'AppointmentSlot',
          entityId: slot._id,
          details: { date: slot.date, startTimeHHmm: slot.startTimeHHmm },
        },
      ],
      { session }
    );
    return null;
  }

  if (slot.startTime.getTime() - now.getTime() <= leadMs) {
    slot.status = 'AVAILABLE';
    await slot.save({ session });
    await ActivityLog.create(
      [
        {
          actorId,
          action: 'RECOVERY_STOPPED_LEAD_TIME',
          entityType: 'AppointmentSlot',
          entityId: slot._id,
          details: { minLeadMinutes: env.MIN_RECOVERY_LEAD_MINUTES },
        },
      ],
      { session }
    );
    return null;
  }

  const existingPending = await RecoveryOffer.findOne({
    slotId: slot._id,
    status: 'PENDING',
  }).session(session);
  if (existingPending) {
    return existingPending;
  }

  const priorOffers = await RecoveryOffer.find({
    slotId: slot._id,
    status: { $in: ['DECLINED', 'EXPIRED'] },
  })
    .select('patientId')
    .session(session);
  const excludedPatientIds = new Set(priorOffers.map((o) => o.patientId.toString()));

  const candidates = await WaitlistEntry.find({
    serviceId: slot.serviceId,
    status: 'ACTIVE',
    preferredDates: slot.date,
  })
    .sort({ priorityScore: -1, createdAt: 1, _id: 1 })
    .session(session);

  let selectedEntry = null;
  for (const entry of candidates) {
    if (!isSlotMatchingWaitlist(slot, entry)) continue;
    if (excludedPatientIds.has(entry.patientId.toString())) continue;

    const conflict = await hasOverlappingConfirmedAppointment(
      entry.patientId,
      slot,
      session
    );
    if (conflict) continue;

    selectedEntry = entry;
    break;
  }

  if (!selectedEntry) {
    slot.status = 'AVAILABLE';
    await slot.save({ session });
    await ActivityLog.create(
      [
        {
          actorId,
          action: 'RECOVERY_NO_CANDIDATE',
          entityType: 'AppointmentSlot',
          entityId: slot._id,
          details: { date: slot.date, startTimeHHmm: slot.startTimeHHmm },
        },
      ],
      { session }
    );
    return null;
  }

  const lockedEntry = await WaitlistEntry.findOneAndUpdate(
    { _id: selectedEntry._id, status: 'ACTIVE' },
    { $set: { status: 'OFFERED' } },
    { new: true, session }
  );

  if (!lockedEntry) {
    throw new AppError('Candidate waitlist entry state changed concurrently.', 409);
  }

  const ttlMs = env.RECOVERY_OFFER_TTL_MINUTES * 60 * 1000;
  const expiresAt = new Date(
    Math.min(now.getTime() + ttlMs, slot.startTime.getTime())
  );

  const service = await Service.findById(slot.serviceId).select('name').session(session);
  const serviceName = service?.name || 'Clinic Appointment';

  const [offer] = await RecoveryOffer.create(
    [
      {
        slotId: slot._id,
        serviceId: slot.serviceId,
        patientId: lockedEntry.patientId,
        waitlistEntryId: lockedEntry._id,
        cancelledAppointmentId,
        status: 'PENDING',
        expiresAt,
      },
    ],
    { session }
  );

  await Notification.create(
    [
      {
        userId: lockedEntry.patientId,
        type: 'RECOVERY_OFFER',
        title: 'Appointment Slot Available!',
        message: `An earlier ${serviceName} slot on ${slot.date} at ${slot.startTimeHHmm} is available. Respond before it expires.`,
        relatedEntityId: offer._id,
      },
    ],
    { session }
  );

  await ActivityLog.create(
    [
      {
        actorId,
        action: 'OFFER_CREATED',
        entityType: 'RecoveryOffer',
        entityId: offer._id,
        details: {
          slotId: slot._id,
          patientId: lockedEntry.patientId,
          waitlistEntryId: lockedEntry._id,
          expiresAt,
        },
      },
    ],
    { session }
  );

  return offer;
};

export const acceptOffer = async (offerId, patientId) => {
  const session = await mongoose.startSession();
  let createdAppointment;

  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const existingOffer = await RecoveryOffer.findById(offerId).session(session);

      if (!existingOffer) {
        throw new AppError('Recovery offer not found.', 404);
      }

      if (existingOffer.patientId.toString() !== patientId.toString()) {
        throw new AppError('You do not have permission to respond to this offer.', 403);
      }

      if (existingOffer.status === 'EXPIRED' || (existingOffer.status === 'PENDING' && existingOffer.expiresAt <= now)) {
        throw new AppError('This recovery offer has expired.', 410);
      }

      if (existingOffer.status !== 'PENDING') {
        throw new AppError(
          `This recovery offer has already been ${existingOffer.status.toLowerCase()}.`,
          409
        );
      }

      const offer = await RecoveryOffer.findOneAndUpdate(
        {
          _id: offerId,
          patientId,
          status: 'PENDING',
          expiresAt: { $gt: now },
        },
        { $set: { status: 'ACCEPTED', respondedAt: now } },
        { new: true, session }
      );

      if (!offer) {
        throw new AppError('Recovery offer is no longer available.', 409);
      }

      const slot = await AppointmentSlot.findOneAndUpdate(
        {
          _id: offer.slotId,
          status: 'RECOVERING',
          startTime: { $gt: now },
        },
        { $set: { status: 'BOOKED', isRecovered: true } },
        { new: true, session }
      );

      if (!slot) {
        throw new AppError('This appointment slot is no longer available for recovery.', 409);
      }

      const conflict = await hasOverlappingConfirmedAppointment(patientId, slot, session);
      if (conflict) {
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
            wasRecovered: true,
            recoveryOfferId: offer._id,
          },
        ],
        { session }
      );

      await WaitlistEntry.findByIdAndUpdate(
        offer.waitlistEntryId,
        { $set: { status: 'FULFILLED', resolvedAt: now } },
        { session }
      );

      const service = await Service.findById(slot.serviceId).select('name').session(session);
      const serviceName = service?.name || 'Clinic Appointment';

      await Notification.create(
        [
          {
            userId: patientId,
            type: 'OFFER_ACCEPTED',
            title: 'Recovered Appointment Confirmed',
            message: `Your recovered appointment for ${serviceName} on ${slot.date} at ${slot.startTimeHHmm} is confirmed.`,
            relatedEntityId: appointment._id,
          },
        ],
        { session }
      );

      await ActivityLog.create(
        [
          {
            actorId: patientId,
            action: 'OFFER_ACCEPTED',
            entityType: 'RecoveryOffer',
            entityId: offer._id,
            details: { slotId: slot._id, appointmentId: appointment._id },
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
    .populate('slotId', 'date startTime endTime startTimeHHmm endTimeHHmm status isRecovered')
    .populate('serviceId', 'name category durationMinutes');
};

export const declineOffer = async (offerId, patientId) => {
  const session = await mongoose.startSession();
  let declinedOffer;

  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const existingOffer = await RecoveryOffer.findById(offerId).session(session);

      if (!existingOffer) {
        throw new AppError('Recovery offer not found.', 404);
      }

      if (existingOffer.patientId.toString() !== patientId.toString()) {
        throw new AppError('You do not have permission to respond to this offer.', 403);
      }

      if (existingOffer.status === 'EXPIRED' || (existingOffer.status === 'PENDING' && existingOffer.expiresAt <= now)) {
        throw new AppError('This recovery offer has already expired.', 410);
      }

      if (existingOffer.status !== 'PENDING') {
        throw new AppError(
          `Cannot decline an offer with status ${existingOffer.status}.`,
          409
        );
      }

      const offer = await RecoveryOffer.findOneAndUpdate(
        { _id: offerId, patientId, status: 'PENDING' },
        { $set: { status: 'DECLINED', respondedAt: now } },
        { new: true, session }
      );

      if (!offer) {
        throw new AppError('Recovery offer state changed concurrently.', 409);
      }

      await WaitlistEntry.findOneAndUpdate(
        { _id: offer.waitlistEntryId, status: 'OFFERED' },
        { $set: { status: 'ACTIVE' } },
        { session }
      );

      await ActivityLog.create(
        [
          {
            actorId: patientId,
            action: 'OFFER_DECLINED',
            entityType: 'RecoveryOffer',
            entityId: offer._id,
            details: { slotId: offer.slotId },
          },
        ],
        { session }
      );

      await offerNextCandidate(
        offer.slotId,
        offer.cancelledAppointmentId,
        session,
        patientId
      );

      declinedOffer = offer;
    });
  } finally {
    await session.endSession();
  }

  return declinedOffer;
};

export const listMyOffers = async (patientId, { status, page = 1, limit = 20 }) => {
  const filter = { patientId };
  if (status) filter.status = status;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    RecoveryOffer.find(filter)
      .populate('slotId', 'date startTime endTime startTimeHHmm endTimeHHmm status')
      .populate('serviceId', 'name category durationMinutes')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    RecoveryOffer.countDocuments(filter),
  ]);

  return {
    items,
    serverNow: new Date().toISOString(),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
};

export const listAllOffers = async ({ status, serviceId, page = 1, limit = 20 }) => {
  const filter = {};
  if (status) filter.status = status;
  if (serviceId) filter.serviceId = serviceId;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    RecoveryOffer.find(filter)
      .populate('patientId', 'name email phone')
      .populate('slotId', 'date startTime endTime startTimeHHmm endTimeHHmm status')
      .populate('serviceId', 'name category durationMinutes')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    RecoveryOffer.countDocuments(filter),
  ]);

  return {
    items,
    serverNow: new Date().toISOString(),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
};

/**
 * Scheduled lifecycle sweep:
 * 1. Expire PENDING offers past expiresAt and cascade to next candidate.
 * 2. Mark past AVAILABLE/RECOVERING slots as EXPIRED (cancelling any stranded PENDING offers).
 * 3. Mark past CONFIRMED appointments as COMPLETED.
 * 4. Mark ACTIVE waitlist entries whose preferredDates are all before today (clinic timezone) as EXPIRED.
 */
export const runLifecycleSweep = async () => {
  const now = new Date();
  const todayClinic = utcToClinicLocal(now).date;

  // 1. Expire PENDING offers & cascade
  const expiredOffers = await RecoveryOffer.find({
    status: 'PENDING',
    expiresAt: { $lte: now },
  })
    .select('_id')
    .lean();

  for (const { _id } of expiredOffers) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const offer = await RecoveryOffer.findOneAndUpdate(
          { _id, status: 'PENDING', expiresAt: { $lte: now } },
          { $set: { status: 'EXPIRED' } },
          { new: true, session }
        );

        if (!offer) return;

        await WaitlistEntry.findOneAndUpdate(
          { _id: offer.waitlistEntryId, status: 'OFFERED' },
          { $set: { status: 'ACTIVE' } },
          { session }
        );

        await Notification.create(
          [
            {
              userId: offer.patientId,
              type: 'OFFER_EXPIRED',
              title: 'Recovery Offer Expired',
              message: 'Your appointment recovery offer has expired.',
              relatedEntityId: offer._id,
            },
          ],
          { session }
        );

        await ActivityLog.create(
          [
            {
              actorId: null,
              action: 'OFFER_EXPIRED',
              entityType: 'RecoveryOffer',
              entityId: offer._id,
              details: { slotId: offer.slotId },
            },
          ],
          { session }
        );

        await offerNextCandidate(
          offer.slotId,
          offer.cancelledAppointmentId,
          session,
          null
        );
      });
    } finally {
      await session.endSession();
    }
  }

  // 2. Expire past unbooked / recovering slots
  const pastSlots = await AppointmentSlot.find({
    status: { $in: ['AVAILABLE', 'RECOVERING'] },
    startTime: { $lte: now },
  })
    .select('_id')
    .lean();

  if (pastSlots.length > 0) {
    const pastSlotIds = pastSlots.map((s) => s._id);
    await AppointmentSlot.updateMany(
      { _id: { $in: pastSlotIds }, status: { $in: ['AVAILABLE', 'RECOVERING'] } },
      { $set: { status: 'EXPIRED' } }
    );
    await RecoveryOffer.updateMany(
      { slotId: { $in: pastSlotIds }, status: 'PENDING' },
      { $set: { status: 'EXPIRED' } }
    );
  }

  // 3. Complete past CONFIRMED appointments
  const endedSlots = await AppointmentSlot.find({ endTime: { $lte: now } })
    .select('_id')
    .lean();
  if (endedSlots.length > 0) {
    await Appointment.updateMany(
      {
        slotId: { $in: endedSlots.map((s) => s._id) },
        status: 'CONFIRMED',
      },
      { $set: { status: 'COMPLETED' } }
    );
  }

  // 4. Expire ACTIVE waitlist entries whose preferredDates are all in the past
  await WaitlistEntry.updateMany(
    {
      status: 'ACTIVE',
      preferredDates: { $not: { $elemMatch: { $gte: todayClinic } } },
    },
    { $set: { status: 'EXPIRED', resolvedAt: now } }
  );
};
