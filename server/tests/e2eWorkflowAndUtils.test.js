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
import {
  clinicLocalToUtc,
  utcToClinicLocal,
  hhmmToMinutes,
  minutesToHhmm,
} from '../utils/timeUtils.js';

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

const getFutureDateStr = (daysAhead = 7) => {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
};

describe('Stage 8: Unit Utilities, Error Handling & Full E2E Recovery Workflow', () => {
  it('converts clinic-local date/time to UTC and back consistently', () => {
    expect(hhmmToMinutes('09:30')).toBe(570);
    expect(minutesToHhmm(570)).toBe('09:30');

    const utc = clinicLocalToUtc('2030-06-15', '10:30', 'Asia/Kolkata');
    expect(utc.toISOString()).toBe('2030-06-15T05:00:00.000Z');

    const local = utcToClinicLocal(utc, 'Asia/Kolkata');
    expect(local).toEqual({ date: '2030-06-15', hhmm: '10:30' });

    // Invalid timezone safely falls back to UTC without throwing RangeError
    const fallbackUtc = clinicLocalToUtc('2030-06-15', '10:30', 'Invalid/Timezone');
    expect(fallbackUtc.toISOString()).toBe('2030-06-15T10:30:00.000Z');
    expect(utcToClinicLocal(fallbackUtc, 'Invalid/Timezone')).toEqual({
      date: '2030-06-15',
      hhmm: '10:30',
    });
  });

  it('handles health check, rate-limit headers, 404 unknown routes, and invalid ID validation cleanly', async () => {
    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.data.status).toBe('ok');
    expect(health.headers['ratelimit-limit']).toBeDefined();

    const notFound = await request(app).get('/api/v1/does-not-exist');
    expect(notFound.status).toBe(404);
    expect(notFound.body.success).toBe(false);

    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Test Patient',
      email: 'tp@clinic.com',
      password: 'Password123!',
    });
    const token = reg.body.data.token;

    const badSlotId = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({ slotId: 'not-an-object-id' });
    expect(badSlotId.status).toBe(400);
  });

  it('executes complete E2E workflow: registration -> slot generation -> booking -> waitlist -> cancel -> decline -> accept -> analytics', async () => {
    // 1. Register Admin & 3 Patients
    const adminReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Clinic Admin',
      email: 'admin@clinic.com',
      password: 'Password123!',
    });
    await User.findByIdAndUpdate(adminReg.body.data.user._id, { role: 'ADMIN' });
    const adminToken = adminReg.body.data.token;

    const [pAReg, pBReg, pCReg] = await Promise.all([
      request(app).post('/api/v1/auth/register').send({
        name: 'Patient A',
        email: 'pa@clinic.com',
        password: 'Password123!',
      }),
      request(app).post('/api/v1/auth/register').send({
        name: 'Patient B',
        email: 'pb@clinic.com',
        password: 'Password123!',
      }),
      request(app).post('/api/v1/auth/register').send({
        name: 'Patient C',
        email: 'pc@clinic.com',
        password: 'Password123!',
      }),
    ]);

    const pAToken = pAReg.body.data.token;
    const pBToken = pBReg.body.data.token;
    const pCToken = pCReg.body.data.token;

    // 2. Admin creates service & generates slot
    const svcRes = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'General Consultation',
        category: 'Primary Care',
        description: 'Routine clinic visit',
        durationMinutes: 30,
      });
    const serviceId = svcRes.body.data.service._id;
    const date = getFutureDateStr(7);

    const slotGen = await request(app)
      .post('/api/v1/slots/generate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ serviceId, date, startTime: '09:00', endTime: '09:30' });
    const slotId = slotGen.body.data.created[0]._id;

    // 3. Patient A books the slot
    const bookRes = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${pAToken}`)
      .send({ slotId });
    expect(bookRes.status).toBe(201);
    const apptId = bookRes.body.data.appointment._id;

    // 4. Patient B & Patient C join waiting list (B first, C second)
    await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${pBToken}`)
      .send({
        serviceId,
        preferredDates: [date],
        preferredTimeStart: '08:00',
        preferredTimeEnd: '12:00',
      });
    await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${pCToken}`)
      .send({
        serviceId,
        preferredDates: [date],
        preferredTimeStart: '08:00',
        preferredTimeEnd: '12:00',
      });

    // 5. Patient A cancels -> B receives offer
    const cancelRes = await request(app)
      .post(`/api/v1/appointments/${apptId}/cancel`)
      .set('Authorization', `Bearer ${pAToken}`)
      .send({ reason: 'Unable to make it' });
    expect(cancelRes.status).toBe(200);

    const bOffers = await request(app)
      .get('/api/v1/offers/my?status=PENDING')
      .set('Authorization', `Bearer ${pBToken}`);
    expect(bOffers.body.data.items.length).toBe(1);

    // 6. Patient B declines -> C receives offer
    await request(app)
      .post(`/api/v1/offers/${bOffers.body.data.items[0]._id}/decline`)
      .set('Authorization', `Bearer ${pBToken}`);

    const cOffers = await request(app)
      .get('/api/v1/offers/my?status=PENDING')
      .set('Authorization', `Bearer ${pCToken}`);
    expect(cOffers.body.data.items.length).toBe(1);

    // 7. Patient C accepts -> recovered appointment confirmed
    const acceptRes = await request(app)
      .post(`/api/v1/offers/${cOffers.body.data.items[0]._id}/accept`)
      .set('Authorization', `Bearer ${pCToken}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.appointment.wasRecovered).toBe(true);

    // 8. Admin analytics reflects 100% recovery rate
    const analytics = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.recoveredAppointments).toBe(1);
    expect(analytics.body.data.recoveryRate).toBe(100);
    expect(analytics.body.data.declinedOffers).toBe(1);
    expect(analytics.body.data.acceptedOffers).toBe(1);
  });
});
