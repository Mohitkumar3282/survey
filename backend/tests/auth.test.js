import { startHarness, login, bearer, onboardAgent, fix, ADMIN, TEMP, NEW } from './helpers.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

describe('authentication and authorisation', () => {
  let h, admin, agent;
  before(async () => {
    h = await startHarness();
    admin = await login(h, ADMIN.email, ADMIN.password);
    agent = await onboardAgent(h, admin.token, 1);
  });
  after(() => h.stop());

  it('logs the admin in with an HTTP-only refresh cookie and never returns the hash', () => {
    assert.equal(admin.res.status, 200);
    assert.match(admin.cookie, /HttpOnly/);
    assert.ok(!JSON.stringify(admin.res.body).includes('passwordHash'));
  });

  it('rejects a wrong password and operator injection', async () => {
    assert.equal((await login(h, ADMIN.email, 'nope')).res.status, 401);
    const res = await h.api().post('/api/v1/auth/login').send({ email: { $ne: null }, password: 'x' });
    assert.equal(res.status, 400);
  });

  it('has no public registration', async () => {
    assert.equal((await h.api().post('/api/v1/auth/register').send({})).status, 404);
  });

  it('forces a password change on first login', async () => {
    await h.api().post('/api/v1/agents').set(bearer(admin.token)).send({
      name: 'New Agent', email: 'new@test.in', phone: '9876543299', temporaryPassword: TEMP, dailyTarget: 1, monthlyTarget: 1,
    }).expect(201);
    const session = await login(h, 'new@test.in', TEMP);
    assert.equal(session.user.mustChangePassword, true);
    const blocked = await h.api().get('/api/v1/dashboard/agent').set(bearer(session.token));
    assert.equal(blocked.body.error.code, 'PASSWORD_CHANGE_REQUIRED');
  });

  it('generates agent ids and keeps agents out of admin endpoints', async () => {
    assert.match(agent.agent.agentId, /^VCA-\d{4}$/);
    for (const url of ['/api/v1/agents', '/api/v1/surveys', '/api/v1/dashboard/admin', '/api/v1/locations/live', '/api/v1/reports/surveys', '/api/v1/settings']) {
      assert.equal((await h.api().get(url).set(bearer(agent.token))).status, 403, url);
    }
    assert.equal((await h.api().get('/api/v1/agents')).status, 401);
  });

  it('rotates refresh tokens, revokes on reuse and requires the CSRF header', async () => {
    const session = await login(h, ADMIN.email, ADMIN.password);
    const refresh = (cookie) => h.api().post('/api/v1/auth/refresh').set('Cookie', cookie).set('X-Requested-With', 'VyaparConnect');
    assert.equal((await h.api().post('/api/v1/auth/refresh').set('Cookie', session.cookie)).status, 403);
    const rotated = await refresh(session.cookie);
    assert.equal(rotated.status, 200);
    assert.notEqual(rotated.headers['set-cookie'][0], session.cookie);
    const { RefreshSession } = await import('../src/models/index.js');
    await RefreshSession.updateMany({ rotatedAt: { $ne: null } }, { rotatedAt: new Date(Date.now() - 60000) });
    assert.equal((await refresh(session.cookie)).body.error.code, 'TOKEN_REUSE');
    assert.equal((await refresh(rotated.headers['set-cookie'][0])).status, 401);
  });

  it('ends sessions on logout', async () => {
    const session = await login(h, ADMIN.email, ADMIN.password);
    await h.api().post('/api/v1/auth/logout').set('Cookie', session.cookie).set('X-Requested-With', 'VyaparConnect').expect(200);
    assert.equal((await h.api().get('/api/v1/auth/me').set(bearer(session.token))).status, 401);
  });

  it('resets passwords and ends the old session', async () => {
    const other = await onboardAgent(h, admin.token, 2);
    await h.api().patch(`/api/v1/agents/${other.agent._id}/reset-password`).set(bearer(admin.token)).send({ temporaryPassword: 'ResetPass123' }).expect(200);
    assert.equal((await h.api().get('/api/v1/auth/me').set(bearer(other.token))).status, 401);
    assert.equal((await login(h, other.email, NEW)).res.status, 401);
    assert.equal((await login(h, other.email, 'ResetPass123')).res.status, 200);
  });

  it('blocks a deactivated agent at once, including existing sessions, and closes duty', async () => {
    await h.api().post('/api/v1/attendance/check-in').set(bearer(agent.token)).send(fix()).expect(201);
    await h.api().patch(`/api/v1/agents/${agent.agent._id}/status`).set(bearer(admin.token)).send({ status: 'inactive' }).expect(200);
    assert.equal((await h.api().get('/api/v1/auth/me').set(bearer(agent.token))).status, 401);
    assert.equal((await login(h, agent.email, NEW)).res.status, 403);
    const records = await h.api().get(`/api/v1/attendance?agent=${agent.agent._id}`).set(bearer(admin.token));
    assert.equal(records.body.data[0].dutyStatus, 'off');
  });

  it('locks an account after repeated failures', async () => {
    const other = await onboardAgent(h, admin.token, 3);
    for (let i = 0; i < 5; i++) await login(h, other.email, 'wrong');
    assert.equal((await login(h, other.email, NEW)).res.status, 429);
  });
});
