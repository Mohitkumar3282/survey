import { AgentCurrentLocation, AgentLocation, AgentProfile, Attendance, Survey, User } from '../models/index.js';
import { env } from '../config/env.js';
import { ApiError, istDay, startOfDay, endOfDay } from '../utils/helpers.js';
import { fromPoint, toPoint, pathDistance } from '../utils/geo.js';
import { getSettings, notifyAdmins } from './common.js';
import { emitToAdmins, isConnected } from './realtime.js';
import { imageUrl } from './storageService.js';

const MIN_UPDATE_GAP_MS = 4000;

/**
 * Records a live fix for an on-duty agent. The agent id always comes from the authenticated user.
 * Fixes that are already old are refused so that they are never shown as current.
 */
export async function recordLocation(user, fix) {
  const settings = await getSettings();
  const session = await Attendance.findOne({ agent: user._id, dutyStatus: 'on' });
  if (!session) throw new ApiError(409, 'Start duty before sending your location', 'OFF_DUTY');

  const now = Date.now();
  const ageMs = Math.max(0, (fix.sentAt ?? now) - fix.timestamp);
  if (ageMs > settings.staleAfter * 1000) throw new ApiError(422, 'Location fix is too old', 'STALE_FIX');

  const current = await AgentCurrentLocation.findOne({ agent: user._id });
  if (current?.lastSeen && current.session?.equals(session._id) && now - current.lastSeen.getTime() < MIN_UPDATE_GAP_MS) {
    return { accepted: false, reason: 'THROTTLED', serverTime: now };
  }

  const point = toPoint(fix);
  const data = {
    session: session._id,
    location: point,
    accuracy: fix.accuracy,
    speed: fix.speed ?? undefined,
    heading: fix.heading ?? undefined,
    deviceTimestamp: new Date(fix.timestamp),
  };
  // History is written at the configured interval (with a second of tolerance for timer drift).
  const storeHistory = !current?.lastHistoryAt || !current.session?.equals(session._id)
    || now - current.lastHistoryAt.getTime() >= (settings.trackingInterval - 1) * 1000;
  if (storeHistory) await AgentLocation.create({ ...data, agent: user._id, serverTimestamp: new Date(now) });

  await AgentCurrentLocation.updateOne(
    { agent: user._id },
    { ...data, lastSeen: new Date(now - ageMs), dutyStatus: 'on', lossNotified: false, ...(storeHistory && { lastHistoryAt: new Date(now) }) },
    { upsert: true },
  );

  emitToAdmins('admin:location:update', {
    agentId: String(user._id), lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy, speed: fix.speed ?? null,
    heading: fix.heading ?? null, lastSeen: new Date(now - ageMs), dutyStatus: 'on', serverTime: now,
  });
  return { accepted: true, stored: storeHistory, serverTime: now };
}

async function addressFor(point) {
  if (!env.reverseGeocodeUrl || !point) return null;
  try {
    const url = env.reverseGeocodeUrl.replace('{lat}', point.lat.toFixed(5)).replace('{lng}', point.lng.toFixed(5));
    const res = await fetch(url, { signal: AbortSignal.timeout(3000), headers: { 'User-Agent': 'VyaparConnect' } });
    return res.ok ? (await res.json()).display_name || null : null;
  } catch {
    return null;
  }
}

export function freshness(current, settings, now = Date.now()) {
  if (!current || current.dutyStatus !== 'on') return 'off';
  if (!current.lastSeen) return 'lost';
  const age = (now - current.lastSeen.getTime()) / 1000;
  if (age > settings.staleAfter) return 'lost';
  return age > settings.gpsMaxAge || current.accuracy > settings.gpsMaxAccuracy ? 'delayed' : 'live';
}

export async function sessionDistance(filter, settings) {
  const points = await AgentLocation.find(filter).sort('serverTimestamp').select('location accuracy').lean();
  return pathDistance(points.map((p) => ({ ...fromPoint(p.location), accuracy: p.accuracy })), settings.gpsMaxAccuracy);
}

