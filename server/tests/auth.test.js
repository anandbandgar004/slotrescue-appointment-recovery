import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import express from 'express';
import app from '../app.js';
import { User, Appointment, Service, AppointmentSlot } from '../models/index.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { errorHandler } from '../middleware/errorMiddleware.js';

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([
    User.init(),
    Service.init(),
    AppointmentSlot.init(),
    Appointment.init(),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Appointment.deleteMany({}),
    AppointmentSlot.deleteMany({}),
    Service.deleteMany({}),
  ]);
});

describe('Stage 2: Authentication & Authorization', () => {
  const validPatient = {
    name: 'Alice Patient',
    email: 'alice@example.com',
    password: 'Password123!',
    phone: '+91-9876543210',
  };

  it('registers a new patient and forces role=PATIENT without exposing passwordHash', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validPatient, role: 'ADMIN' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTypeOf('string');
    expect(res.body.data.user.email).toBe('alice@example.com');
    expect(res.body.data.user.role).toBe('PATIENT');
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  it('rejects duplicate email registration with 409', async () => {
    await request(app).post('/api/v1/auth/register').send(validPatient);
    const res = await request(app).post('/api/v1/auth/register').send(validPatient);

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  it('rejects invalid registration payload with 400 and field errors', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(Array.isArray(res.body.errors)).toBe(true);
    expect(res.body.errors.length).toBeGreaterThanOrEqual(3);
  });

  it('logs in a valid user and rejects wrong password with 401', async () => {
    await request(app).post('/api/v1/auth/register').send(validPatient);

    const okRes = await request(app).post('/api/v1/auth/login').send({
      email: validPatient.email,
      password: validPatient.password,
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.token).toBeTypeOf('string');

    const badRes = await request(app).post('/api/v1/auth/login').send({
      email: validPatient.email,
      password: 'WrongPassword!',
    });
    expect(badRes.status).toBe(401);
  });

  it('rejects disabled user login and /me access with 403', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(validPatient);
    const token = reg.body.data.token;

    await User.findByIdAndUpdate(reg.body.data.user._id, { isActive: false });

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: validPatient.email,
      password: validPatient.password,
    });
    expect(loginRes.status).toBe(403);

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(403);
  });

  it('returns current user on GET /auth/me and rejects missing/invalid token with 401', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(validPatient);
    const token = reg.body.data.token;

    const noAuth = await request(app).get('/api/v1/auth/me');
    expect(noAuth.status).toBe(401);

    const badAuth = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badAuth.status).toBe(401);

    const okAuth = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(okAuth.status).toBe(200);
    expect(okAuth.body.data.user.email).toBe('alice@example.com');
  });

  it('updates name/phone on PATCH /auth/me without allowing role escalation', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(validPatient);
    const token = reg.body.data.token;

    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Alice Updated', phone: '9999999999', role: 'ADMIN' });

    expect(res.status).toBe(200);
    expect(res.body.data.user.name).toBe('Alice Updated');
    expect(res.body.data.user.phone).toBe('9999999999');
    expect(res.body.data.user.role).toBe('PATIENT');
  });

  it('enforces RBAC via authorize middleware', async () => {
    const testApp = express();
    testApp.get('/admin-only', protect, authorize('ADMIN'), (_req, res) => {
      res.status(200).json({ success: true });
    });
    testApp.use(errorHandler);

    const reg = await request(app).post('/api/v1/auth/register').send(validPatient);
    const patientToken = reg.body.data.token;

    const forbidden = await request(testApp)
      .get('/admin-only')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(forbidden.status).toBe(403);

    await User.findByIdAndUpdate(reg.body.data.user._id, { role: 'ADMIN' });
    const allowed = await request(testApp)
      .get('/admin-only')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(allowed.status).toBe(200);
  });

  it('enforces partial unique index preventing duplicate CONFIRMED appointments per slot', async () => {
    const patientId = new mongoose.Types.ObjectId();
    const serviceId = new mongoose.Types.ObjectId();
    const slotId = new mongoose.Types.ObjectId();

    await Appointment.create({ slotId, serviceId, patientId, status: 'CANCELLED' });
    await Appointment.create({ slotId, serviceId, patientId, status: 'CONFIRMED' });

    await expect(
      Appointment.create({ slotId, serviceId, patientId, status: 'CONFIRMED' })
    ).rejects.toThrow();
  });
});
