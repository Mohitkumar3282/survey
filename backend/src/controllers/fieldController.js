/** Location tracking, attendance and area endpoints. */
import { AgentCurrentLocation, AgentProfile, Area, Attendance } from '../models/index.js';
import * as locations from '../services/locationService.js';
import * as attendance from '../services/attendanceService.js';
import * as areas from '../services/areaService.js';
import { audit, getSettings } from '../services/common.js';
import { ApiError, ok, pageMeta, paging, istDay, escapeRegex } from '../utils/helpers.js';
import { fromPoint } from '../utils/geo.js';

// ---------- Locations ----------
export async function updateLocation(req, res) {
  ok(res, await locations.recordLocation(req.user, req.body));
}

export async function live(_req, res) {
  ok(res, await locations.liveAgents());
}

export async function current(req, res) {
  ok(res, await locations.currentAgent(req.params.agentId));
}

export async function locationHistory(req, res) {
  ok(res, await locations.history(req.params.agentId, req.query.date || istDay()));
}

/** Lets the agent app know the server's tracking configuration. */
export async function trackingConfig(req, res) {
  const s = await getSettings();
  const row = await AgentCurrentLocation.findOne({ agent: req.user._id }).lean();
  ok(res, {
    trackingInterval: s.trackingInterval, maxAccuracy: s.gpsMaxAccuracy, maxAge: s.gpsMaxAge,
    onDuty: row?.dutyStatus === 'on', lastSeen: row?.lastSeen || null,
  });
}

// ---------- Attendance ----------
const presentAttendance = (a) => ({
  ...a,
  checkInLocation: fromPoint(a.checkInLocation),
  checkOutLocation: fromPoint(a.checkOutLocation),
});

export async function checkIn(req, res) {
  const record = await attendance.checkIn(req.user, req.body);
  ok(res, presentAttendance(record.toObject()), undefined, 201);
}

export async function checkOut(req, res) {
  const fix = req.body?.lat != null ? req.body : null;
  const record = await attendance.checkOut(req.user._id, fix);
  ok(res, presentAttendance(record.toObject()));
}

async function listAttendance(req, res, filter) {
  const { page, limit, skip } = paging(req.query);
  const { date, month, from, to } = req.query;
  if (date) filter.date = date;
  else if (month) filter.date = new RegExp(`^${escapeRegex(month.slice(0, 7))}`);
  else if (from || to) filter.date = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
  const [items, total] = await Promise.all([
    Attendance.find(filter).sort('-checkIn').skip(skip).limit(limit).populate('agent', 'name').lean(),
    Attendance.countDocuments(filter),
  ]);
  ok(res, items.map(presentAttendance), pageMeta(page, limit, total));
}

export async function allAttendance(req, res) {
  await listAttendance(req, res, req.query.agent ? { agent: req.query.agent } : {});
}

export async function myAttendance(req, res) {
  await listAttendance(req, res, { agent: req.user._id });
}

// ---------- Areas ----------
export async function createArea(req, res) {
  ok(res, await areas.createArea(req.body, req), undefined, 201);
}

export async function listAreas(req, res) {
  const { page, limit, skip, sort } = paging(req.query, '-createdAt', ['createdAt', 'name', 'city', 'priority']);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) {
    const re = new RegExp(escapeRegex(req.query.search.slice(0, 80)), 'i');
    filter.$or = [{ name: re }, { city: re }, { market: re }, { areaId: re }];
  }
  const [docs, total] = await Promise.all([
    Area.find(filter).sort(sort).skip(skip).limit(limit).populate('assignedAgents', 'name'),
    Area.countDocuments(filter),
  ]);
  ok(res, await areas.withProgress(docs), pageMeta(page, limit, total));
}

export async function myAreas(req, res) {
  const profile = await AgentProfile.findOne({ user: req.user._id });
  const docs = await Area.find({ _id: { $in: profile?.assignedAreas || [] } }).select('-assignedAgents');
  ok(res, await areas.withProgress(docs));
}

export async function getArea(req, res) {
  const area = await Area.findById(req.params.id);
  const allowed = area && (req.user.role === 'admin' || area.assignedAgents.some((a) => a.equals(req.user._id)));
  if (!allowed) throw new ApiError(404, 'Area not found', 'NOT_FOUND');
  if (req.user.role === 'admin') await area.populate('assignedAgents', 'name');
  else area.assignedAgents = [];
  ok(res, (await areas.withProgress([area]))[0]);
}

export async function updateArea(req, res) {
  ok(res, await areas.updateArea(req.params.id, req.body, req));
}

export async function assignArea(req, res) {
  await areas.assignAgents(req.params.id, req.body.agentIds, req);
  ok(res, { assigned: req.body.agentIds.length });
}

export async function deleteArea(req, res) {
  const area = await Area.findById(req.params.id);
  if (!area) throw new ApiError(404, 'Area not found', 'NOT_FOUND');
  area.status = 'inactive';
  await area.save();
  await audit(req, 'area.deactivate', 'Area', area._id, area.name);
  ok(res, { status: area.status });
}
