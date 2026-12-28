import { Attendance, AgentCurrentLocation, AgentLocation } from '../models/index.js';
import { ApiError, istDay } from '../utils/helpers.js';
import { toPoint } from '../utils/geo.js';
import { getSettings } from './common.js';
import { emitToAdmins, emitToUser } from './realtime.js';

const MAX_SHIFT_MS = 16 * 3600000;

function assertFresh(fix, settings) {
  const age = ((fix.sentAt ?? Date.now()) - fix.timestamp) / 1000;
  if (age > settings.staleAfter) throw new ApiError(422, 'Your location is out of date. Get a fresh GPS fix and retry.', 'STALE_FIX');
}

export async function checkIn(user, fix) {
  const settings = await getSettings();
  assertFresh(fix, settings);
  if (await Attendance.exists({ agent: user._id, dutyStatus: 'on' })) throw new ApiError(409, 'You are already on duty', 'ALREADY_ON_DUTY');
  const now = new Date();
  const record = await Attendance.create({
    agent: user._id, date: istDay(now), checkIn: now, checkInLocation: toPoint(fix), checkInAccuracy: fix.accuracy,
  });
  const data = {
    session: record._id, location: toPoint(fix), accuracy: fix.accuracy, deviceTimestamp: new Date(fix.timestamp),
  };
  await AgentLocation.create({ ...data, agent: user._id, serverTimestamp: now });
  await AgentCurrentLocation.updateOne(
    { agent: user._id },
    { ...data, lastSeen: now, lastHistoryAt: now, dutyStatus: 'on', lossNotified: false },
    { upsert: true },
  );
  const event = { agentId: String(user._id), name: user.name, lat: fix.lat, lng: fix.lng, at: now };
  emitToAdmins('agent:duty:start', event);
  emitToUser(String(user._id), 'agent:duty:start', event);
  return record;
}

async function close(record, at, extra = {}) {
  record.set({
    checkOut: at,
    workingMinutes: Math.max(0, Math.round((at - record.checkIn) / 60000)),
    dutyStatus: 'off',
    ...extra,
  });
  await record.save();
  await AgentCurrentLocation.updateOne({ agent: record.agent }, { dutyStatus: 'off', lossNotified: false });
  const event = { agentId: String(record.agent), at };
  emitToAdmins('agent:duty:end', event);
  emitToUser(event.agentId, 'agent:duty:end', event);
  return record;
}

/** A location is recorded when available, but a missing GPS signal never traps an agent on duty. */
export async function checkOut(userId, fix) {
  const record = await Attendance.findOne({ agent: userId, dutyStatus: 'on' });
  if (!record) throw new ApiError(409, 'You are not on duty', 'OFF_DUTY');
  return close(record, new Date(), fix ? { checkOutLocation: toPoint(fix), checkOutAccuracy: fix.accuracy } : {});
}

export async function closeAbandonedSessions() {
  const open = await Attendance.find({ dutyStatus: 'on', checkIn: { $lt: new Date(Date.now() - MAX_SHIFT_MS) } });
  for (const record of open) {
    const current = await AgentCurrentLocation.findOne({ agent: record.agent });
    const end = current?.lastSeen > record.checkIn ? current.lastSeen : record.checkIn;
    await close(record, end, { autoClosed: true });
  }
  return open.length;
}
