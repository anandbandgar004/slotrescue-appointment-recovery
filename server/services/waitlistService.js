import mongoose from 'mongoose';
import {
  User,
  WaitlistEntry,
  Service,
  RecoveryOffer,
  ActivityLog,
} from '../models/index.js';
import AppError from '../utils/AppError.js';
import { utcToClinicLocal } from '../utils/timeUtils.js';
import { isSlotMatchingWaitlist } from '../utils/matchingUtils.js';
import { offerNextCandidate } from './recoveryService.js';

export { isSlotMatchingWaitlist };

export const joinWaitlist = async (
  { serviceId, preferredDates, preferredTimeStart, preferredTimeEnd, notes = '' },
  patientId
) => {
  const todayClinic = utcToClinicLocal(new Date()).date;
  const uniqueDates = [...new Set(preferredDates)].sort();
  const validFutureOrTodayDates = uniqueDates.filter((d) => d >= todayClinic);

  if (validFutureOrTodayDates.length === 0) {
    throw new AppError(
      'At least one preferred date must be today or in the future.',
      400
    );
  }

  const session = await mongoose.startSession();
  let createdEntry;

  try {
    await session.withTransaction(async () => {
      // Acquire a per-patient document write lock so concurrent joins serialize cleanly
      await User.findByIdAndUpdate(
        patientId,
        { $set: { updatedAt: new Date() } },
        { session }
      );

      const service = await Service.findById(serviceId).session(session);
      if (!service) {
        throw new AppError('Service not found.', 404);
      }
      if (!service.isActive) {
        throw new AppError('Cannot join waiting list for an inactive service.', 400);
      }

      // Duplicate guard: same patient, same service, ACTIVE/OFFERED, overlapping date & time window
      const existingEntries = await WaitlistEntry.find({
        patientId,
        serviceId,
        status: { $in: ['ACTIVE', 'OFFERED'] },
        preferredDates: { $in: validFutureOrTodayDates },
      }).session(session);

      const hasOverlap = existingEntries.some(
        (entry) =>
          entry.preferredTimeStart < preferredTimeEnd &&
          entry.preferredTimeEnd > preferredTimeStart
      );

      if (hasOverlap) {
        throw new AppError(
          'You already have an active waiting-list entry for this service with overlapping dates and times.',
          409
        );
      }

      const [entry] = await WaitlistEntry.create(
        [
          {
            patientId,
            serviceId,
            preferredDates: validFutureOrTodayDates,
            preferredTimeStart,
            preferredTimeEnd,
            priorityScore: 0,
            status: 'ACTIVE',
            notes,
          },
        ],
        { session }
      );

      await ActivityLog.create(
        [
          {
            actorId: patientId,
            action: 'WAITLIST_JOINED',
            entityType: 'WaitlistEntry',
            entityId: entry._id,
            details: {
              serviceId,
              preferredDates: validFutureOrTodayDates,
              preferredTimeStart,
              preferredTimeEnd,
            },
          },
        ],
        { session }
      );

      createdEntry = entry;
    });
  } finally {
    await session.endSession();
  }

  return WaitlistEntry.findById(createdEntry._id).populate(
    'serviceId',
    'name category durationMinutes'
  );
};

export const listMyWaitlist = async (patientId, { status, page = 1, limit = 20 }) => {
  const filter = { patientId };
  if (status) filter.status = status;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    WaitlistEntry.find(filter)
      .populate('serviceId', 'name category durationMinutes isActive')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    WaitlistEntry.countDocuments(filter),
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

export const listAllWaitlist = async ({
  status,
  serviceId,
  date,
  page = 1,
  limit = 20,
}) => {
  const filter = {};
  if (status) filter.status = status;
  if (serviceId) filter.serviceId = serviceId;
  if (date) filter.preferredDates = date;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    WaitlistEntry.find(filter)
      .populate('patientId', 'name email phone')
      .populate('serviceId', 'name category durationMinutes')
      .sort({ priorityScore: -1, createdAt: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    WaitlistEntry.countDocuments(filter),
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

export const cancelWaitlistEntry = async (entryId, patientId) => {
  const session = await mongoose.startSession();
  let cancelledEntry;

  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const entry = await WaitlistEntry.findById(entryId).session(session);

      if (!entry) {
        throw new AppError('Waiting-list entry not found.', 404);
      }

      if (entry.patientId.toString() !== patientId.toString()) {
        throw new AppError('You do not have permission to cancel this waiting-list entry.', 403);
      }

      if (entry.status !== 'ACTIVE' && entry.status !== 'OFFERED') {
        throw new AppError(
          `Cannot cancel a waiting-list entry with status ${entry.status}.`,
          409
        );
      }

      const wasOffered = entry.status === 'OFFERED';

      entry.status = 'CANCELLED';
      entry.resolvedAt = now;
      await entry.save({ session });

      if (wasOffered) {
        const pendingOffers = await RecoveryOffer.find({
          waitlistEntryId: entry._id,
          status: 'PENDING',
        }).session(session);

        if (pendingOffers.length > 0) {
          await RecoveryOffer.updateMany(
            { _id: { $in: pendingOffers.map((o) => o._id) }, status: 'PENDING' },
            { $set: { status: 'CANCELLED', respondedAt: now } },
            { session }
          );

          for (const offer of pendingOffers) {
            await offerNextCandidate(
              offer.slotId,
              offer.cancelledAppointmentId,
              session,
              patientId
            );
          }
        }
      }

      await ActivityLog.create(
        [
          {
            actorId: patientId,
            action: 'WAITLIST_CANCELLED',
            entityType: 'WaitlistEntry',
            entityId: entry._id,
            details: { wasOffered },
          },
        ],
        { session }
      );

      cancelledEntry = entry;
    });
  } finally {
    await session.endSession();
  }

  return cancelledEntry;
};
