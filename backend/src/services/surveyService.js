import mongoose from 'mongoose';
import { AgentProfile, Survey, Upload } from '../models/index.js';
import { EDITABLE_STATUSES, SURVEY_STATUS } from '../utils/constants.js';
import { ApiError, dateRange, endOfDay, escapeRegex, istDay, startOfDay } from '../utils/helpers.js';
import { toPoint } from '../utils/geo.js';
import { missingForSubmit } from '../validators/index.js';
import { audit, getSettings, nextSequence, notify, notifyAdmins } from './common.js';
import { emitToAdmins, emitToUser } from './realtime.js';
import { deleteImage, imageUrl } from './storageService.js';
import { verifySurvey } from './verificationService.js';

const isAdmin = (user) => user.role === 'admin';
const event = (user, action, note) => ({ action, by: user._id, byName: user.name, at: new Date(), note });

/** Aggregation pipelines do not cast, so ids are converted here. */
function toId(value) {
  if (!mongoose.isValidObjectId(value)) throw new ApiError(400, 'Invalid id in filter');
  return new mongoose.Types.ObjectId(String(value));
}

export function buildFilter(query, user) {
  const filter = {};
  if (!isAdmin(user)) filter.agent = user._id;
  else {
    if (query.agent) filter.agent = toId(query.agent);
    filter.status = { $ne: SURVEY_STATUS.DRAFT };
  }
  if (query.status) filter.status = isAdmin(user) && query.status === 'draft' ? '__none__' : query.status;
  if (query.area) filter.area = toId(query.area);
  if (query.category) filter['business.category'] = query.category;
  if (query.businessType) filter['business.types'] = query.businessType;
  if (query.riskLevel) filter.riskLevel = query.riskLevel;
  if (query.gpsStatus) filter['verification.gpsStatus'] = query.gpsStatus;
  if (query.flagged === 'true') filter.flagged = true;
  if (query.suspicious === 'true') filter.$and = [{ $or: [{ flagged: true }, { riskLevel: { $ne: 'low' } }] }];
  const range = dateRange(query);
  if (range) filter.submittedAt = range;
  if (query.search) {
    const re = new RegExp(escapeRegex(query.search.slice(0, 80)), 'i');
    filter.$or = [{ surveyId: re }, { 'business.name': re }, { 'owner.name': re }, { 'owner.mobile': re }, { 'products.name': re }];
  }
  return filter;
}

/** Adds signed photo URLs. Call only after the viewer has been authorised. */
export function present(doc) {
  const data = doc.toObject ? doc.toObject() : doc;
  data.photos = (data.photos || []).map((p) => ({
    type: p.type, upload: String(p.upload?._id || p.upload || ''), url: imageUrl(p.upload),
  }));
  delete data.__v;
  return data;
}

const populate = (q) => q.populate('agent', 'name email phone').populate('area', 'name areaId city').populate('photos.upload');

/** Object-level authorisation: agents only ever see their own surveys. */
export async function findAuthorised(id, user) {
  const survey = await Survey.findById(id);
  if (!survey || (!isAdmin(user) && !survey.agent.equals(user._id)) || (isAdmin(user) && survey.status === SURVEY_STATUS.DRAFT)) {
    throw new ApiError(404, 'Survey not found', 'NOT_FOUND');
  }
  return survey;
}

export async function getDetail(id, user) {
  await findAuthorised(id, user);
  return present(await populate(Survey.findById(id)));
}

async function resolvePhotos(photos, user) {
  const uploads = await Upload.find({ _id: { $in: photos.map((p) => p.upload) }, owner: user._id });
  const byId = new Map(uploads.map((u) => [String(u._id), u]));
  return photos.map((p) => {
    const upload = byId.get(p.upload);
    if (!upload) throw new ApiError(400, 'A photograph is invalid or does not belong to you');
    return { upload: upload._id, type: p.type, sha256: upload.sha256 };
  });
}

async function toDocument(input, user, existing) {
  const { consent, photos, gps, clientRequestId: _ignored, ...data } = input;
  if (data.area === '') data.area = undefined;
  if (data.area) {
    const assigned = await AgentProfile.exists({ user: user._id, assignedAreas: data.area });
    if (!assigned) throw new ApiError(403, 'That area is not assigned to you');
  }
  for (const key of ['establishedYear', 'employees']) if (data.business?.[key] === '') data.business[key] = undefined;
  // A supplier's number is kept only when the owner authorised sharing it.
  if (data.suppliers) data.suppliers = data.suppliers.map((s) => ({ ...s, contact: s.contactAuthorized ? s.contact : undefined }));
  if (photos) data.photos = await resolvePhotos(photos, user);
  if (consent) {
    data.consent = {
      ...consent,
      at: consent.given ? existing?.consent?.at || new Date() : undefined,
      noticeVersion: '1.0',
    };
  }
  // Original GPS evidence is frozen once a survey has been submitted.
  if (gps && !existing?.submittedAt) {
    if (gps.start) data['gps.start'] = gps.start;
    if (gps.business) {
      data['gps.business'] = gps.business;
      data.location = toPoint(gps.business);
    }
  }
  return data;
}

