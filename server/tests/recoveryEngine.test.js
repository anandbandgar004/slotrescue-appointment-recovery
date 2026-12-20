import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import app from '../app.js';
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
import { offerNextCandidate, runLifecycleSweep } from '../services/recoveryService.js';

let replSet;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());
  await Promise.all([
    User.init(),
    Service.init(),
    AppointmentSlot.init(),
    Appointment.init(),
    WaitlistEntry.init(),
    RecoveryOffer.init(),
    Notification.init(),
    ActivityLog.init(),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
  }
});

beforeEach(async () => {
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
});

const registerUser = async (email, name = 'User', role = 'PATIENT') => {
  const res = await request(app).post('/api/v1/auth/register').send({
    name,
    email,
    password: 'Password123!',
  });
  if (role === 'ADMIN') {
    await User.findByIdAndUpdate(res.body.data.user._id, { role: 'ADMIN' });
  }
  return { token: res.body.data.token, userId: res.body.data.user._id };
};

const getFutureDateStr = (daysAhead = 7) => {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
};

describe('Stage 5: Core SlotRescue Recovery Engine', () => {
  it('excludes conflicting patient, picks top priority FIFO candidate, and completes recovery on accept', async () => {
    const admin = await registerUser('admin@clinic.com', 'Admin', 'ADMIN');
    const holder = await registerUser('holder@clinic.com', 'Holder', 'PATIENT');
    const pConflict = await registerUser('conflict@clinic.com', 'Conflict Patient', 'PATIENT');
    const pEligible = await registerUser('eligible@clinic.com', 'Eligible Patient', 'PATIENT');

    const svc1 = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Cardiology',
        category: 'Specialist',
        description: 'Heart consultation',
        durationMinutes: 30,
      });
    const svc2 = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Lab Test',
        category: 'Diagnostics',
        description: 'Blood work',
        durationMinutes: 30,
      });

    const date = getFutureDateStr(7);
    const slot1Res = await request(app)
      .post('/api/v1/slots/generate')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        serviceId: svc1.body.data.service._id,
        date,
        startTime: '10:00',
        endTime: '10:30',
      });
    const slot2Res = await request(app)
      .post('/api/v1/slots/generate')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        serviceId: svc2.body.data.service._id,
        date,
        startTime: '10:00',
        endTime: '10:30',
      });

    const targetSlotId = slot1Res.body.data.created[0]._id;
    const conflictSlotId = slot2Res.body.data.created[0]._id;

    // Holder books target slot; pConflict books overlapping slot at 10:00-10:30
    const holderAppt = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${holder.token}`)
      .send({ slotId: targetSlotId });
    await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${pConflict.token}`)
      .send({ slotId: conflictSlotId });

    // Both pConflict (first) and pEligible (second) join waitlist for Cardiology
    await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${pConflict.token}`)
      .send({
        serviceId: svc1.body.data.service._id,
        preferredDates: [date],
        preferredTimeStart: '09:00',
        preferredTimeEnd: '12:00',
      });
    const eligibleWl = await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${pEligible.token}`)
      .send({
        serviceId: svc1.body.data.service._id,
        preferredDates: [date],
        preferredTimeStart: '09:00',
        preferredTimeEnd: '12:00',
      });

    // Holder cancels -> recovery engine skips pConflict and offers to pEligible
    const cancelRes = await request(app)
      .post(`/api/v1/appointments/${holderAppt.body.data.appointment._id}/cancel`)
      .set('Authorization', `Bearer ${holder.token}`)
      .send({ reason: 'Cannot attend' });

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.appointment.recoveryAttempted).toBe(true);
    expect(cancelRes.body.data.appointment.slotId.status).toBe('RECOVERING');

    const myOffers = await request(app)
      .get('/api/v1/offers/my?status=PENDING')
      .set('Authorization', `Bearer ${pEligible.token}`);
    expect(myOffers.status).toBe(200);
    expect(myOffers.body.data.items.length).toBe(1);
    const offerId = myOffers.body.data.items[0]._id;

    // Another patient cannot accept pEligible's offer
    const wrongOwner = await request(app)
      .post(`/api/v1/offers/${offerId}/accept`)
      .set('Authorization', `Bearer ${pConflict.token}`);
    expect(wrongOwner.status).toBe(403);

    // Concurrent accept by pEligible -> 1 succeeds (200), 1 fails (409)
    const [acc1, acc2] = await Promise.all([
      request(app)
        .post(`/api/v1/offers/${offerId}/accept`)
        .set('Authorization', `Bearer ${pEligible.token}`),
      request(app)
        .post(`/api/v1/offers/${offerId}/accept`)
        .set('Authorization', `Bearer ${pEligible.token}`),
    ]);
    expect([acc1.status, acc2.status].sort()).toEqual([200, 409]);

    const winningBody = acc1.status === 200 ? acc1.body : acc2.body;
    expect(winningBody.data.appointment.wasRecovered).toBe(true);
    expect(winningBody.data.appointment.slotId.status).toBe('BOOKED');
    expect(winningBody.data.appointment.slotId.isRecovered).toBe(true);

    const updatedWl = await WaitlistEntry.findById(eligibleWl.body.data.entry._id);
    expect(updatedWl.status).toBe('FULFILLED');
    expect(updatedWl.resolvedAt).toBeTruthy();
  });

  it('cascades on decline and leaves slot AVAILABLE when no eligible candidate remains', async () => {
    const admin = await registerUser('admin@clinic.com', 'Admin', 'ADMIN');
    const holder = await registerUser('holder@clinic.com', 'Holder', 'PATIENT');
    const p1 = await registerUser('p1@clinic.com', 'P1', 'PATIENT');
    const p2 = await registerUser('p2@clinic.com', 'P2', 'PATIENT');

    const svc = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Dermatology',
        category: 'Specialist',
        description: 'Skin care',
        durationMinutes: 30,
      });
    const serviceId = svc.body.data.service._id;
    const date = getFutureDateStr(6);

    const slotRes = await request(app)
      .post('/api/v1/slots/generate')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ serviceId, date, startTime: '11:00', endTime: '11:30' });
    const slotId = slotRes.body.data.created[0]._id;

    const appt = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${holder.token}`)
      .send({ slotId });

    const wl1 = await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({
        serviceId,
        preferredDates: [date],
        preferredTimeStart: '09:00',
        preferredTimeEnd: '15:00',
      });
    await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p2.token}`)
      .send({
        serviceId,
        preferredDates: [date],
        preferredTimeStart: '09:00',
        preferredTimeEnd: '15:00',
      });

    await request(app)
      .post(`/api/v1/appointments/${appt.body.data.appointment._id}/cancel`)
      .set('Authorization', `Bearer ${holder.token}`)
      .send({});

    const p1Offers = await request(app)
      .get('/api/v1/offers/my?status=PENDING')
      .set('Authorization', `Bearer ${p1.token}`);
    expect(p1Offers.body.data.items.length).toBe(1);

    // P1 declines -> P1's waitlist returns to ACTIVE, P2 gets offered
    const decline1 = await request(app)
      .post(`/api/v1/offers/${p1Offers.body.data.items[0]._id}/decline`)
      .set('Authorization', `Bearer ${p1.token}`);
    expect(decline1.status).toBe(200);

    const wl1After = await WaitlistEntry.findById(wl1.body.data.entry._id);
    expect(wl1After.status).toBe('ACTIVE');

    const p2Offers = await request(app)
      .get('/api/v1/offers/my?status=PENDING')
      .set('Authorization', `Bearer ${p2.token}`);
    expect(p2Offers.body.data.items.length).toBe(1);

    // P2 declines -> P1 is NOT re-offered for this slot; slot becomes AVAILABLE
    await request(app)
      .post(`/api/v1/offers/${p2Offers.body.data.items[0]._id}/decline`)
      .set('Authorization', `Bearer ${p2.token}`);

    const slotAfter = await AppointmentSlot.findById(slotId);
    expect(slotAfter.status).toBe('AVAILABLE');
    const pendingCount = await RecoveryOffer.countDocuments({ slotId, status: 'PENDING' });
    expect(pendingCount).toBe(0);
  });

  it('rejects expired offer with 410 Gone and cascades via runLifecycleSweep', async () => {
    const admin = await registerUser('admin@clinic.com', 'Admin', 'ADMIN');
    const holder = await registerUser('holder@clinic.com', 'Holder', 'PATIENT');
    const p1 = await registerUser('p1@clinic.com', 'P1', 'PATIENT');
    const p2 = await registerUser('p2@clinic.com', 'P2', 'PATIENT');

    const svc = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Eye Exam',
        category: 'Optometry',
        description: 'Vision check',
        durationMinutes: 30,
      });
    const serviceId = svc.body.data.service._id;
    const date = getFutureDateStr(5);

    const slotRes = await request(app)
      .post('/api/v1/slots/generate')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ serviceId, date, startTime: '14:00', endTime: '14:30' });
    const slotId = slotRes.body.data.created[0]._id;

    const appt = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${holder.token}`)
      .send({ slotId });

    await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({
        serviceId,
        preferredDates: [date],
        preferredTimeStart: '12:00',
        preferredTimeEnd: '17:00',
      });
    await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p2.token}`)
      .send({
        serviceId,
        preferredDates: [date],
        preferredTimeStart: '12:00',
        preferredTimeEnd: '17:00',
      });

    await request(app)
      .post(`/api/v1/appointments/${appt.body.data.appointment._id}/cancel`)
      .set('Authorization', `Bearer ${holder.token}`)
      .send({});

    const p1Offer = await RecoveryOffer.findOne({ patientId: p1.userId, status: 'PENDING' });
    // Simulate server clock passing offer expiration before cron runs
    await RecoveryOffer.findByIdAndUpdate(p1Offer._id, {
      expiresAt: new Date(Date.now() - 60 * 1000),
    });

    // Server-side accept check must return 410 Gone
    const lateAccept = await request(app)
      .post(`/api/v1/offers/${p1Offer._id}/accept`)
      .set('Authorization', `Bearer ${p1.token}`);
    expect(lateAccept.status).toBe(410);

    // Lifecycle sweep expires p1's offer and cascades to p2
    await runLifecycleSweep();

    const p1OfferAfter = await RecoveryOffer.findById(p1Offer._id);
    expect(p1OfferAfter.status).toBe('EXPIRED');

    const p2Offer = await RecoveryOffer.findOne({ patientId: p2.userId, status: 'PENDING' });
    expect(p2Offer).toBeTruthy();
  });

  it('cascades immediately when an OFFERED waitlist entry is cancelled by patient', async () => {
    const admin = await registerUser('admin@clinic.com', 'Admin', 'ADMIN');
    const holder = await registerUser('holder@clinic.com', 'Holder', 'PATIENT');
    const p1 = await registerUser('p1@clinic.com', 'P1', 'PATIENT');
    const p2 = await registerUser('p2@clinic.com', 'P2', 'PATIENT');

    const svc = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'ENT',
        category: 'Specialist',
        description: 'Ear nose throat',
        durationMinutes: 30,
      });
    const serviceId = svc.body.data.service._id;
    const date = getFutureDateStr(5);

    const slotRes = await request(app)
      .post('/api/v1/slots/generate')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ serviceId, date, startTime: '15:00', endTime: '15:30' });
    const slotId = slotRes.body.data.created[0]._id;

    const appt = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${holder.token}`)
      .send({ slotId });

    const wl1 = await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({
        serviceId,
        preferredDates: [date],
        preferredTimeStart: '12:00',
        preferredTimeEnd: '17:00',
      });
    await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p2.token}`)
      .send({
        serviceId,
        preferredDates: [date],
        preferredTimeStart: '12:00',
        preferredTimeEnd: '17:00',
      });

    await request(app)
      .post(`/api/v1/appointments/${appt.body.data.appointment._id}/cancel`)
      .set('Authorization', `Bearer ${holder.token}`)
      .send({});

    // P1 cancels their OFFERED waitlist entry -> offer cancelled & P2 gets offered immediately
    const cancelWl = await request(app)
      .delete(`/api/v1/waitlist/${wl1.body.data.entry._id}`)
      .set('Authorization', `Bearer ${p1.token}`);
    expect(cancelWl.status).toBe(200);

    const p2Offer = await RecoveryOffer.findOne({ patientId: p2.userId, status: 'PENDING' });
    expect(p2Offer).toBeTruthy();
  });

  it('prevents multiple PENDING offers under concurrent offerNextCandidate calls', async () => {
    const admin = await registerUser('admin@clinic.com', 'Admin', 'ADMIN');
    const p1 = await registerUser('p1@clinic.com', 'P1', 'PATIENT');
    const p2 = await registerUser('p2@clinic.com', 'P2', 'PATIENT');

    const svc = await Service.create({
      name: 'Physio',
      category: 'Rehab',
      description: 'Physical therapy',
      durationMinutes: 30,
    });
    const date = getFutureDateStr(5);
    const startTime = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const endTime = new Date(startTime.getTime() + 30 * 60 * 1000);

    const slot = await AppointmentSlot.create({
      serviceId: svc._id,
      date,
      startTime,
      endTime,
      startTimeHHmm: '10:00',
      endTimeHHmm: '10:30',
      status: 'RECOVERING',
      createdBy: admin.userId,
    });

    await WaitlistEntry.create([
      {
        patientId: p1.userId,
        serviceId: svc._id,
        preferredDates: [date],
        preferredTimeStart: '09:00',
        preferredTimeEnd: '12:00',
      },
      {
        patientId: p2.userId,
        serviceId: svc._id,
        preferredDates: [date],
        preferredTimeStart: '09:00',
        preferredTimeEnd: '12:00',
      },
    ]);

    const fakeCancelledApptId = new mongoose.Types.ObjectId();

    const runOne = async () => {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          await offerNextCandidate(slot._id, fakeCancelledApptId, session, null);
        });
      } finally {
        await session.endSession();
      }
    };

    await Promise.allSettled([runOne(), runOne()]);

    const pendingOffers = await RecoveryOffer.countDocuments({
      slotId: slot._id,
      status: 'PENDING',
    });
    expect(pendingOffers).toBe(1);
  });

  it('skips recovery on late cancellations below MIN_RECOVERY_LEAD_MINUTES', async () => {
    const admin = await registerUser('admin@clinic.com', 'Admin', 'ADMIN');
    const holder = await registerUser('holder@clinic.com', 'Holder', 'PATIENT');
    const p1 = await registerUser('p1@clinic.com', 'P1', 'PATIENT');

    const svc = await Service.create({
      name: 'Urgent Care',
      category: 'Primary',
      description: 'Quick check',
      durationMinutes: 30,
    });

    // Slot starts in 5 minutes (< 15 min MIN_RECOVERY_LEAD_MINUTES)
    const startTime = new Date(Date.now() + 5 * 60 * 1000);
    const endTime = new Date(startTime.getTime() + 30 * 60 * 1000);
    const date = startTime.toISOString().slice(0, 10);

    const slot = await AppointmentSlot.create({
      serviceId: svc._id,
      date,
      startTime,
      endTime,
      startTimeHHmm: '10:00',
      endTimeHHmm: '10:30',
      status: 'BOOKED',
      createdBy: admin.userId,
    });

    const appt = await Appointment.create({
      slotId: slot._id,
      serviceId: svc._id,
      patientId: holder.userId,
      status: 'CONFIRMED',
    });

    await WaitlistEntry.create({
      patientId: p1.userId,
      serviceId: svc._id,
      preferredDates: [date],
      preferredTimeStart: '00:00',
      preferredTimeEnd: '23:59',
    });

    const cancelRes = await request(app)
      .post(`/api/v1/appointments/${appt._id}/cancel`)
      .set('Authorization', `Bearer ${holder.token}`)
      .send({ reason: 'Last minute' });

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.appointment.recoveryAttempted).toBe(false);
    expect(cancelRes.body.data.appointment.slotId.status).toBe('AVAILABLE');

    const offerCount = await RecoveryOffer.countDocuments({ slotId: slot._id });
    expect(offerCount).toBe(0);
  });

  it('handles concurrent declineOffer safely and rejects acceptOffer if slot is already past', async () => {
    const admin = await registerUser('admin@clinic.com', 'Admin', 'ADMIN');
    const holder = await registerUser('holder@clinic.com', 'Holder', 'PATIENT');
    const p1 = await registerUser('p1@clinic.com', 'P1', 'PATIENT');

    const svc = await Service.create({
      name: 'Neurology',
      category: 'Specialist',
      description: 'Neuro consult',
      durationMinutes: 30,
    });
    const date = getFutureDateStr(5);
    const slotRes = await request(app)
      .post('/api/v1/slots/generate')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ serviceId: svc._id.toString(), date, startTime: '09:00', endTime: '09:30' });
    const slotId = slotRes.body.data.created[0]._id;

    const appt = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${holder.token}`)
      .send({ slotId });

    await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({
        serviceId: svc._id.toString(),
        preferredDates: [date],
        preferredTimeStart: '08:00',
        preferredTimeEnd: '12:00',
      });

    await request(app)
      .post(`/api/v1/appointments/${appt.body.data.appointment._id}/cancel`)
      .set('Authorization', `Bearer ${holder.token}`)
      .send({});

    const offer = await RecoveryOffer.findOne({ patientId: p1.userId, status: 'PENDING' });

    // Concurrent decline -> 1 succeeds (200), 1 fails (409)
    const [d1, d2] = await Promise.all([
      request(app)
        .post(`/api/v1/offers/${offer._id}/decline`)
        .set('Authorization', `Bearer ${p1.token}`),
      request(app)
        .post(`/api/v1/offers/${offer._id}/decline`)
        .set('Authorization', `Bearer ${p1.token}`),
    ]);
    expect([d1.status, d2.status].sort()).toEqual([200, 409]);

    // Offer for a slot whose startTime has passed returns 409
    const pastSlot = await AppointmentSlot.create({
      serviceId: svc._id,
      date: '2020-01-01',
      startTime: new Date('2020-01-01T10:00:00Z'),
      endTime: new Date('2020-01-01T10:30:00Z'),
      startTimeHHmm: '10:00',
      endTimeHHmm: '10:30',
      status: 'RECOVERING',
      createdBy: admin.userId,
    });
    const wl = await WaitlistEntry.create({
      patientId: p1.userId,
      serviceId: svc._id,
      preferredDates: ['2020-01-01'],
      preferredTimeStart: '09:00',
      preferredTimeEnd: '12:00',
      status: 'OFFERED',
    });
    const pastSlotOffer = await RecoveryOffer.create({
      slotId: pastSlot._id,
      serviceId: svc._id,
      patientId: p1.userId,
      waitlistEntryId: wl._id,
      cancelledAppointmentId: appt.body.data.appointment._id,
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const pastSlotAccept = await request(app)
      .post(`/api/v1/offers/${pastSlotOffer._id}/accept`)
      .set('Authorization', `Bearer ${p1.token}`);
    expect(pastSlotAccept.status).toBe(409);
  });

  it('expires past ACTIVE waitlist entries, past slots, and completes past appointments in runLifecycleSweep', async () => {
    const admin = await registerUser('admin@clinic.com', 'Admin', 'ADMIN');
    const p1 = await registerUser('p1@clinic.com', 'P1', 'PATIENT');

    const svc = await Service.create({
      name: 'General',
      category: 'Primary',
      description: 'General check',
      durationMinutes: 30,
    });

    const pastSlot = await AppointmentSlot.create({
      serviceId: svc._id,
      date: '2020-01-01',
      startTime: new Date('2020-01-01T09:00:00Z'),
      endTime: new Date('2020-01-01T09:30:00Z'),
      startTimeHHmm: '09:00',
      endTimeHHmm: '09:30',
      status: 'AVAILABLE',
      createdBy: admin.userId,
    });

    const endedBookedSlot = await AppointmentSlot.create({
      serviceId: svc._id,
      date: '2020-01-01',
      startTime: new Date('2020-01-01T10:00:00Z'),
      endTime: new Date('2020-01-01T10:30:00Z'),
      startTimeHHmm: '10:00',
      endTimeHHmm: '10:30',
      status: 'BOOKED',
      createdBy: admin.userId,
    });

    const pastAppt = await Appointment.create({
      slotId: endedBookedSlot._id,
      serviceId: svc._id,
      patientId: p1.userId,
      status: 'CONFIRMED',
    });

    const pastWl = await WaitlistEntry.create({
      patientId: p1.userId,
      serviceId: svc._id,
      preferredDates: ['2020-01-01'],
      preferredTimeStart: '08:00',
      preferredTimeEnd: '12:00',
      status: 'ACTIVE',
    });

    await runLifecycleSweep();

    const slotAfter = await AppointmentSlot.findById(pastSlot._id);
    const apptAfter = await Appointment.findById(pastAppt._id);
    const wlAfter = await WaitlistEntry.findById(pastWl._id);

    expect(slotAfter.status).toBe('EXPIRED');
    expect(apptAfter.status).toBe('COMPLETED');
    expect(wlAfter.status).toBe('EXPIRED');
    expect(wlAfter.resolvedAt).toBeTruthy();
  });
});
