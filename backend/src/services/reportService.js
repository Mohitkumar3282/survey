import ExcelJS from 'exceljs';
import { AgentCurrentLocation, AgentProfile, Area, Attendance, AuditLog, Survey, User } from '../models/index.js';
import { dateRange, dayExpr, endOfDay, formatIst, istDay, maskPhone, startOfDay, startOfMonth } from '../utils/helpers.js';
import { fromPoint } from '../utils/geo.js';
import { buildFilter } from './surveyService.js';
import { withProgress } from './areaService.js';
import { connectedIds } from './realtime.js';

const SUBMITTED = { submittedAt: { $ne: null } };
const isStatus = (...s) => ({ $sum: { $cond: [{ $in: ['$status', s] }, 1, 0] } });
const countBy = (match, expr, sort = { count: -1 }, limit = 100) => [
  { $match: match }, { $group: { _id: expr, count: { $sum: 1 } } }, { $sort: sort }, { $limit: limit },
];
const named = (rows) => rows.map((r) => ({ name: r._id ?? 'Unspecified', count: r.count }));
const lastDays = (n) => Array.from({ length: n }, (_, i) => istDay(new Date(Date.now() - (n - 1 - i) * 86400000)));

const byArea = (match) => Survey.aggregate([
  ...countBy(match, '$area'),
  { $lookup: { from: 'areas', localField: '_id', foreignField: '_id', as: 'area' } },
  { $project: { _id: { $ifNull: [{ $first: '$area.name' }, 'Unassigned'] }, count: 1 } },
]);

async function agentPerformance(match, limit = 500) {
  const rows = await Survey.aggregate([
    { $match: match },
    { $group: {
      _id: '$agent', total: { $sum: 1 }, approved: isStatus('approved'), rejected: isStatus('rejected'),
      pending: isStatus('pending_verification', 'submitted'), suspicious: { $sum: { $cond: [{ $ne: ['$riskLevel', 'low'] }, 1, 0] } },
    } },
    { $sort: { total: -1 } },
    { $limit: limit },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
    { $lookup: { from: 'agentprofiles', localField: '_id', foreignField: 'user', as: 'profile' } },
  ]);
  return rows.map(({ user, profile, ...r }) => ({ ...r, name: user[0]?.name || 'Unknown', agentId: profile[0]?.agentId }));
}

async function targetCompletion() {
  const [agents, counts] = await Promise.all([
    User.find({ role: 'agent', status: 'active' }).select('name'),
    Survey.aggregate([
      { $match: { submittedAt: { $gte: startOfMonth() } } },
      { $group: { _id: '$agent', month: { $sum: 1 }, today: { $sum: { $cond: [{ $gte: ['$submittedAt', startOfDay()] }, 1, 0] } } } },
    ]),
  ]);
  const profiles = await AgentProfile.find({ user: { $in: agents.map((a) => a._id) } });
  const c = new Map(counts.map((x) => [String(x._id), x]));
  const p = new Map(profiles.map((x) => [String(x.user), x]));
  const pct = (done, target) => (target ? Math.min(100, Math.round((done / target) * 100)) : 0);
  return agents.map((a) => {
    const id = String(a._id);
    const { today = 0, month = 0 } = c.get(id) || {};
    const { dailyTarget = 0, monthlyTarget = 0 } = p.get(id) || {};
    return { _id: id, name: a.name, today, month, dailyTarget, monthlyTarget, dailyPct: pct(today, dailyTarget), monthlyPct: pct(month, monthlyTarget) };
  });
}

