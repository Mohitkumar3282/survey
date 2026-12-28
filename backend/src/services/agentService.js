import { AgentCurrentLocation, AgentProfile, Area, Attendance, Survey, Upload, User } from '../models/index.js';
import { ApiError, escapeRegex, startOfDay, endOfDay, startOfMonth, istDay } from '../utils/helpers.js';
import { audit, nextSequence, notify } from './common.js';
import { hashPassword, revokeAllSessions } from './authService.js';
import { checkOut } from './attendanceService.js';
import { connectedIds, disconnectUser } from './realtime.js';
import { imageUrl } from './storageService.js';

const PROFILE_FIELDS = ['alternatePhone', 'address', 'city', 'state', 'pinCode', 'dailyTarget', 'monthlyTarget', 'joiningDate'];
const pick = (source, keys) => Object.fromEntries(keys.filter((k) => source[k] !== undefined && source[k] !== '').map((k) => [k, source[k]]));

export function presentAgent(user, profile) {
  return {
    _id: user._id, name: user.name, email: user.email, phone: user.phone, status: user.status,
    mustChangePassword: user.mustChangePassword, lastLogin: user.lastLogin, createdAt: user.createdAt,
    photoUrl: imageUrl(user.profilePhoto), photoId: user.profilePhoto?._id,
    agentId: profile?.agentId, alternatePhone: profile?.alternatePhone, address: profile?.address, city: profile?.city,
    state: profile?.state, pinCode: profile?.pinCode, dailyTarget: profile?.dailyTarget, monthlyTarget: profile?.monthlyTarget,
    joiningDate: profile?.joiningDate, assignedAreas: profile?.assignedAreas || [],
  };
}

async function load(id) {
  const user = await User.findOne({ _id: id, role: 'agent' }).populate('profilePhoto');
  if (!user) throw new ApiError(404, 'Agent not found', 'NOT_FOUND');
  const profile = await AgentProfile.findOne({ user: id }).populate('assignedAreas', 'name areaId city status');
  return { user, profile };
}

export async function getAgent(id) {
  const { user, profile } = await load(id);
  return presentAgent(user, profile);
}

/** Keeps Area.assignedAgents and AgentProfile.assignedAreas consistent. */
export async function setAgentAreas(userId, areaIds) {
  const areas = await Area.find({ _id: { $in: areaIds } });
  if (areas.length !== new Set(areaIds).size) throw new ApiError(400, 'One or more areas do not exist');
  const profile = await AgentProfile.findOne({ user: userId });
  const before = new Set(profile.assignedAreas.map(String));
  await Area.updateMany({ assignedAgents: userId, _id: { $nin: areaIds } }, { $pull: { assignedAgents: userId } });
  await Area.updateMany({ _id: { $in: areaIds } }, { $addToSet: { assignedAgents: userId } });
  profile.assignedAreas = areaIds;
  await profile.save();
  const added = areas.filter((a) => !before.has(String(a._id)));
  if (added.length) {
    await notify(userId, { type: 'area_assigned', title: 'New area assigned', message: added.map((a) => a.name).join(', '), link: '/agent/areas' });
  }
}

async function assertPhoto(uploadId, adminId) {
  if (uploadId && !(await Upload.exists({ _id: uploadId, owner: adminId }))) throw new ApiError(400, 'Invalid profile photo');
}

export async function createAgent(input, req) {
  if (await User.exists({ email: input.email })) throw new ApiError(409, 'An account with this email already exists', 'DUPLICATE');
  await assertPhoto(input.profilePhoto, req.user._id);
  const user = await User.create({
    name: input.name, email: input.email, phone: input.phone, role: 'agent', status: input.status,
    passwordHash: await hashPassword(input.temporaryPassword), mustChangePassword: true,
    profilePhoto: input.profilePhoto || undefined,
  });
  try {
    await AgentProfile.create({
      ...pick(input, PROFILE_FIELDS),
      user: user._id,
      agentId: `VCA-${String(await nextSequence('agent')).padStart(4, '0')}`,
      employmentStatus: input.status,
    });
    if (input.assignedAreas?.length) await setAgentAreas(user._id, input.assignedAreas);
  } catch (err) {
    await Promise.all([User.deleteOne({ _id: user._id }), AgentProfile.deleteOne({ user: user._id })]);
    throw err;
  }
  await audit(req, 'agent.create', 'User', user._id, `Created agent ${user.name}`);
  await notify(user._id, { type: 'account_created', title: 'Welcome to Vyapar Connect India', message: 'Your survey agent account is ready.' });
  await notify(req.user._id, { type: 'account_created', title: 'Agent account created', message: `${user.name} can now sign in.`, link: `/admin/agents/${user._id}` });
  return getAgent(user._id);
}

export async function updateAgent(id, input, req) {
  const { user, profile } = await load(id);
  for (const key of ['name', 'email', 'phone']) if (input[key]) user[key] = input[key];
  if (input.profilePhoto !== undefined && String(input.profilePhoto) !== String(user.profilePhoto?._id)) {
    await assertPhoto(input.profilePhoto, req.user._id);
    user.profilePhoto = input.profilePhoto || undefined;
  }
  await user.save();
  for (const key of PROFILE_FIELDS) {
    if (input[key] !== undefined && !(key === 'joiningDate' && !input[key])) profile[key] = input[key];
  }
  await profile.save();
  if (input.assignedAreas) await setAgentAreas(user._id, input.assignedAreas);
  await audit(req, 'agent.update', 'User', id, `Updated ${Object.keys(input).join(', ')}`);
  return getAgent(id);
}

