import { startHarness, login, bearer, onboardAgent, fix, ADMIN, CENTER } from './helpers.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';

const connect = (url, token) => new Promise((resolve, reject) => {
  const socket = io(url, { auth: { token }, transports: ['websocket'], reconnection: false });
  socket.once('connect', () => resolve(socket));
  socket.once('connect_error', reject);
});
const next = (socket, event) => new Promise((resolve) => socket.once(event, resolve));
const send = (socket, event, payload) => socket.timeout(5000).emitWithAck(event, payload);

describe('attendance and live tracking', () => {
  let h, admin, agent, adminSocket, agentSocket;
  before(async () => {
    h = await startHarness();
    admin = await login(h, ADMIN.email, ADMIN.password);
    agent = await onboardAgent(h, admin.token, 1);
    adminSocket = await connect(h.url, admin.token);
    agentSocket = await connect(h.url, agent.token);
  });
  after(async () => {
    adminSocket.close();
    agentSocket.close();
    await h.stop();
  });

  it('refuses sockets without a valid token', async () => {
    await assert.rejects(connect(h.url, 'garbage'));
    await assert.rejects(connect(h.url, undefined));
  });

  it('refuses location updates while off duty', async () => {
    const res = await send(agentSocket, 'agent:location:update', fix());
    assert.equal(res.ok, false);
    assert.equal(res.code, 'OFF_DUTY');
  });

  it('checks in once', async () => {
    const event = next(adminSocket, 'agent:duty:start');
    await h.api().post('/api/v1/attendance/check-in').set(bearer(agent.token)).send(fix()).expect(201);
    assert.equal((await event).agentId, agent.agent._id);
    await h.api().post('/api/v1/attendance/check-in').set(bearer(agent.token)).send(fix()).expect(409);
  });

  it('broadcasts updates to admins using the authenticated identity', async () => {
    const { AgentCurrentLocation } = await import('../src/models/index.js');
    await AgentCurrentLocation.updateOne({}, { lastSeen: new Date(Date.now() - 20000), lastHistoryAt: new Date(Date.now() - 20000) });
    const update = next(adminSocket, 'admin:location:update');
    const res = await send(agentSocket, 'agent:location:update', { ...fix({ lat: CENTER.lat + 0.001, lng: CENTER.lng }), agentId: 'someone-else' });
    assert.equal(res.ok, true);
    assert.equal(res.stored, true);
    assert.equal((await update).agentId, agent.agent._id);
    assert.equal((await send(agentSocket, 'agent:location:update', { lat: 500 })).ok, false);
  });

  it('never accepts an old fix as current', async () => {
    const res = await send(agentSocket, 'agent:location:update', fix(CENTER, { timestamp: Date.now() - 600000 }));
    assert.equal(res.code, 'STALE_FIX');
  });

  it('reports live, then stale, state with history and distance', async () => {
    const live = (await h.api().get('/api/v1/locations/live').set(bearer(admin.token))).body.data.agents[0];
    assert.equal(live.state, 'live');
    const { AgentCurrentLocation } = await import('../src/models/index.js');
    await AgentCurrentLocation.updateOne({}, { lastSeen: new Date(Date.now() - 600000) });
    const current = (await h.api().get(`/api/v1/locations/${agent.agent._id}/current`).set(bearer(admin.token))).body.data;
    assert.equal(current.state, 'lost');
    const history = (await h.api().get(`/api/v1/locations/${agent.agent._id}/history`).set(bearer(admin.token))).body.data;
    assert.equal(history.points.length, 2);
    assert.ok(history.distance > 90 && history.distance < 130, String(history.distance));
  });

  it('checks out, records duration and shows the agent off duty', async () => {
    await h.api().post('/api/v1/attendance/check-out').set(bearer(agent.token)).send(fix()).expect(200);
    const mine = (await h.api().get('/api/v1/attendance/my').set(bearer(agent.token))).body.data[0];
    assert.equal(mine.dutyStatus, 'off');
    assert.ok(mine.checkOutLocation);
    const live = (await h.api().get('/api/v1/locations/live').set(bearer(admin.token))).body.data.agents[0];
    assert.equal(live.state, 'off');
  });
});
