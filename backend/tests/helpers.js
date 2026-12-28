import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

process.env.NODE_ENV = 'test';
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `vc-test-${randomUUID()}`);

const { MongoMemoryServer } = await import('mongodb-memory-server');
const { default: request } = await import('supertest');
const { connectDb, disconnectDb } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { createSocketServer } = await import('../src/sockets/index.js');
const { User } = await import('../src/models/index.js');
const { hashPassword } = await import('../src/services/authService.js');

export const ADMIN = { email: 'admin@test.in', password: 'AdminPass123' };
export const TEMP = 'TempPass123';
export const NEW = 'AgentPass123';
export const CENTER = { lat: 22.7196, lng: 75.8577 };

export async function startHarness() {
  const mongo = await MongoMemoryServer.create();
  await connectDb(mongo.getUri('vc_test'));
  const app = createApp();
  const server = http.createServer(app);
  const io = createSocketServer(server);
  await new Promise((r) => server.listen(0, r));
  await User.create({ name: 'Admin', email: ADMIN.email, role: 'admin', passwordHash: await hashPassword(ADMIN.password) });
  return {
    app,
    api: () => request(app),
    url: `http://localhost:${server.address().port}`,
    async stop() {
      io.close();
      server.close();
      await disconnectDb();
      await mongo.stop();
    },
  };
}

export async function login(h, email, password) {
  const res = await h.api().post('/api/v1/auth/login').send({ email, password });
  return { res, token: res.body.data?.accessToken, user: res.body.data?.user, cookie: res.headers['set-cookie']?.[0] };
}

export const bearer = (token) => ({ Authorization: `Bearer ${token}` });

export const fix = (point = CENTER, extra = {}) => ({ ...point, accuracy: 10, timestamp: Date.now(), sentAt: Date.now(), ...extra });

/** Admin creates an area and an agent; the agent sets a permanent password. */
export async function onboardAgent(h, adminToken, n = 1) {
  const area = (await h.api().post('/api/v1/areas').set(bearer(adminToken)).send({
    name: `Rajwada ${n}`, city: 'Indore', state: 'Madhya Pradesh', centerLat: CENTER.lat, centerLng: CENTER.lng, radius: 1000, monthlyTarget: 100,
  })).body.data;
  const email = `agent${n}@test.in`;
  const created = await h.api().post('/api/v1/agents').set(bearer(adminToken)).send({
    name: `Agent ${n}`, email, phone: `98765432${String(n).padStart(2, '0')}`, temporaryPassword: TEMP,
    dailyTarget: 5, monthlyTarget: 100, assignedAreas: [area._id],
  });
  const first = await login(h, email, TEMP);
  await h.api().patch('/api/v1/auth/change-password').set(bearer(first.token)).send({ currentPassword: TEMP, newPassword: NEW });
  const session = await login(h, email, NEW);
  return { area, email, agent: created.body.data, ...session };
}

export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

export async function uploadPhoto(h, token, salt = randomUUID()) {
  const res = await h.api().post('/api/v1/uploads').set(bearer(token))
    .attach('image', Buffer.concat([PNG, Buffer.from(salt)]), 'shop.png');
  return res.body.data;
}

export async function surveyPayload(h, token, overrides = {}) {
  const photo = await uploadPhoto(h, token, overrides.salt);
  const now = Date.now();
  return {
    clientRequestId: overrides.clientRequestId || randomUUID(),
    owner: { name: 'Ramesh Sharma', mobile: overrides.mobile || '9876500001' },
    business: { name: overrides.name || 'Sharma Kirana', category: 'Grocery', types: ['Retailer'] },
    address: { city: 'Indore', district: 'Indore', state: 'Madhya Pradesh', pinCode: '452002', fullAddress: '12 Rajwada Road, Indore' },
    products: [{ name: 'Rice' }],
    suppliers: [{ businessName: 'Malwa Traders', city: 'Indore', sourceType: 'Wholesale market' }],
    photos: [{ upload: photo._id, type: 'front' }],
    gps: { business: { ...(overrides.point || CENTER), accuracy: 10, capturedAt: new Date(now).toISOString() } },
    startedAt: new Date(now - 300000).toISOString(),
    completedAt: new Date(now).toISOString(),
    consent: { given: true },
  };
}

export const submitBody = (point = CENTER) => ({
  location: { ...point, accuracy: 10, capturedAt: new Date().toISOString() },
  sentAt: new Date().toISOString(),
});
