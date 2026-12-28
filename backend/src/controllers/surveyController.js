import { Survey, Upload } from '../models/index.js';
import * as surveys from '../services/surveyService.js';
import { imageUrl } from '../services/storageService.js';
import { ok, pageMeta, paging } from '../utils/helpers.js';
import { fromPoint } from '../utils/geo.js';

const LIST_FIELDS = 'surveyId clientRequestId business.name business.category business.types owner.name owner.mobile address.city area agent status riskLevel riskScore flagged verification.gpsStatus submittedAt createdAt adminRemarks';
const SORTS = ['createdAt', 'submittedAt', 'surveyId', 'business.name', 'riskScore', 'status'];

async function listWith(req, res, filter, fields = LIST_FIELDS) {
  const { page, limit, skip, sort } = paging(req.query, req.user.role === 'admin' ? '-submittedAt' : '-createdAt', SORTS);
  const [items, total] = await Promise.all([
    Survey.find(filter).select(fields).sort(sort).skip(skip).limit(limit)
      .populate('agent', 'name').populate('area', 'name').lean(),
    Survey.countDocuments(filter),
  ]);
  ok(res, items, pageMeta(page, limit, total));
}

export async function create(req, res) {
  const { survey, created } = await surveys.createDraft(req.body, req.user);
  ok(res, survey, undefined, created ? 201 : 200);
}

export async function list(req, res) {
  await listWith(req, res, surveys.buildFilter(req.query, req.user));
}

/** An agent's own surveys, whatever their status. */
export const mine = list;

export async function get(req, res) {
  ok(res, await surveys.getDetail(req.params.id, req.user));
}

export async function update(req, res) {
  ok(res, await surveys.updateDraft(req.params.id, req.body, req.user));
}

export async function submit(req, res) {
  ok(res, await surveys.submit(req.params.id, req.body, req.user));
}

export async function verify(req, res) {
  ok(res, await surveys.review(req.params.id, req.body, req));
}

export async function history(req, res) {
  const survey = await surveys.findAuthorised(req.params.id, req.user);
  ok(res, survey.timeline);
}

export async function remove(req, res) {
  ok(res, await surveys.erase(req.params.id, String(req.body?.reason || '').slice(0, 500), req));
}

export async function directory(req, res) {
  const filter = surveys.directoryFilter(req.query, req.user);
  const { page, limit, skip, sort } = paging(req.query, '-submittedAt', SORTS);
  const [docs, total] = await Promise.all([
    Survey.find(filter).sort(sort).skip(skip).limit(req.query.view === 'map' ? 1000 : limit)
      .populate('agent', 'name').populate('area', 'name').lean(),
    Survey.countDocuments(filter),
  ]);
  const frontIds = docs.map((d) => d.photos.find((p) => p.type === 'front')?.upload).filter(Boolean);
  const uploads = new Map((await Upload.find({ _id: { $in: frontIds } })).map((u) => [String(u._id), u]));
  ok(res, docs.map((d) => ({
    _id: d._id, surveyId: d.surveyId, business: d.business, owner: d.owner, address: d.address,
    products: d.products, suppliers: d.suppliers.map((s) => ({ name: s.businessName || s.name, city: s.city })),
    agent: d.agent, area: d.area, submittedAt: d.submittedAt, position: fromPoint(d.location),
    photoUrl: imageUrl(uploads.get(String(d.photos.find((p) => p.type === 'front')?.upload))),
  })), pageMeta(page, limit, total));
}

export async function duplicates(_req, res) {
  ok(res, await surveys.duplicateGroups());
}
