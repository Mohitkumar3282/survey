import { AgentProfile, Area, Survey, User } from '../models/index.js';
import { ApiError, startOfDay, endOfDay, startOfMonth } from '../utils/helpers.js';
import { fromPoint, toPoint } from '../utils/geo.js';
import { audit, nextSequence, notify } from './common.js';

/** Adds survey progress to each area. */
export async function withProgress(areas) {
  const stats = await Survey.aggregate([
    { $match: { area: { $in: areas.map((a) => a._id) }, submittedAt: { $ne: null } } },
    { $group: {
      _id: '$area',
      total: { $sum: 1 },
      approved: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } },
      today: { $sum: { $cond: [{ $and: [{ $gte: ['$submittedAt', startOfDay()] }, { $lte: ['$submittedAt', endOfDay()] }] }, 1, 0] } },
      month: { $sum: { $cond: [{ $gte: ['$submittedAt', startOfMonth()] }, 1, 0] } },
    } },
  ]);
  const byId = new Map(stats.map((s) => [String(s._id), s]));
  return areas.map((a) => {
    const data = a.toObject ? a.toObject() : a;
    const p = byId.get(String(a._id)) || {};
    return {
      ...data,
      center: fromPoint(data.center),
      polygon: data.boundary?.coordinates?.[0]?.slice(0, -1).map(([lng, lat]) => [lat, lng]) || [],
      boundary: undefined,
      progress: {
        total: p.total || 0, approved: p.approved || 0, today: p.today || 0, month: p.month || 0,
        completion: data.monthlyTarget ? Math.min(100, Math.round(((p.month || 0) / data.monthlyTarget) * 100)) : null,
      },
    };
  });
}

function toDocument(input) {
  const { centerLat, centerLng, polygon, assignedAgents: _a, startDate, endDate, ...data } = input;
  if (centerLat != null && centerLng != null) data.center = toPoint({ lat: centerLat, lng: centerLng });
  if (startDate !== undefined) data.startDate = startDate || null;
  if (endDate !== undefined) data.endDate = endDate || null;
  if (startDate && endDate && endDate < startDate) throw new ApiError(422, 'End date must be after the start date');
  if (polygon !== undefined) {
    if (polygon.length) {
      const ring = polygon.map(([lat, lng]) => [lng, lat]);
      if (String(ring[0]) !== String(ring.at(-1))) ring.push(ring[0]);
      data.boundary = { type: 'Polygon', coordinates: [ring] };
    } else data.boundary = undefined;
  }
  return data;
}

export async function assignAgents(areaId, agentIds, req) {
  const area = await Area.findById(areaId);
  if (!area) throw new ApiError(404, 'Area not found', 'NOT_FOUND');
  const count = await User.countDocuments({ _id: { $in: agentIds }, role: 'agent', status: 'active' });
  if (count !== new Set(agentIds).size) throw new ApiError(400, 'Only active agents can be assigned');
  const before = new Set(area.assignedAgents.map(String));
  area.assignedAgents = agentIds;
  await area.save();
  await AgentProfile.updateMany({ assignedAreas: areaId, user: { $nin: agentIds } }, { $pull: { assignedAreas: areaId } });
  await AgentProfile.updateMany({ user: { $in: agentIds } }, { $addToSet: { assignedAreas: areaId } });
  const added = agentIds.filter((id) => !before.has(id));
  if (added.length) {
    await notify(added, { type: 'area_assigned', title: 'New area assigned', message: area.name, link: '/agent/areas' });
  }
  await audit(req, 'area.assign', 'Area', areaId, `${agentIds.length} agent(s) assigned to ${area.name}`);
}

const reload = async (id) => (await withProgress([await Area.findById(id).populate('assignedAgents', 'name')]))[0];

async function save(area) {
  try {
    await area.save();
  } catch (err) {
    // MongoDB rejects self-intersecting polygons when building the 2dsphere index entry.
    if (err.code === 16755 || /loop|geo keys/i.test(err.message)) throw new ApiError(422, 'The polygon boundary is invalid. Its edges must not cross.');
    throw err;
  }
}

export async function createArea(input, req) {
  const area = new Area({ ...toDocument(input), areaId: `VCR-${String(await nextSequence('area')).padStart(4, '0')}` });
  await save(area);
  if (input.assignedAgents?.length) await assignAgents(String(area._id), input.assignedAgents, req);
  await audit(req, 'area.create', 'Area', area._id, area.name);
  return reload(area._id);
}

export async function updateArea(id, input, req) {
  const area = await Area.findById(id);
  if (!area) throw new ApiError(404, 'Area not found', 'NOT_FOUND');
  // zod fills defaults even on partial schemas, so only apply keys the client actually sent.
  const sent = Object.fromEntries(Object.entries(input).filter(([k]) => k in req.rawBody));
  area.set(toDocument(sent));
  await save(area);
  if (sent.assignedAgents) await assignAgents(id, sent.assignedAgents, req);
  await audit(req, 'area.update', 'Area', id, area.name);
  return reload(id);
}
