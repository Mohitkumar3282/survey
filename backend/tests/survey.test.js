import { startHarness, login, bearer, onboardAgent, fix, surveyPayload, submitBody, uploadPhoto, ADMIN, CENTER } from './helpers.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { haversine, isInsideArea, pointInRing } from '../src/utils/geo.js';

const FAR = { lat: 22.80, lng: 75.95 };

describe('geo utilities', () => {
  it('computes Haversine distance', () => {
    assert.ok(Math.abs(haversine({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }) - 111195) < 50);
  });
  it('checks radius and polygon geofences', () => {
    const area = { center: { coordinates: [CENTER.lng, CENTER.lat] }, radius: 500 };
    assert.equal(isInsideArea(CENTER, area), true);
    assert.equal(isInsideArea(FAR, area), false);
    assert.equal(pointInRing({ lat: 1, lng: 1 }, [[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]), true);
    assert.equal(pointInRing({ lat: 3, lng: 1 }, [[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]), false);
  });
});

describe('admin to agent survey workflow', () => {
  let h, admin, agent, other, survey;
  const post = (token, url, body) => h.api().post(url).set(bearer(token)).send(body);
  const verify = (id, body) => h.api().patch(`/api/v1/surveys/${id}/verify`).set(bearer(admin.token)).send(body);
  const create = async (session, overrides) => (await post(session.token, '/api/v1/surveys', await surveyPayload(h, session.token, overrides))).body.data;
  const submit = (session, id, point) => post(session.token, `/api/v1/surveys/${id}/submit`, submitBody(point));

  before(async () => {
    h = await startHarness();
    admin = await login(h, ADMIN.email, ADMIN.password);
    await h.api().patch('/api/v1/settings').set(bearer(admin.token)).send({ minSurveyInterval: 0 }).expect(200);
    agent = await onboardAgent(h, admin.token, 1);
    other = await onboardAgent(h, admin.token, 2);
    await post(agent.token, '/api/v1/attendance/check-in', fix()).expect(201);
  });
  after(() => h.stop());

  it('rejects uploads that are not images', async () => {
    const res = await h.api().post('/api/v1/uploads').set(bearer(agent.token)).attach('image', Buffer.from('<script>alert(1)</script>'), 'x.png');
    assert.equal(res.status, 400);
  });

  it('creates a draft once however often the request is retried', async () => {
    const payload = await surveyPayload(h, agent.token, { clientRequestId: 'retry-key-0001' });
    const first = await post(agent.token, '/api/v1/surveys', payload);
    const second = await post(agent.token, '/api/v1/surveys', payload);
    assert.equal(first.status, 201);
    assert.equal(second.status, 200);
    assert.equal(first.body.data._id, second.body.data._id);
    assert.match(first.body.data.surveyId, /^VC-\d{4}-\d{6}$/);
    survey = first.body.data;
  });

  it('refuses incomplete surveys and submissions without GPS', async () => {
    const partial = await post(agent.token, '/api/v1/surveys', { clientRequestId: 'partial-0001', business: { name: 'Half' } });
    const res = await submit(agent, partial.body.data._id);
    assert.equal(res.body.error.code, 'INCOMPLETE');
    const noGps = await post(agent.token, `/api/v1/surveys/${survey._id}/submit`, {});
    assert.equal(noGps.body.error.code, 'GPS_REQUIRED');
    const old = submitBody();
    old.location.capturedAt = new Date(Date.now() - 3600000).toISOString();
    assert.equal((await post(agent.token, `/api/v1/surveys/${survey._id}/submit`, old)).body.error.code, 'STALE_FIX');
  });

  it('enforces photo consent and drops unauthorised supplier contacts', async () => {
    const payload = await surveyPayload(h, agent.token, { mobile: '9876500055', name: 'Consent Check' });
    const photo = await uploadPhoto(h, agent.token);
    payload.photos.push({ upload: photo._id, type: 'owner' });
    payload.suppliers = [{ businessName: 'A', contact: '9876543210' }, { businessName: 'B', contact: '9876543211', contactAuthorized: true }];
    const draft = (await post(agent.token, '/api/v1/surveys', payload)).body.data;
    assert.equal(draft.suppliers[0].contact, undefined);
    assert.equal(draft.suppliers[1].contact, '9876543211');
    const res = await submit(agent, draft._id);
    assert.equal(res.body.error.code, 'INCOMPLETE');
    assert.match(res.body.error.message, /owner photograph/);
    await h.api().delete(`/api/v1/surveys/${draft._id}`).set(bearer(agent.token)).expect(200);
  });

  it('submits a clean survey as verified and low risk; a retry is harmless', async () => {
    const res = await submit(agent, survey._id);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.status, 'pending_verification');
    assert.equal(res.body.data.verification.gpsStatus, 'verified');
    assert.equal(res.body.data.verification.insideArea, true);
    assert.equal(res.body.data.riskLevel, 'low', JSON.stringify(res.body.data.fraudFlags));
    assert.equal((await submit(agent, survey._id)).status, 200);
    assert.equal((await h.api().patch(`/api/v1/surveys/${survey._id}`).set(bearer(agent.token)).send({ agentRemarks: 'x' })).status, 409);
  });

  it('flags far-away, duplicate and reused-photo submissions for review', async () => {
    const suspicious = await create(agent, { point: FAR, salt: 'same-photo' });
    await create(agent, { salt: 'same-photo', mobile: '9876500009', name: 'Other' }).then((s) => submit(agent, s._id));
    const res = await submit(agent, suspicious._id, FAR);
    const codes = res.body.data.fraudFlags.map((f) => f.code);
    for (const code of ['OUTSIDE_AREA', 'TRACK_MISMATCH', 'DUPLICATE_MOBILE', 'DUPLICATE_PHOTO']) assert.ok(codes.includes(code), `${code} in ${codes}`);
    assert.equal(res.body.data.riskLevel, 'high');
    assert.equal(res.body.data.verification.gpsStatus, 'failed');
  });

  it('never exposes another agent\'s survey or photos', async () => {
    assert.equal((await h.api().get(`/api/v1/surveys/${survey._id}`).set(bearer(other.token))).status, 404);
    assert.equal((await submit(other, survey._id)).status, 404);
    assert.equal((await h.api().get('/api/v1/surveys/my').set(bearer(other.token))).body.meta.total, 0);
    const photo = await uploadPhoto(h, agent.token);
    const stolen = await post(other.token, '/api/v1/surveys', { clientRequestId: 'steal-photo-1', photos: [{ upload: photo._id, type: 'front' }] });
    assert.equal(stolen.status, 400);
    assert.equal((await h.api().get(photo.url)).status, 200);
    assert.equal((await h.api().get(photo.url.replace(/sig=.*/, 'sig=bad'))).status, 403);
  });

  it('supports correction, approval and rejection with an audit trail', async () => {
    assert.equal((await verify(survey._id, { action: 'request_correction' })).status, 422);
    await verify(survey._id, { action: 'request_correction', reason: 'Add shop number' }).expect(200);
    await h.api().patch(`/api/v1/surveys/${survey._id}`).set(bearer(agent.token)).send({ address: { ...survey.address, shopNumber: '12' } }).expect(200);
    await submit(agent, survey._id).expect(200);
    const approved = await verify(survey._id, { action: 'approve' });
    assert.equal(approved.body.data.status, 'approved');
    assert.equal((await verify(survey._id, { action: 'reject', reason: 'x' })).status, 409);
    const history = await h.api().get(`/api/v1/surveys/${survey._id}/history`).set(bearer(admin.token));
    assert.ok(history.body.data.some((e) => e.action === 'Correction requested'));
    const logs = await h.api().get('/api/v1/audit-logs').set(bearer(admin.token));
    assert.ok(logs.body.data.some((l) => l.action === 'survey.approve'));

    const second = await create(agent, { mobile: '9876500077', name: 'Gupta Store' });
    await submit(agent, second._id);
    assert.equal((await verify(second._id, { action: 'reject', reason: 'Fake' })).body.data.status, 'rejected');
  });

  it('lists approved records in the directory and notifies the agent', async () => {
    const directory = await h.api().get('/api/v1/surveys/directory').set(bearer(admin.token));
    assert.equal(directory.body.meta.total, 1);
    assert.equal(directory.body.data[0].business.name, 'Sharma Kirana');
    const inbox = await h.api().get('/api/v1/notifications').set(bearer(agent.token));
    assert.ok(inbox.body.data.some((n) => n.type === 'survey_approved'));
    assert.ok(inbox.body.meta.unread > 0);
    assert.equal((await h.api().get('/api/v1/surveys/duplicates').set(bearer(admin.token))).status, 200);
  });

  it('builds dashboards and reports from stored data and exports them', async () => {
    const dashboard = (await h.api().get('/api/v1/dashboard/admin').set(bearer(admin.token))).body.data;
    assert.equal(dashboard.stats.totalAgents, 2);
    assert.equal(dashboard.stats.approved, 1);
    assert.equal(dashboard.stats.totalSurveys, 4);
    const mine = (await h.api().get('/api/v1/dashboard/agent').set(bearer(agent.token))).body.data;
    assert.equal(mine.completed, 4);
    assert.equal(mine.remaining, 1);
    const report = (await h.api().get(`/api/v1/reports/surveys?agent=${agent.agent._id}`).set(bearer(admin.token))).body.data;
    assert.equal(report.summary.total, 4);
    assert.ok(report.suppliers.length);
    for (const url of ['/api/v1/reports/agents', '/api/v1/reports/attendance']) await h.api().get(url).set(bearer(admin.token)).expect(200);
    for (const type of ['surveys', 'businesses', 'suspicious', 'suppliers', 'agents', 'attendance']) {
      const csv = await h.api().get(`/api/v1/reports/export?type=${type}&format=csv`).set(bearer(admin.token));
      assert.equal(csv.status, 200, type);
    }
    const csv = await h.api().get('/api/v1/reports/export?type=surveys').set(bearer(admin.token));
    assert.match(csv.text, /Sharma Kirana/);
    assert.ok(!csv.text.includes('9876500001'), 'mobile numbers are masked by default');
    const xlsx = await h.api().get('/api/v1/reports/export?type=surveys&format=xlsx').set(bearer(admin.token));
    assert.match(xlsx.headers['content-type'], /spreadsheetml/);
  });

  it('removes personal data on an authorised request', async () => {
    await h.api().delete(`/api/v1/surveys/${survey._id}`).set(bearer(agent.token)).expect(403);
    await h.api().delete(`/api/v1/surveys/${survey._id}`).set(bearer(admin.token)).send({ reason: 'Owner request' }).expect(200);
    const res = await h.api().get(`/api/v1/surveys/${survey._id}`).set(bearer(admin.token));
    assert.equal(res.body.data.owner.name, 'Removed');
    assert.equal(res.body.data.photos.length, 0);
  });
});
