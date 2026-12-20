import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import env from '../config/env.js';
import {
  User,
  Service,
  AppointmentSlot,
  Appointment,
  WaitlistEntry,
  RecoveryOffer,
  Notification,
  ActivityLog,
} from '../models/index.js';
import { clinicLocalToUtc } from '../utils/timeUtils.js';

const getFutureDateStr = (daysAhead) => {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
};

const seed = async () => {
  if (!env.MONGO_URI) {
    throw new Error('MONGO_URI is required to run the demo seed script.');
  }

  await mongoose.connect(env.MONGO_URI);
  console.log('[Seed] Connected to MongoDB.');

  // Clear existing demo data cleanly
  await Promise.all([
    User.deleteMany({}),
    Service.deleteMany({}),
    AppointmentSlot.deleteMany({}),
    Appointment.deleteMany({}),
    WaitlistEntry.deleteMany({}),
    RecoveryOffer.deleteMany({}),
    Notification.deleteMany({}),
    ActivityLog.deleteMany({}),
  ]);

  const adminHash = await bcrypt.hash('AdminPass123!', 10);
  const patientHash = await bcrypt.hash('PatientPass123!', 10);

  const [admin, maya, arjun, sara] = await User.create([
    {
      name: 'Dr. Priya Nair (Admin)',
      email: 'admin@slotrescue.demo',
      passwordHash: adminHash,
      phone: '+91-98000-00001',
      role: 'ADMIN',
    },
    {
      name: 'Maya Patel',
      email: 'maya.patel@slotrescue.demo',
      passwordHash: patientHash,
      phone: '+91-98000-00002',
      role: 'PATIENT',
    },
    {
      name: 'Arjun Rao',
      email: 'arjun.rao@slotrescue.demo',
      passwordHash: patientHash,
      phone: '+91-98000-00003',
      role: 'PATIENT',
    },
    {
      name: 'Sara Khan',
      email: 'sara.khan@slotrescue.demo',
      passwordHash: patientHash,
      phone: '+91-98000-00004',
      role: 'PATIENT',
    },
  ]);

  const [general, cardiology, lab, physio] = await Service.create([
    {
      name: 'General Consultation',
      category: 'Primary Care',
      description: 'Comprehensive primary care consultation and vitals review.',
      durationMinutes: 30,
    },
    {
      name: 'Cardiology Follow-Up',
      category: 'Specialist',
      description: 'Cardiac health follow-up, ECG review, and medication check.',
      durationMinutes: 30,
    },
    {
      name: 'Diagnostic Blood Panel',
      category: 'Diagnostics',
      description: 'Fasting metabolic and lipid diagnostic lab draw.',
      durationMinutes: 20,
    },
    {
      name: 'Physiotherapy Session',
      category: 'Rehabilitation',
      description: 'Targeted mobility and musculoskeletal recovery therapy.',
      durationMinutes: 45,
    },
  ]);

  const tomorrow = getFutureDateStr(1);
  const dayAfter = getFutureDateStr(2);

  const makeSlot = (serviceId, date, startHHmm, endHHmm, durationMin, status = 'AVAILABLE', isRecovered = false) => {
    const startTime = clinicLocalToUtc(date, startHHmm);
    const endTime = new Date(startTime.getTime() + durationMin * 60 * 1000);
    return {
      serviceId,
      date,
      startTime,
      endTime,
      startTimeHHmm: startHHmm,
      endTimeHHmm: endHHmm,
      status,
      isRecovered,
      createdBy: admin._id,
    };
  };

  const slots = await AppointmentSlot.create([
    makeSlot(general._id, tomorrow, '09:00', '09:30', 30, 'BOOKED', false),
    makeSlot(general._id, tomorrow, '09:30', '10:00', 30, 'BOOKED', true),
    makeSlot(general._id, tomorrow, '10:00', '10:30', 30, 'RECOVERING', false),
    makeSlot(general._id, tomorrow, '10:30', '11:00', 30, 'AVAILABLE', false),
    makeSlot(cardiology._id, tomorrow, '11:00', '11:30', 30, 'AVAILABLE', false),
    makeSlot(cardiology._id, dayAfter, '14:00', '14:30', 30, 'AVAILABLE', false),
    makeSlot(lab._id, tomorrow, '08:00', '08:20', 20, 'AVAILABLE', false),
    makeSlot(physio._id, dayAfter, '15:00', '15:45', 45, 'AVAILABLE', false),
  ]);

  // Confirmed direct booking for Maya
  const confirmedAppt = await Appointment.create({
    slotId: slots[0]._id,
    serviceId: general._id,
    patientId: maya._id,
    status: 'CONFIRMED',
  });

  // Cancelled appointment that was recovered by Arjun
  const cancelledRecoveredOrigin = await Appointment.create({
    slotId: slots[1]._id,
    serviceId: general._id,
    patientId: sara._id,
    status: 'CANCELLED',
    recoveryAttempted: true,
    cancelledAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    cancellationReason: 'Work travel conflict',
  });

  const wlFulfilled = await WaitlistEntry.create({
    patientId: arjun._id,
    serviceId: general._id,
    preferredDates: [tomorrow],
    preferredTimeStart: '09:00',
    preferredTimeEnd: '12:00',
    status: 'FULFILLED',
    resolvedAt: new Date(Date.now() - 90 * 60 * 1000),
  });

  const acceptedOffer = await RecoveryOffer.create({
    slotId: slots[1]._id,
    serviceId: general._id,
    patientId: arjun._id,
    waitlistEntryId: wlFulfilled._id,
    cancelledAppointmentId: cancelledRecoveredOrigin._id,
    status: 'ACCEPTED',
    expiresAt: new Date(Date.now() - 75 * 60 * 1000),
    respondedAt: new Date(Date.now() - 90 * 60 * 1000),
  });

  await Appointment.create({
    slotId: slots[1]._id,
    serviceId: general._id,
    patientId: arjun._id,
    status: 'CONFIRMED',
    wasRecovered: true,
    recoveryOfferId: acceptedOffer._id,
  });

  // Active RECOVERING slot with a live PENDING offer for Maya
  const cancelledRecovering = await Appointment.create({
    slotId: slots[2]._id,
    serviceId: general._id,
    patientId: arjun._id,
    status: 'CANCELLED',
    recoveryAttempted: true,
    cancelledAt: new Date(),
    cancellationReason: 'Rescheduling to earlier slot',
  });

  const wlOffered = await WaitlistEntry.create({
    patientId: maya._id,
    serviceId: general._id,
    preferredDates: [tomorrow, dayAfter],
    preferredTimeStart: '09:00',
    preferredTimeEnd: '13:00',
    status: 'OFFERED',
  });

  await WaitlistEntry.create({
    patientId: sara._id,
    serviceId: general._id,
    preferredDates: [tomorrow, dayAfter],
    preferredTimeStart: '09:00',
    preferredTimeEnd: '13:00',
    status: 'ACTIVE',
  });

  const pendingOffer = await RecoveryOffer.create({
    slotId: slots[2]._id,
    serviceId: general._id,
    patientId: maya._id,
    waitlistEntryId: wlOffered._id,
    cancelledAppointmentId: cancelledRecovering._id,
    status: 'PENDING',
    expiresAt: new Date(Date.now() + 15 * 60 * 1000),
  });

  await Notification.create([
    {
      userId: maya._id,
      type: 'BOOKING_CONFIRMED',
      title: 'Appointment Confirmed',
      message: `Your General Consultation on ${tomorrow} at 09:00 is confirmed.`,
      relatedEntityId: confirmedAppt._id,
    },
    {
      userId: maya._id,
      type: 'RECOVERY_OFFER',
      title: 'Appointment Slot Available!',
      message: `An earlier General Consultation slot on ${tomorrow} at 10:00 is available. Respond before it expires.`,
      relatedEntityId: pendingOffer._id,
    },
    {
      userId: arjun._id,
      type: 'OFFER_ACCEPTED',
      title: 'Recovered Appointment Confirmed',
      message: `Your recovered General Consultation on ${tomorrow} at 09:30 is confirmed.`,
    },
  ]);

  await ActivityLog.create([
    {
      actorId: admin._id,
      action: 'SLOTS_GENERATED',
      entityType: 'AppointmentSlot',
      entityId: general._id,
      details: { count: slots.length },
    },
    {
      actorId: arjun._id,
      action: 'OFFER_ACCEPTED',
      entityType: 'RecoveryOffer',
      entityId: acceptedOffer._id,
      details: { slotId: slots[1]._id },
    },
    {
      actorId: null,
      action: 'OFFER_CREATED',
      entityType: 'RecoveryOffer',
      entityId: pendingOffer._id,
      details: { slotId: slots[2]._id, patientId: maya._id },
    },
  ]);

  console.log('[Seed] Demo data seeded successfully.');
  console.log('  Admin:   admin@slotrescue.demo / AdminPass123!');
  console.log('  Patient: maya.patel@slotrescue.demo / PatientPass123!');
  console.log('  Patient: arjun.rao@slotrescue.demo / PatientPass123!');
  console.log('  Patient: sara.khan@slotrescue.demo / PatientPass123!');

  await mongoose.disconnect();
};

seed().catch((err) => {
  console.error('[Seed] Failed:', err.message);
  process.exit(1);
});