/** Idempotent: replaying the same clientRequestId returns the existing record. */
export async function createDraft(input, user) {
  const key = { agent: user._id, clientRequestId: input.clientRequestId };
  const existing = await Survey.findOne(key);
  if (existing) return { survey: existing, created: false };
  const data = await toDocument(input, user);
  const surveyId = `VC-${istDay().slice(0, 4)}-${String(await nextSequence('survey')).padStart(6, '0')}`;
  try {
    const survey = new Survey({ ...key, surveyId, timeline: [event(user, 'Draft created')] });
    survey.set(data);
    await survey.save();
    return { survey, created: true };
  } catch (err) {
    if (err.code === 11000) return { survey: await Survey.findOne(key), created: false };
    throw err;
  }
}

export async function updateDraft(id, input, user) {
  const survey = await findAuthorised(id, user);
  if (!EDITABLE_STATUSES.includes(survey.status)) throw new ApiError(409, 'This survey can no longer be edited', 'LOCKED');
  survey.set(await toDocument(input, user, survey));
  await survey.save();
  return survey;
}

export async function submit(id, { location, sentAt }, user) {
  const survey = await findAuthorised(id, user);
  if (!EDITABLE_STATUSES.includes(survey.status)) {
    if (survey.status === SURVEY_STATUS.PENDING) return survey; // safe retry
    throw new ApiError(409, 'This survey has already been processed', 'LOCKED');
  }
  const missing = missingForSubmit(survey);
  if (missing.length) throw new ApiError(422, `Missing required information: ${missing.join(', ')}`, 'INCOMPLETE', missing);
  if (!location) throw new ApiError(422, 'A current GPS location is required to submit', 'GPS_REQUIRED');

  const now = Date.now();
  const deviceNow = sentAt ? sentAt.getTime() : now;
  const ageMs = Math.max(0, deviceNow - location.capturedAt.getTime());
  if (ageMs > 5 * 60000) throw new ApiError(422, 'Your GPS fix is too old. Capture a fresh location and submit again.', 'STALE_FIX');

  const previousStatus = survey.status;
  const claimed = await Survey.findOneAndUpdate(
    { _id: survey._id, status: previousStatus },
    { status: SURVEY_STATUS.SUBMITTED },
    { returnDocument: 'after' },
  );
  if (!claimed) throw new ApiError(409, 'This survey is already being submitted', 'IN_PROGRESS');

  const resubmission = Boolean(claimed.submittedAt);
  try {
    if (resubmission) {
      claimed.timeline.push(event(user, 'Correction resubmitted', `From ${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}`));
    } else {
      claimed.gps.submission = location;
      claimed.submittedAt = new Date(now);
      claimed.completedAt ||= location.capturedAt;
      claimed.timeline.push(event(user, 'Submitted'));
      await verifySurvey(claimed, await getSettings(), { skewMs: now - deviceNow, submissionAgeMs: ageMs });
    }
    claimed.status = SURVEY_STATUS.PENDING;
    await claimed.save();
  } catch (err) {
    await Survey.updateOne({ _id: survey._id }, { status: previousStatus });
    throw err;
  }
  await afterSubmit(claimed, user);
  return claimed;
}

async function afterSubmit(survey, user) {
  const summary = { _id: String(survey._id), surveyId: survey.surveyId, name: survey.business.name, agent: user.name, riskLevel: survey.riskLevel };
  emitToAdmins('survey:submitted', summary);
  const link = `/admin/surveys/${survey._id}`;
  await notifyAdmins({ type: 'survey_submitted', title: 'New survey submitted', message: `${user.name} submitted ${survey.business.name}.`, link });
  if (survey.riskLevel !== 'low') {
    await notifyAdmins({
      type: 'suspicious_survey', title: 'Survey needs manual review',
      message: `${survey.surveyId} has ${survey.riskLevel} risk: ${survey.fraudFlags.map((f) => f.code).join(', ')}.`, link,
    });
  }
  const profile = await AgentProfile.findOne({ user: user._id });
  const today = await Survey.countDocuments({ agent: user._id, submittedAt: { $gte: startOfDay(), $lte: endOfDay() } });
  if (profile?.dailyTarget && today === profile.dailyTarget) {
    await notify(user._id, { type: 'target_completed', title: 'Daily target completed', message: `You completed ${today} surveys today.`, link: '/agent/performance' });
    await notifyAdmins({ type: 'target_completed', title: 'Daily target completed', message: `${user.name} reached the daily target of ${today}.`, link: `/admin/agents/${user._id}` });
  }
}

const TRANSITIONS = {
  approve: { from: ['pending_verification', 'submitted'], to: 'approved', label: 'Approved' },
  reject: { from: ['pending_verification', 'submitted', 'correction_required'], to: 'rejected', label: 'Rejected', reason: true },
  request_correction: { from: ['pending_verification', 'approved', 'rejected'], to: 'correction_required', label: 'Correction requested', reason: true },
  reopen: { from: ['approved', 'rejected'], to: 'pending_verification', label: 'Reopened', reason: true },
  flag: { label: 'Flagged for manual review', reason: true },
  unflag: { label: 'Flag cleared' },
  mark_duplicate: { label: 'Marked as duplicate' },
  not_duplicate: { label: 'Confirmed not a duplicate' },
};

