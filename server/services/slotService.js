import { Service, AppointmentSlot, ActivityLog } from '../models/index.js';
import AppError from '../utils/AppError.js';
import { clinicLocalToUtc, hhmmToMinutes, minutesToHhmm } from '../utils/timeUtils.js';

export const listSlots = async ({ serviceId, date, status, page = 1, limit = 20, userRole }) => {
  const filter = {};
  if (serviceId) filter.serviceId = serviceId;
  if (date) filter.date = date;

  if (userRole === 'ADMIN') {
    if (status) filter.status = status;
  } else {
    // Patients only browse future AVAILABLE slots
    filter.status = 'AVAILABLE';
    filter.startTime = { $gt: new Date() };
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    AppointmentSlot.find(filter)
      .populate('serviceId', 'name category durationMinutes isActive')
      .sort({ startTime: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    AppointmentSlot.countDocuments(filter),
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

export const generateSlots = async (
  { serviceId, date, startTime, endTime, intervalMinutes },
  adminId
) => {
  const service = await Service.findById(serviceId);
  if (!service) {
    throw new AppError('Service not found.', 404);
  }
  if (!service.isActive) {
    throw new AppError('Cannot generate slots for an inactive service.', 400);
  }

  const stepMinutes = intervalMinutes || service.durationMinutes;
  const startMin = hhmmToMinutes(startTime);
  const endMin = hhmmToMinutes(endTime);

  if (startMin + service.durationMinutes > endMin) {
    throw new AppError(
      `Time window is shorter than service duration (${service.durationMinutes} minutes).`,
      400
    );
  }

  const candidateDocs = [];
  for (let cursor = startMin; cursor + service.durationMinutes <= endMin; cursor += stepMinutes) {
    const slotStartHHmm = minutesToHhmm(cursor);
    const slotEndHHmm = minutesToHhmm(cursor + service.durationMinutes);
    const slotStartUtc = clinicLocalToUtc(date, slotStartHHmm);
    const slotEndUtc = new Date(slotStartUtc.getTime() + service.durationMinutes * 60 * 1000);

    candidateDocs.push({
      serviceId: service._id,
      date,
      startTime: slotStartUtc,
      endTime: slotEndUtc,
      startTimeHHmm: slotStartHHmm,
      endTimeHHmm: slotEndHHmm,
      status: 'AVAILABLE',
      isRecovered: false,
      createdBy: adminId,
    });
  }

  // Skip any slots that already exist for (serviceId, startTime)
  const existingSlots = await AppointmentSlot.find({
    serviceId: service._id,
    startTime: { $in: candidateDocs.map((d) => d.startTime) },
  })
    .select('startTime')
    .lean();

  const existingTimes = new Set(existingSlots.map((s) => s.startTime.getTime()));
  const docsToInsert = candidateDocs.filter((d) => !existingTimes.has(d.startTime.getTime()));

  const created = docsToInsert.length > 0 ? await AppointmentSlot.insertMany(docsToInsert) : [];

  await ActivityLog.create({
    actorId: adminId,
    action: 'SLOTS_GENERATED',
    entityType: 'AppointmentSlot',
    entityId: service._id,
    details: {
      serviceId: service._id,
      date,
      createdCount: created.length,
      skippedCount: candidateDocs.length - created.length,
    },
  });

  return {
    created,
    createdCount: created.length,
    skippedCount: candidateDocs.length - created.length,
  };
};

export const updateSlotStatus = async (slotId, status, adminId) => {
  const slot = await AppointmentSlot.findById(slotId);
  if (!slot) {
    throw new AppError('Appointment slot not found.', 404);
  }

  if (slot.status === 'BOOKED' || slot.status === 'RECOVERING') {
    throw new AppError(
      `Cannot manually modify a slot in ${slot.status} state.`,
      409
    );
  }

  slot.status = status;
  await slot.save();

  await ActivityLog.create({
    actorId: adminId,
    action: 'SLOT_UPDATED',
    entityType: 'AppointmentSlot',
    entityId: slot._id,
    details: { status },
  });

  return slot;
};

export const deleteSlot = async (slotId, adminId) => {
  const slot = await AppointmentSlot.findById(slotId);
  if (!slot) {
    throw new AppError('Appointment slot not found.', 404);
  }

  if (slot.status === 'BOOKED' || slot.status === 'RECOVERING') {
    throw new AppError(
      `Cannot delete a slot in ${slot.status} state.`,
      409
    );
  }

  await slot.deleteOne();

  await ActivityLog.create({
    actorId: adminId,
    action: 'SLOT_DELETED',
    entityType: 'AppointmentSlot',
    entityId: slot._id,
    details: { date: slot.date, startTimeHHmm: slot.startTimeHHmm },
  });
};
