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

describe('Stage 7: Analytics & Notifications', () => {
  it('returns zeroed analytics and 0% recoveryRate when database is empty, and blocks PATIENT with 403', async () => {
    const admin = await registerUser('admin@clinic.com', 'Admin', 'ADMIN');
    const patient = await registerUser('p1@clinic.com', 'Patient', 'PATIENT');

    const forbidden = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${patient.token}`);
    expect(forbidden.status).toBe(403);

    const res = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${admin.token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.totalSlots).toBe(0);
    expect(res.body.data.recoveryRate).toBe(0);
    expect(res.body.data.recoveredAppointments).toBe(0);
    expect(res.body.data.unrecoveredSlots).toBe(0);
  });

  it('computes accurate MongoDB analytics and excludes non-recoverable late cancellations from recoveryRate denominator', async () => {
    const admin = await registerUser('admin@clinic.com', 'Admin', 'ADMIN');
    const p1 = await registerUser('p1@clinic.com', 'P1', 'PATIENT');
    const p2 = await registerUser('p2@clinic.com', 'P2', 'PATIENT');

    const svc = await Service.create({
      name: 'Cardiology',
      category: 'Specialist',
      description: 'Heart consult',
      durationMinutes: 30,
    });
    const date = getFutureDateStr(7);

    // Generate 3 slots: 09:00, 09:30, 10:00
    const gen = await request(app)
      .post('/api/v1/slots/generate')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        serviceId: svc._id.toString(),
        date,
        startTime: '09:00',
        endTime: '10:30',
      });
    const [slotA, slotB, slotC] = gen.body.data.created;

    // 1. P1 books slotA and cancels -> recovered by P2
    const apptA = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({ slotId: slotA._id });
    await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p2.token}`)
      .send({
        serviceId: svc._id.toString(),
        preferredDates: [date],
        preferredTimeStart: '08:00',
        preferredTimeEnd: '12:00',
      });
    await request(app)
      .post(`/api/v1/appointments/${apptA.body.data.appointment._id}/cancel`)
      .set('Authorization', `Bearer ${p1.token}`)
      .send({});
    const p2Offers = await request(app)
      .get('/api/v1/offers/my?status=PENDING')
      .set('Authorization', `Bearer ${p2.token}`);
    await request(app)
      .post(`/api/v1/offers/${p2Offers.body.data.items[0]._id}/accept`)
      .set('Authorization', `Bearer ${p2.token}`);

    // 2. P1 books slotB and cancels -> no waitlist left -> unrecovered recoverable cancellation
    const apptB = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({ slotId: slotB._id });
    await request(app)
      .post(`/api/v1/appointments/${apptB.body.data.appointment._id}/cancel`)
      .set('Authorization', `Bearer ${p1.token}`)
      .send({});

    // 3. Seed a late cancellation (recoveryAttempted: false) on an expired slot
    const lateSlot = await AppointmentSlot.create({
      serviceId: svc._id,
      date: '2020-01-01',
      startTime: new Date('2020-01-01T10:00:00Z'),
      endTime: new Date('2020-01-01T10:30:00Z'),
      startTimeHHmm: '10:00',
      endTimeHHmm: '10:30',
      status: 'EXPIRED',
      isRecovered: false,
      createdBy: admin.userId,
    });
    await Appointment.create({
      slotId: lateSlot._id,
      serviceId: svc._id,
      patientId: p1.userId,
      status: 'CANCELLED',
      recoveryAttempted: false,
    });

    // slotC remains AVAILABLE
    expect(slotC.status).toBe('AVAILABLE');

    const analyticsRes = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${admin.token}`);

    const d = analyticsRes.body.data;
    expect(analyticsRes.status).toBe(200);
    expect(d.totalSlots).toBe(4);
    expect(d.slotsByStatus).toEqual({
      AVAILABLE: 2, // slotB returned to AVAILABLE + slotC
      BOOKED: 1, // slotA recovered
      RECOVERING: 0,
      EXPIRED: 1, // lateSlot
    });
    expect(d.confirmedAppointments).toBe(1);
    expect(d.cancelledAppointments).toBe(3);
    expect(d.recoverableCancelledAppointments).toBe(2);
    expect(d.recoveredAppointments).toBe(1);
    expect(d.recoveryRate).toBe(50); // 1 / 2 * 100
    expect(d.acceptedOffers).toBe(1);
    expect(d.unrecoveredSlots).toBe(1);
    expect(d.serviceBreakdown.length).toBe(1);
    expect(d.serviceBreakdown[0].recoveryRate).toBe(50);

    // Activity logs endpoint
    const logsRes = await request(app)
      .get('/api/v1/admin/activity-logs?entityType=RecoveryOffer')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.items.length).toBeGreaterThanOrEqual(2);
  });

  it('creates notifications across recovery workflow and supports mark-read & ownership', async () => {
    const admin = await registerUser('admin@clinic.com', 'Admin', 'ADMIN');
    const p1 = await registerUser('p1@clinic.com', 'P1', 'PATIENT');
    const p2 = await registerUser('p2@clinic.com', 'P2', 'PATIENT');

    const svc = await Service.create({
      name: 'Dental',
      category: 'Dental',
      description: 'Dental check',
      durationMinutes: 30,
    });
    const date = getFutureDateStr(6);
    const gen = await request(app)
      .post('/api/v1/slots/generate')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        serviceId: svc._id.toString(),
        date,
        startTime: '11:00',
        endTime: '11:30',
      });
    const slotId = gen.body.data.created[0]._id;

    // P1 books + cancels -> 2 notifications for P1
    const appt = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({ slotId });
    await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p2.token}`)
      .send({
        serviceId: svc._id.toString(),
        preferredDates: [date],
        preferredTimeStart: '09:00',
        preferredTimeEnd: '13:00',
      });
    await request(app)
      .post(`/api/v1/appointments/${appt.body.data.appointment._id}/cancel`)
      .set('Authorization', `Bearer ${p1.token}`)
      .send({});

    // P2 gets RECOVERY_OFFER notification
    const p2Notifs = await request(app)
      .get('/api/v1/notifications/my')
      .set('Authorization', `Bearer ${p2.token}`);
    expect(p2Notifs.status).toBe(200);
    expect(p2Notifs.body.data.unreadCount).toBe(1);
    const p2NotifId = p2Notifs.body.data.items[0]._id;

    // P1 cannot mark P2's notification as read
    const wrongOwner = await request(app)
      .patch(`/api/v1/notifications/${p2NotifId}/read`)
      .set('Authorization', `Bearer ${p1.token}`);
    expect(wrongOwner.status).toBe(404);

    // P2 marks single notification read
    const markOne = await request(app)
      .patch(`/api/v1/notifications/${p2NotifId}/read`)
      .set('Authorization', `Bearer ${p2.token}`);
    expect(markOne.status).toBe(200);
    expect(markOne.body.data.notification.isRead).toBe(true);

    // P1 marks all read
    const p1Before = await request(app)
      .get('/api/v1/notifications/my')
      .set('Authorization', `Bearer ${p1.token}`);
    expect(p1Before.body.data.unreadCount).toBe(2);

    const markAll = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${p1.token}`);
    expect(markAll.status).toBe(200);
    expect(markAll.body.data.modifiedCount).toBe(2);

    const p1After = await request(app)
      .get('/api/v1/notifications/my')
      .set('Authorization', `Bearer ${p1.token}`);
    expect(p1After.body.data.unreadCount).toBe(0);
  });
});