/** Deactivation is a soft delete: history is kept and every session ends immediately. */
export async function setStatus(id, status, req) {
  const { user, profile } = await load(id);
  user.status = status;
  profile.employmentStatus = status;
  await Promise.all([user.save(), profile.save()]);
  if (status === 'inactive') {
    await revokeAllSessions(id);
    if (await Attendance.exists({ agent: id, dutyStatus: 'on' })) await checkOut(user._id);
    disconnectUser(id);
  }
  await audit(req, `agent.${status === 'active' ? 'activate' : 'deactivate'}`, 'User', id, user.name);
  return getAgent(id);
}

export async function resetPassword(id, temporaryPassword, req) {
  const { user } = await load(id);
  user.passwordHash = await hashPassword(temporaryPassword);
  user.mustChangePassword = true;
  user.failedLogins = 0;
  user.lockUntil = undefined;
  await user.save();
  await revokeAllSessions(id);
  disconnectUser(id);
  await audit(req, 'agent.reset_password', 'User', id, user.name);
}

export async function listAgents(query, { skip, limit, sort }) {
  const filter = { role: 'agent' };
  if (query.status) filter.status = query.status;
  if (query.online === 'true') filter._id = { $in: connectedIds() };
  if (query.search) {
    const re = new RegExp(escapeRegex(query.search.slice(0, 80)), 'i');
    const byProfile = await AgentProfile.find({ $or: [{ agentId: re }, { city: re }] }).distinct('user');
    filter.$or = [{ name: re }, { email: re }, { phone: re }, { _id: { $in: byProfile } }];
  }
  if (query.area) {
    const inArea = await AgentProfile.find({ assignedAreas: query.area }).distinct('user');
    filter.$and = [{ _id: { $in: inArea } }];
  }
  const [users, total] = await Promise.all([
    User.find(filter).sort(sort).skip(skip).limit(limit).populate('profilePhoto'),
    User.countDocuments(filter),
  ]);
  const ids = users.map((u) => u._id);
  const [profiles, counts, currents] = await Promise.all([
    AgentProfile.find({ user: { $in: ids } }).populate('assignedAreas', 'name'),
    Survey.aggregate([{ $match: { agent: { $in: ids }, submittedAt: { $ne: null } } }, { $group: { _id: '$agent', n: { $sum: 1 } } }]),
    AgentCurrentLocation.find({ agent: { $in: ids } }),
  ]);
  const profileOf = new Map(profiles.map((p) => [String(p.user), p]));
  const countOf = new Map(counts.map((c) => [String(c._id), c.n]));
  const dutyOf = new Map(currents.map((c) => [String(c.agent), c.dutyStatus]));
  const online = new Set(connectedIds());
  return {
    total,
    items: users.map((u) => ({
      ...presentAgent(u, profileOf.get(String(u._id))),
      totalSurveys: countOf.get(String(u._id)) || 0,
      dutyStatus: dutyOf.get(String(u._id)) || 'off',
      online: online.has(String(u._id)),
    })),
  };
}

export async function performance(userId) {
  const { user, profile } = await load(userId);
  const since = startOfDay(istDay(new Date(Date.now() - 29 * 86400000)));
  const [byStatus, daily, todayCount, monthCount, attendance] = await Promise.all([
    Survey.aggregate([{ $match: { agent: user._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Survey.aggregate([
      { $match: { agent: user._id, submittedAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$submittedAt', timezone: 'Asia/Kolkata' } }, n: { $sum: 1 } } },
    ]),
    Survey.countDocuments({ agent: user._id, submittedAt: { $gte: startOfDay(), $lte: endOfDay() } }),
    Survey.countDocuments({ agent: user._id, submittedAt: { $gte: startOfMonth() } }),
    Attendance.aggregate([
      { $match: { agent: user._id, checkIn: { $gte: startOfMonth() } } },
      { $group: { _id: '$date', minutes: { $sum: '$workingMinutes' } } },
    ]),
  ]);
  const status = Object.fromEntries(byStatus.map((s) => [s._id, s.n]));
  const perDay = new Map(daily.map((d) => [d._id, d.n]));
  return {
    today: todayCount,
    month: monthCount,
    dailyTarget: profile.dailyTarget,
    monthlyTarget: profile.monthlyTarget,
    approved: status.approved || 0,
    rejected: status.rejected || 0,
    pending: (status.pending_verification || 0) + (status.submitted || 0),
    correction: status.correction_required || 0,
    draft: status.draft || 0,
    daysWorked: attendance.length,
    minutesWorked: attendance.reduce((s, a) => s + a.minutes, 0),
    daily: Array.from({ length: 30 }, (_, i) => {
      const date = istDay(new Date(Date.now() - (29 - i) * 86400000));
      return { date, surveys: perDay.get(date) || 0 };
    }),
  };
}
