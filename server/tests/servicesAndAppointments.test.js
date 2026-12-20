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
    Notification.deleteMany({}),
    ActivityLog.deleteMany({}),
  ]);
});

const registerAndGetToken = async (email, name = 'Test User', role = 'PATIENT') => {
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

// Helper to get a future date YYYY-MM-DD (7 days from now)
const getFutureDateStr = (daysAhead = 7) => {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
};

describe('Stage 3: Clinic Services, Slots & Appointments', () => {
  it('allows ADMIN to create/update services and blocks PATIENT with 403', async () => {
    const admin = await registerAndGetToken('admin@clinic.com', 'Admin', 'ADMIN');
    const patient = await registerAndGetToken('p1@clinic.com', 'Patient One', 'PATIENT');

    const forbidden = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${patient.token}`)
      .send({
        name: 'Cardiology',
        category: 'Specialist',
        description: 'Heart checkup',
        durationMinutes: 30,
      });
    expect(forbidden.status).toBe(403);

    const created = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Cardiology',
        category: 'Specialist',
        description: 'Heart checkup consultation',
        durationMinutes: 30,
      });
    expect(created.status).toBe(201);
    const serviceId = created.body.data.service._id;

    const updated = await request(app)
      .patch(`/api/v1/services/${serviceId}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ isActive: false });
    expect(updated.status).toBe(200);
    expect(updated.body.data.service.isActive).toBe(false);

    // Patients only see active services; admins can pass includeInactive=true
    const publicList = await request(app).get('/api/v1/services');
    expect(publicList.body.data.services.length).toBe(0);

    const adminList = await request(app)
      .get('/api/v1/services?includeInactive=true')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminList.body.data.services.length).toBe(1);
  });

  it('generates slots, skips duplicates, and blocks manual edits to BOOKED slots', async () => {
    const admin = await registerAndGetToken('admin@clinic.com', 'Admin', 'ADMIN');
    const patient = await registerAndGetToken('p1@clinic.com', 'Patient One', 'PATIENT');

    const svcRes = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'General Consultation',
        category: 'Primary Care',
        description: 'Standard clinic consultation',
        durationMinutes: 30,
      });
    const serviceId = svcRes.body.data.service._id;
    const futureDate = getFutureDateStr(7);

    const gen1 = await request(app)
      .post('/api/v1/slots/generate')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        serviceId,
        date: futureDate,
        startTime: '09:00',
        endTime: '10:30',
      });
    expect(gen1.status).toBe(201);
    expect(gen1.body.data.createdCount).toBe(3);

    // Re-running skips duplicates cleanly
    const gen2 = await request(app)
      .post('/api/v1/slots/generate')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        serviceId,
        date: futureDate,
        startTime: '09:00',
        endTime: '10:30',
      });
    expect(gen2.status).toBe(201);
    expect(gen2.body.data.createdCount).toBe(0);
    expect(gen2.body.data.skippedCount).toBe(3);

    const slotId = gen1.body.data.created[0]._id;

    // Book the slot
    const bookRes = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${patient.token}`)
      .send({ slotId });
    expect(bookRes.status).toBe(201);

    // Admin cannot manually modify or delete BOOKED slot
    const patchBooked = await request(app)
      .patch(`/api/v1/slots/${slotId}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'AVAILABLE' });
    expect(patchBooked.status).toBe(409);

    const deleteBooked = await request(app)
      .delete(`/api/v1/slots/${slotId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(deleteBooked.status).toBe(409);
  });

  it('prevents concurrent double-booking and overlapping patient appointments', async () => {
    const admin = await registerAndGetToken('admin@clinic.com', 'Admin', 'ADMIN');
    const p1 = await registerAndGetToken('p1@clinic.com', 'Patient One', 'PATIENT');
    const p2 = await registerAndGetToken('p2@clinic.com', 'Patient Two', 'PATIENT');

    const svc1 = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Dental Checkup',
        category: 'Dental',
        description: 'Routine dental exam',
        durationMinutes: 30,
      });
    const svc2 = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Blood Panel',
        category: 'Diagnostics',
        description: 'Lab blood test',
        durationMinutes: 30,
      });

    const futureDate = getFutureDateStr(7);
    const s1 = await request(app)
      .post('/api/v1/slots/generate')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        serviceId: svc1.body.data.service._id,
        date: futureDate,
        startTime: '10:00',
        endTime: '10:30',
      });
    const s2 = await request(app)
      .post('/api/v1/slots/generate')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        serviceId: svc2.body.data.service._id,
        date: futureDate,
        startTime: '10:00',
        endTime: '10:30',
      });

    const slot1Id = s1.body.data.created[0]._id;
    const slot2Id = s2.body.data.created[0]._id;

    // Concurrent booking of the same slot by two patients
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/v1/appointments')
        .set('Authorization', `Bearer ${p1.token}`)
        .send({ slotId: slot1Id }),
      request(app)
        .post('/api/v1/appointments')
        .set('Authorization', `Bearer ${p2.token}`)
        .send({ slotId: slot1Id }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const confirmedCount = await Appointment.countDocuments({
      slotId: slot1Id,
      status: 'CONFIRMED',
    });
    expect(confirmedCount).toBe(1);

    // Winner cannot book an overlapping slot in another service at 10:00-10:30
    const winnerToken = r1.status === 201 ? p1.token : p2.token;
    const overlapRes = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ slotId: slot2Id });
    expect(overlapRes.status).toBe(409);
  });

  it('handles appointment cancellation, ownership checks, and invalid cancellations', async () => {
    const admin = await registerAndGetToken('admin@clinic.com', 'Admin', 'ADMIN');
    const p1 = await registerAndGetToken('p1@clinic.com', 'Patient One', 'PATIENT');
    const p2 = await registerAndGetToken('p2@clinic.com', 'Patient Two', 'PATIENT');

    const svcRes = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Physiotherapy',
        category: 'Rehab',
        description: 'Physical therapy session',
        durationMinutes: 45,
      });

    const futureDate = getFutureDateStr(5);
    const genRes = await request(app)
      .post('/api/v1/slots/generate')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        serviceId: svcRes.body.data.service._id,
        date: futureDate,
        startTime: '14:00',
        endTime: '14:45',
      });
    const slotId = genRes.body.data.created[0]._id;

    const bookRes = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({ slotId });
    const appointmentId = bookRes.body.data.appointment._id;

    // Another patient cannot cancel p1's appointment
    const otherCancel = await request(app)
      .post(`/api/v1/appointments/${appointmentId}/cancel`)
      .set('Authorization', `Bearer ${p2.token}`)
      .send({ reason: 'Not mine' });
    expect(otherCancel.status).toBe(403);

    // Owner patient cancels appointment
    const cancelRes = await request(app)
      .post(`/api/v1/appointments/${appointmentId}/cancel`)
      .set('Authorization', `Bearer ${p1.token}`)
      .send({ reason: 'Schedule conflict' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.appointment.status).toBe('CANCELLED');
    expect(cancelRes.body.data.appointment.slotId.status).toBe('AVAILABLE');

    // Duplicate cancellation fails with 409
    const dupCancel = await request(app)
      .post(`/api/v1/appointments/${appointmentId}/cancel`)
      .set('Authorization', `Bearer ${p1.token}`)
      .send({});
    expect(dupCancel.status).toBe(409);

    // Admin can view all appointments
    const adminList = await request(app)
      .get('/api/v1/appointments?status=CANCELLED')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.items.length).toBe(1);
  });
});
