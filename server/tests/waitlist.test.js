import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import app from '../app.js';
import { User, Service, WaitlistEntry, ActivityLog } from '../models/index.js';
import { isSlotMatchingWaitlist } from '../services/waitlistService.js';

let replSet;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());
  await Promise.all([
    User.init(),
    Service.init(),
    WaitlistEntry.init(),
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
    WaitlistEntry.deleteMany({}),
    ActivityLog.deleteMany({}),
  ]);
});

const registerAndGetToken = async (email, name = 'User', role = 'PATIENT') => {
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

const getFutureDateStr = (daysAhead = 5) => {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
};

describe('Stage 4: Waiting-List Management', () => {
  it('enforces full-fit time-window matching in isSlotMatchingWaitlist', () => {
    const svcId = new mongoose.Types.ObjectId();
    const entry = {
      serviceId: svcId,
      preferredDates: ['2030-05-01'],
      preferredTimeStart: '09:00',
      preferredTimeEnd: '17:00',
    };

    expect(
      isSlotMatchingWaitlist(
        { serviceId: svcId, date: '2030-05-01', startTimeHHmm: '16:00', endTimeHHmm: '17:00' },
        entry
      )
    ).toBe(true);

    // Slot starts inside window (16:30) but ends after 17:00 -> rejected
    expect(
      isSlotMatchingWaitlist(
        { serviceId: svcId, date: '2030-05-01', startTimeHHmm: '16:30', endTimeHHmm: '17:30' },
        entry
      )
    ).toBe(false);

    // Wrong date -> rejected
    expect(
      isSlotMatchingWaitlist(
        { serviceId: svcId, date: '2030-05-02', startTimeHHmm: '10:00', endTimeHHmm: '10:30' },
        entry
      )
    ).toBe(false);
  });

  it('allows joining waitlist and prevents duplicate overlapping entries (including concurrent)', async () => {
    const admin = await registerAndGetToken('admin@clinic.com', 'Admin', 'ADMIN');
    const p1 = await registerAndGetToken('p1@clinic.com', 'Patient One', 'PATIENT');

    const svcRes = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Dermatology',
        category: 'Specialist',
        description: 'Skin consultation',
        durationMinutes: 30,
      });
    const serviceId = svcRes.body.data.service._id;
    const d1 = getFutureDateStr(4);
    const d2 = getFutureDateStr(6);

    // Past-only date rejected
    const pastRes = await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({
        serviceId,
        preferredDates: ['2020-01-01'],
        preferredTimeStart: '09:00',
        preferredTimeEnd: '12:00',
      });
    expect(pastRes.status).toBe(400);

    // Concurrent duplicate joins -> 1 succeeds (201), 1 fails (409) or both serialize cleanly
    const [c1, c2] = await Promise.all([
      request(app)
        .post('/api/v1/waitlist')
        .set('Authorization', `Bearer ${p1.token}`)
        .send({
          serviceId,
          preferredDates: [d1],
          preferredTimeStart: '09:00',
          preferredTimeEnd: '12:00',
        }),
      request(app)
        .post('/api/v1/waitlist')
        .set('Authorization', `Bearer ${p1.token}`)
        .send({
          serviceId,
          preferredDates: [d1],
          preferredTimeStart: '11:00',
          preferredTimeEnd: '14:00',
        }),
    ]);
    expect([c1.status, c2.status].sort()).toEqual([201, 409]);

    // Non-overlapping time window on same date IS allowed
    const nonOverlapTime = await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({
        serviceId,
        preferredDates: [d1],
        preferredTimeStart: '14:00',
        preferredTimeEnd: '17:00',
      });
    expect(nonOverlapTime.status).toBe(201);

    // Different date IS allowed
    const diffDate = await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({
        serviceId,
        preferredDates: [d2],
        preferredTimeStart: '09:00',
        preferredTimeEnd: '12:00',
      });
    expect(diffDate.status).toBe(201);
  });

  it('supports patient waitlist listing, cancellation, ownership checks, and admin monitoring', async () => {
    const admin = await registerAndGetToken('admin@clinic.com', 'Admin', 'ADMIN');
    const p1 = await registerAndGetToken('p1@clinic.com', 'Patient One', 'PATIENT');
    const p2 = await registerAndGetToken('p2@clinic.com', 'Patient Two', 'PATIENT');

    const svcRes = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Orthopedics',
        category: 'Specialist',
        description: 'Joint and bone care',
        durationMinutes: 30,
      });
    const serviceId = svcRes.body.data.service._id;
    const d1 = getFutureDateStr(5);

    const e1 = await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({
        serviceId,
        preferredDates: [d1],
        preferredTimeStart: '09:00',
        preferredTimeEnd: '17:00',
      });
    const e2 = await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p2.token}`)
      .send({
        serviceId,
        preferredDates: [d1],
        preferredTimeStart: '09:00',
        preferredTimeEnd: '17:00',
      });

    // Patient cannot access admin waitlist monitor
    const forbidden = await request(app)
      .get('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p1.token}`);
    expect(forbidden.status).toBe(403);

    // Admin sees both in FIFO order (p1 before p2)
    const adminList = await request(app)
      .get(`/api/v1/waitlist?status=ACTIVE&serviceId=${serviceId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.items.length).toBe(2);
    expect(adminList.body.data.items[0]._id).toBe(e1.body.data.entry._id);

    // Patient 2 cannot cancel Patient 1's entry
    const wrongOwner = await request(app)
      .delete(`/api/v1/waitlist/${e1.body.data.entry._id}`)
      .set('Authorization', `Bearer ${p2.token}`);
    expect(wrongOwner.status).toBe(403);

    // Patient 1 cancels own entry
    const cancelRes = await request(app)
      .delete(`/api/v1/waitlist/${e1.body.data.entry._id}`)
      .set('Authorization', `Bearer ${p1.token}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.entry.status).toBe('CANCELLED');
    expect(cancelRes.body.data.entry.resolvedAt).toBeTruthy();

    // Re-cancelling fails with 409
    const reCancel = await request(app)
      .delete(`/api/v1/waitlist/${e1.body.data.entry._id}`)
      .set('Authorization', `Bearer ${p1.token}`);
    expect(reCancel.status).toBe(409);

    // Patient 1 can re-join after cancelling
    const rejoin = await request(app)
      .post('/api/v1/waitlist')
      .set('Authorization', `Bearer ${p1.token}`)
      .send({
        serviceId,
        preferredDates: [d1],
        preferredTimeStart: '09:00',
        preferredTimeEnd: '17:00',
      });
    expect(rejoin.status).toBe(201);
  });
});