function presentCurrent(user, profile, current, settings) {
  return {
    agentId: String(user._id),
    code: profile?.agentId,
    name: user.name,
    photoUrl: imageUrl(user.profilePhoto),
    areas: (profile?.assignedAreas || []).map((a) => ({ _id: String(a._id), name: a.name })),
    dutyStatus: current?.dutyStatus || 'off',
    position: fromPoint(current?.location),
    accuracy: current?.accuracy ?? null,
    lastSeen: current?.lastSeen || null,
    state: freshness(current, settings),
    connected: isConnected(user._id),
  };
}

export async function liveAgents() {
  const settings = await getSettings();
  const [users, profiles, currents] = await Promise.all([
    User.find({ role: 'agent', status: 'active' }).populate('profilePhoto').lean(),
    AgentProfile.find().populate('assignedAreas', 'name').lean(),
    AgentCurrentLocation.find().lean(),
  ]);
  const by = (list, key) => new Map(list.map((x) => [String(x[key]), x]));
  const p = by(profiles, 'user');
  const c = by(currents, 'agent');
  return {
    agents: users.map((u) => presentCurrent(u, p.get(String(u._id)), c.get(String(u._id)), settings)),
    serverTime: Date.now(),
    thresholds: { maxAge: settings.gpsMaxAge, staleAfter: settings.staleAfter, maxAccuracy: settings.gpsMaxAccuracy },
  };
}

export async function currentAgent(agentId) {
  const settings = await getSettings();
  const user = await User.findOne({ _id: agentId, role: 'agent' }).populate('profilePhoto').lean();
  if (!user) throw new ApiError(404, 'Agent not found');
  const [profile, current] = await Promise.all([
    AgentProfile.findOne({ user: agentId }).populate('assignedAreas', 'name').lean(),
    AgentCurrentLocation.findOne({ agent: agentId }).lean(),
  ]);
  const today = { $gte: startOfDay(), $lte: endOfDay() };
  const data = presentCurrent(user, profile, current, settings);
  const [surveysToday, distance, address] = await Promise.all([
    Survey.countDocuments({ agent: agentId, submittedAt: today }),
    sessionDistance({ agent: agentId, serverTimestamp: today }, settings),
    addressFor(data.position),
  ]);
  return { ...data, surveysToday, distance, address };
}

export async function history(agentId, day = istDay()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new ApiError(400, 'date must be YYYY-MM-DD');
  const settings = await getSettings();
  const range = { $gte: startOfDay(day), $lte: endOfDay(day) };
  const [points, surveys] = await Promise.all([
    AgentLocation.find({ agent: agentId, serverTimestamp: range }).sort('serverTimestamp').limit(5000).lean(),
    Survey.find({ agent: agentId, submittedAt: range }).select('surveyId business.name location submittedAt status riskLevel').lean(),
  ]);
  const path = points.map((p) => ({ ...fromPoint(p.location), accuracy: p.accuracy, at: p.serverTimestamp, session: String(p.session) }));
  // Sum per duty session so that the gap between two shifts is not counted as travel.
  const sessions = Object.values(Object.groupBy(path, (p) => p.session));
  return {
    date: day,
    points: path,
    distance: sessions.reduce((sum, s) => sum + pathDistance(s, settings.gpsMaxAccuracy), 0),
    surveys: surveys.map((s) => ({
      _id: s._id, surveyId: s.surveyId, name: s.business?.name, position: fromPoint(s.location),
      submittedAt: s.submittedAt, status: s.status, riskLevel: s.riskLevel,
    })),
  };
}

/** Periodic job: tell admins once when an on-duty agent stops reporting. */
export async function detectLostAgents() {
  const settings = await getSettings();
  const lost = await AgentCurrentLocation.find({
    dutyStatus: 'on', lossNotified: false, lastSeen: { $lt: new Date(Date.now() - settings.staleAfter * 1000) },
  }).populate('agent', 'name');
  for (const item of lost) {
    item.lossNotified = true;
    await item.save();
    emitToAdmins('agent:offline', { agentId: String(item.agent._id), reason: 'stale' });
    await notifyAdmins({
      type: 'location_lost',
      title: 'Agent location lost',
      message: `${item.agent.name} has not sent a location for over ${settings.staleAfter} seconds.`,
      link: '/admin/tracking',
    });
  }
  return lost.length;
}