export async function adminDashboard() {
  const today = { $gte: startOfDay(), $lte: endOfDay() };
  const agentFilter = { role: 'agent' };
  const activeIds = await User.find({ ...agentFilter, status: 'active' }).distinct('_id');
  const [totalAgents, statusRows, todaySurveys, flagged, totalBusinesses, areasCovered, totalAreas, daily, weekly, monthly, category, area, performance, targets, recent, activities, onDuty] =
    await Promise.all([
      User.countDocuments(agentFilter),
      Survey.aggregate(countBy(SUBMITTED, '$status')),
      Survey.countDocuments({ submittedAt: today }),
      Survey.countDocuments({ ...SUBMITTED, $or: [{ flagged: true }, { riskLevel: { $ne: 'low' } }] }),
      Survey.countDocuments({ status: 'approved', duplicateOf: null }),
      Survey.distinct('area', { ...SUBMITTED, area: { $ne: null } }),
      Area.countDocuments(),
      Survey.aggregate(countBy({ submittedAt: { $gte: startOfDay(lastDays(14)[0]) } }, dayExpr('$submittedAt'), { _id: 1 })),
      Survey.aggregate(countBy({ submittedAt: { $gte: new Date(Date.now() - 56 * 86400000) } }, dayExpr('$submittedAt', '%G-W%V'), { _id: 1 })),
      Survey.aggregate(countBy({ submittedAt: { $gte: new Date(Date.now() - 365 * 86400000) } }, dayExpr('$submittedAt', '%Y-%m'), { _id: 1 })),
      Survey.aggregate(countBy(SUBMITTED, '$business.category')),
      byArea(SUBMITTED),
      agentPerformance(SUBMITTED, 8),
      targetCompletion(),
      Survey.find(SUBMITTED).sort('-submittedAt').limit(6).populate('agent', 'name').select('surveyId business.name status riskLevel submittedAt agent'),
      AuditLog.find().sort('-createdAt').limit(8),
      AgentCurrentLocation.find({ agent: { $in: activeIds }, dutyStatus: 'on' }).populate('agent', 'name'),
    ]);
  const s = Object.fromEntries(statusRows.map((r) => [r._id, r.count]));
  const online = connectedIds().filter((id) => activeIds.some((a) => String(a) === id)).length;
  const dailyMap = new Map(daily.map((d) => [d._id, d.count]));
  const monthlyTarget = targets.reduce((sum, t) => sum + t.monthlyTarget, 0);
  return {
    stats: {
      totalAgents, activeAgents: activeIds.length, onlineAgents: online, offlineAgents: activeIds.length - online,
      totalSurveys: statusRows.reduce((sum, r) => sum + r.count, 0), todaySurveys,
      pending: (s.pending_verification || 0) + (s.submitted || 0), approved: s.approved || 0, rejected: s.rejected || 0,
      flagged, totalBusinesses, areasCovered: areasCovered.length, totalAreas,
    },
    charts: {
      daily: lastDays(14).map((d) => ({ name: d.slice(5), count: dailyMap.get(d) || 0 })),
      weekly: named(weekly), monthly: named(monthly), category: named(category), area: named(area),
      performance,
      approval: [{ name: 'Approved', count: s.approved || 0 }, { name: 'Rejected', count: s.rejected || 0 }],
      targetCompletion: monthlyTarget
        ? Math.min(100, Math.round((targets.reduce((sum, t) => sum + t.month, 0) / monthlyTarget) * 100)) : 0,
    },
    recent,
    activities,
    liveMap: onDuty.filter((c) => c.location).map((c) => ({ agentId: c.agent._id, name: c.agent.name, position: fromPoint(c.location), lastSeen: c.lastSeen, accuracy: c.accuracy })),
  };
}

export async function agentDashboard(user) {
  const today = { $gte: startOfDay(), $lte: endOfDay() };
  const [profile, todayCount, rows, duty, current] = await Promise.all([
    AgentProfile.findOne({ user: user._id }),
    Survey.countDocuments({ agent: user._id, submittedAt: today }),
    Survey.aggregate(countBy({ agent: user._id }, '$status')),
    Attendance.findOne({ agent: user._id, dutyStatus: 'on' }),
    AgentCurrentLocation.findOne({ agent: user._id }),
  ]);
  const areas = await withProgress(await Area.find({ _id: { $in: profile?.assignedAreas || [] }, status: 'active' }));
  const s = Object.fromEntries(rows.map((r) => [r._id, r.count]));
  return {
    agentId: profile?.agentId,
    dailyTarget: profile?.dailyTarget || 0,
    completed: todayCount,
    remaining: Math.max(0, (profile?.dailyTarget || 0) - todayCount),
    approved: s.approved || 0,
    rejected: s.rejected || 0,
    pending: (s.pending_verification || 0) + (s.submitted || 0),
    correction: s.correction_required || 0,
    drafts: s.draft || 0,
    areas,
    duty: duty && { checkIn: duty.checkIn, session: duty._id },
    lastSeen: current?.lastSeen || null,
  };
}