export async function review(id, { action, reason, duplicateOf }, req) {
  const survey = await findAuthorised(id, req.user);
  const rule = TRANSITIONS[action];
  if (rule.reason && !reason) throw new ApiError(422, 'Please give a reason', 'REASON_REQUIRED');
  if (rule.from && !rule.from.includes(survey.status)) {
    throw new ApiError(409, `A survey that is ${survey.status.replace('_', ' ')} cannot be ${rule.label.toLowerCase()}`, 'INVALID_TRANSITION');
  }
  if (rule.to) {
    survey.status = rule.to;
    survey.adminRemarks = reason || undefined;
    survey.verification.reviewedBy = req.user._id;
    survey.verification.reviewedAt = new Date();
  }
  if (action === 'flag') survey.flagged = true;
  if (action === 'unflag') survey.flagged = false;
  if (action === 'mark_duplicate') {
    const original = duplicateOf && duplicateOf !== id && await Survey.findById(duplicateOf);
    if (!original) throw new ApiError(422, 'Choose the original survey this duplicates');
    survey.duplicateOf = original._id;
    survey.duplicateReviewed = true;
  }
  if (action === 'not_duplicate') {
    survey.duplicateOf = undefined;
    survey.duplicateReviewed = true;
  }
  survey.timeline.push(event(req.user, rule.label, reason));
  await survey.save();
  await audit(req, `survey.${action}`, 'Survey', survey._id, `${survey.surveyId}: ${rule.label}${reason ? ` (${reason})` : ''}`);

  emitToAdmins('survey:verified', { _id: id, status: survey.status });
  emitToUser(String(survey.agent), 'survey:verified', { _id: id, status: survey.status });
  if (rule.to && action !== 'reopen') {
    const types = { approve: 'survey_approved', reject: 'survey_rejected', request_correction: 'survey_correction' };
    await notify(survey.agent, {
      type: types[action],
      title: `Survey ${rule.label.toLowerCase()}`,
      message: `${survey.surveyId} (${survey.business?.name})${reason ? `: ${reason}` : ''}`,
      link: `/agent/surveys/${survey._id}`,
    });
  }
  return getDetail(id, req.user);
}

/** Deletes a draft, or removes personal data from a submitted record on an authorised request. */
export async function erase(id, reason, req) {
  const survey = await findAuthorised(id, req.user);
  const uploads = await Upload.find({ _id: { $in: survey.photos.map((p) => p.upload) } });
  if (!isAdmin(req.user)) {
    if (survey.status !== SURVEY_STATUS.DRAFT) throw new ApiError(403, 'Only drafts can be deleted');
    await Promise.all(uploads.map(deleteImage));
    await survey.deleteOne();
    return { deleted: true };
  }
  if (!reason) throw new ApiError(422, 'Please give a reason', 'REASON_REQUIRED');
  survey.owner = { name: 'Removed' };
  survey.suppliers = [];
  survey.photos = [];
  survey.ownerFeedback = undefined;
  survey.financial = {};
  survey.anonymisedAt = new Date();
  survey.timeline.push(event(req.user, 'Personal data removed', reason));
  await survey.save();
  await Promise.all(uploads.map(deleteImage));
  await audit(req, 'survey.anonymise', 'Survey', survey._id, `${survey.surveyId}: ${reason}`);
  return { anonymised: true };
}

/** Approved, non-duplicate records make up the business directory. */
export const directoryFilter = (query, user) => ({
  ...buildFilter({ ...query, status: SURVEY_STATUS.APPROVED }, user),
  duplicateOf: null,
});

export async function duplicateGroups() {
  const match = { status: { $nin: [SURVEY_STATUS.DRAFT, SURVEY_STATUS.REJECTED] }, duplicateOf: null, anonymisedAt: null };
  const group = (id, label) => Survey.aggregate([
    { $match: match },
    { $group: {
      _id: id,
      count: { $sum: 1 },
      unreviewed: { $sum: { $cond: ['$duplicateReviewed', 0, 1] } },
      records: { $push: { _id: '$_id', surveyId: '$surveyId', business: '$business.name', owner: '$owner.name', mobile: '$owner.mobile', pinCode: '$address.pinCode', status: '$status', submittedAt: '$submittedAt' } },
    } },
    { $match: { count: { $gt: 1 }, unreviewed: { $gt: 0 } } },
    { $limit: 50 },
    { $addFields: { reason: label } },
  ]);
  const [mobile, name] = await Promise.all([
    group('$owner.mobile', 'Same mobile number'),
    group({ name: { $toLower: '$business.name' }, pin: '$address.pinCode' }, 'Same business name and PIN code'),
  ]);
  const seen = new Set();
  return [...mobile, ...name].filter((g) => {
    const key = g.records.map((r) => String(r._id)).sort().join();
    if (!g._id || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
