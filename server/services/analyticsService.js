import {
  AppointmentSlot,
  Appointment,
  WaitlistEntry,
  RecoveryOffer,
  ActivityLog,
} from '../models/index.js';

export const getRecoveryAnalytics = async () => {
  const [
    slotCounts,
    appointmentCounts,
    waitlistCounts,
    offerCounts,
    serviceBreakdown,
  ] = await Promise.all([
    AppointmentSlot.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Appointment.aggregate([
      {
        $group: {
          _id: null,
          confirmed: { $sum: { $cond: [{ $eq: ['$status', 'CONFIRMED'] }, 1, 0] } },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
          cancelled: { $sum: { $cond: [{ $eq: ['$status', 'CANCELLED'] }, 1, 0] } },
          recoverableCancelled: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$status', 'CANCELLED'] },
                    { $eq: ['$recoveryAttempted', true] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          recovered: { $sum: { $cond: [{ $eq: ['$wasRecovered', true] }, 1, 0] } },
        },
      },
    ]),
    WaitlistEntry.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    RecoveryOffer.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Appointment.aggregate([
      {
        $lookup: {
          from: 'services',
          localField: 'serviceId',
          foreignField: '_id',
          as: 'service',
        },
      },
      { $unwind: '$service' },
      {
        $group: {
          _id: '$service._id',
          serviceName: { $first: '$service.name' },
          confirmed: { $sum: { $cond: [{ $eq: ['$status', 'CONFIRMED'] }, 1, 0] } },
          cancelled: { $sum: { $cond: [{ $eq: ['$status', 'CANCELLED'] }, 1, 0] } },
          recoverableCancelled: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$status', 'CANCELLED'] },
                    { $eq: ['$recoveryAttempted', true] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          recovered: { $sum: { $cond: [{ $eq: ['$wasRecovered', true] }, 1, 0] } },
        },
      },
      { $sort: { serviceName: 1 } },
    ]),
  ]);

  const slotMap = Object.fromEntries(slotCounts.map((s) => [s._id, s.count]));
  const totalSlots = slotCounts.reduce((acc, s) => acc + s.count, 0);
  const unrecoveredSlots = await AppointmentSlot.countDocuments({
    status: 'EXPIRED',
    isRecovered: false,
  });

  const apptStats = appointmentCounts[0] || {
    confirmed: 0,
    completed: 0,
    cancelled: 0,
    recoverableCancelled: 0,
    recovered: 0,
  };

  const waitlistMap = Object.fromEntries(waitlistCounts.map((w) => [w._id, w.count]));
  const offerMap = Object.fromEntries(offerCounts.map((o) => [o._id, o.count]));

  const recoveryRate =
    apptStats.recoverableCancelled > 0
      ? Number(((apptStats.recovered / apptStats.recoverableCancelled) * 100).toFixed(1))
      : 0;

  return {
    totalSlots,
    slotsByStatus: {
      AVAILABLE: slotMap.AVAILABLE || 0,
      BOOKED: slotMap.BOOKED || 0,
      RECOVERING: slotMap.RECOVERING || 0,
      EXPIRED: slotMap.EXPIRED || 0,
    },
    confirmedAppointments: apptStats.confirmed,
    completedAppointments: apptStats.completed,
    cancelledAppointments: apptStats.cancelled,
    recoverableCancelledAppointments: apptStats.recoverableCancelled,
    recoveredAppointments: apptStats.recovered,
    recoveryRate,
    recoveryRateFormula:
      'Recovered Appointments / Cancelled Appointments with recoveryAttempted = true × 100',
    activeWaitlistSize: (waitlistMap.ACTIVE || 0) + (waitlistMap.OFFERED || 0),
    waitlistByStatus: {
      ACTIVE: waitlistMap.ACTIVE || 0,
      OFFERED: waitlistMap.OFFERED || 0,
      FULFILLED: waitlistMap.FULFILLED || 0,
      CANCELLED: waitlistMap.CANCELLED || 0,
      EXPIRED: waitlistMap.EXPIRED || 0,
    },
    pendingOffers: offerMap.PENDING || 0,
    acceptedOffers: offerMap.ACCEPTED || 0,
    declinedOffers: offerMap.DECLINED || 0,
    expiredOffers: offerMap.EXPIRED || 0,
    unrecoveredSlots,
    serviceBreakdown: serviceBreakdown.map((row) => ({
      ...row,
      recoveryRate:
        row.recoverableCancelled > 0
          ? Number(((row.recovered / row.recoverableCancelled) * 100).toFixed(1))
          : 0,
    })),
  };
};

export const listActivityLogs = async ({ action, entityType, page = 1, limit = 25 }) => {
  const filter = {};
  if (action) filter.action = action;
  if (entityType) filter.entityType = entityType;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    ActivityLog.find(filter)
      .populate('actorId', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ActivityLog.countDocuments(filter),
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