export async function surveyReport(query, user) {
  const match = buildFilter(query, user);
  match.submittedAt ||= { $ne: null };
  const [summary] = await Survey.aggregate([
    { $match: match },
    { $group: {
      _id: null, total: { $sum: 1 }, approved: isStatus('approved'), rejected: isStatus('rejected'),
      pending: isStatus('pending_verification', 'submitted'), correction: isStatus('correction_required'),
      suspicious: { $sum: { $cond: [{ $ne: ['$riskLevel', 'low'] }, 1, 0] } },
    } },
  ]);
  const [daily, weekly, monthly, area, category, status, risk, flags, suppliers, supplierSource] = await Promise.all([
    Survey.aggregate(countBy(match, dayExpr('$submittedAt'), { _id: -1 }, 60)),
    Survey.aggregate(countBy(match, dayExpr('$submittedAt', '%G-W%V'), { _id: -1 }, 26)),
    Survey.aggregate(countBy(match, dayExpr('$submittedAt', '%Y-%m'), { _id: -1 }, 24)),
    byArea(match),
    Survey.aggregate(countBy(match, '$business.category')),
    Survey.aggregate(countBy(match, '$status')),
    Survey.aggregate(countBy(match, '$riskLevel')),
    Survey.aggregate([{ $match: match }, { $unwind: '$fraudFlags' }, { $group: { _id: '$fraudFlags.code', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    Survey.aggregate([
      { $match: match }, { $unwind: '$suppliers' },
      { $group: { _id: { $ifNull: ['$suppliers.city', 'Unspecified'] }, count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 20 },
    ]),
    Survey.aggregate([
      { $match: match }, { $unwind: '$suppliers' },
      { $group: { _id: '$suppliers.sourceType', count: { $sum: 1 } } }, { $sort: { count: -1 } },
    ]),
  ]);
  return {
    summary: summary || { total: 0, approved: 0, rejected: 0, pending: 0, correction: 0, suspicious: 0 },
    daily: named(daily).reverse(), weekly: named(weekly).reverse(), monthly: named(monthly).reverse(),
    area: named(area), category: named(category), status: named(status), risk: named(risk), flags: named(flags),
    suppliers: named(suppliers.map((r) => ({ ...r, _id: r._id || 'Unspecified' }))),
    supplierSource: named(supplierSource.map((r) => ({ ...r, _id: r._id || 'Unspecified' }))),
  };
}

export async function agentReport(query) {
  const range = dateRange(query);
  const [performance, targets] = await Promise.all([
    agentPerformance(range ? { submittedAt: range } : SUBMITTED),
    targetCompletion(),
  ]);
  return { performance, targets };
}

export async function attendanceReport(query) {
  const match = {};
  if (query.from || query.to) match.date = { ...(query.from && { $gte: query.from }), ...(query.to && { $lte: query.to }) };
  const rows = await Attendance.aggregate([
    { $match: match },
    { $group: { _id: '$agent', sessions: { $sum: 1 }, days: { $addToSet: '$date' }, minutes: { $sum: '$workingMinutes' } } },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
    { $sort: { minutes: -1 } },
  ]);
  return rows.map((r) => ({ _id: r._id, name: r.user[0]?.name || 'Unknown', sessions: r.sessions, days: r.days.length, minutes: r.minutes }));
}

// ---------- Export ----------

const MAX_ROWS = 20000;
/** Prevents spreadsheet formula injection from user-entered values. */
export const safeCell = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v ?? '');
const latLng = (p) => { const x = fromPoint(p); return x ? `${x.lat}, ${x.lng}` : ''; };
const list = (items, fn) => (items || []).map(fn).filter(Boolean).join('; ');

const surveyRows = async (filter, contacts) => (await Survey.find(filter).sort('-submittedAt').limit(MAX_ROWS)
  .populate('agent', 'name').populate('area', 'name').lean()).map((s) => ({
  'Survey ID': s.surveyId, Business: s.business?.name, Owner: s.owner?.name,
  Mobile: contacts ? s.owner?.mobile : maskPhone(s.owner?.mobile), Category: s.business?.category,
  Type: list(s.business?.types, (t) => t), City: s.address?.city, 'PIN code': s.address?.pinCode,
  Address: s.address?.fullAddress, Area: s.area?.name, Agent: s.agent?.name, Submitted: formatIst(s.submittedAt),
  Status: s.status, 'GPS status': s.verification?.gpsStatus, Risk: s.riskLevel, 'Risk score': s.riskScore,
  Flags: list(s.fraudFlags, (f) => f.code), Products: list(s.products, (p) => p.name),
  Suppliers: list(s.suppliers, (x) => x.businessName || x.name), Location: latLng(s.location),
}));

const exporters = {
  surveys: (q, user, contacts) => {
    const filter = buildFilter(q, user);
    filter.submittedAt ||= { $ne: null };
    return surveyRows(filter, contacts);
  },
  businesses: (q, user, contacts) => surveyRows({ ...buildFilter({ ...q, status: 'approved' }, user), duplicateOf: null }, contacts),
  suspicious: (q, user, contacts) => surveyRows({ ...buildFilter({ ...q, suspicious: 'true' }, user), submittedAt: { $ne: null } }, contacts),
  suppliers: async (q, user, contacts) => {
    const docs = await Survey.find({ ...buildFilter(q, user), 'suppliers.0': { $exists: true } }).limit(MAX_ROWS).lean();
    return docs.flatMap((s) => s.suppliers.map((x) => ({
      'Survey ID': s.surveyId, Business: s.business?.name, Supplier: x.name, 'Supplier business': x.businessName,
      Contact: contacts && x.contactAuthorized ? x.contact : maskPhone(x.contact), City: x.city, State: x.state,
      Source: x.sourceType, Frequency: x.purchaseFrequency, 'Monthly value': x.monthlyPurchaseValue,
      'New supplier interest': x.interestedInNewSuppliers ? 'Yes' : 'No',
    })));
  },
  agents: async (q) => {
    const { performance, targets } = await agentReport(q);
    const perf = new Map(performance.map((p) => [String(p._id), p]));
    return targets.map((t) => {
      const p = perf.get(t._id) || {};
      return {
        Agent: t.name, 'Agent ID': p.agentId, Surveys: p.total || 0, Approved: p.approved || 0, Rejected: p.rejected || 0,
        Pending: p.pending || 0, Suspicious: p.suspicious || 0, Today: t.today, 'Daily target': t.dailyTarget,
        'This month': t.month, 'Monthly target': t.monthlyTarget, 'Monthly %': t.monthlyPct,
      };
    });
  },
  attendance: async (q) => {
    const filter = {};
    if (q.agent) filter.agent = q.agent;
    if (q.from || q.to) filter.date = { ...(q.from && { $gte: q.from }), ...(q.to && { $lte: q.to }) };
    const docs = await Attendance.find(filter).sort('-checkIn').limit(MAX_ROWS).populate('agent', 'name').lean();
    return docs.map((a) => ({
      Date: a.date, Agent: a.agent?.name, 'Check in': formatIst(a.checkIn), 'Check out': formatIst(a.checkOut),
      'Working minutes': a.workingMinutes, 'Check-in location': latLng(a.checkInLocation),
      'Check-out location': latLng(a.checkOutLocation), 'Auto closed': a.autoClosed ? 'Yes' : '',
    }));
  },
};

export const EXPORT_TYPES = Object.keys(exporters);

export async function buildExport(type, format, query, user, contacts) {
  const rows = await exporters[type](query, user, contacts);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(type);
  const headers = rows.length ? Object.keys(rows[0]) : ['No records'];
  sheet.columns = headers.map((h) => ({ header: h, key: h, width: 20 }));
  rows.forEach((row) => sheet.addRow(headers.map((h) => safeCell(row[h]))));
  sheet.getRow(1).font = { bold: true };
  if (format === 'xlsx') return Buffer.from(await workbook.xlsx.writeBuffer());
  // UTF-8 byte order mark so Excel shows Indian-language text correctly.
  return Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(await workbook.csv.writeBuffer())]);
}
