/**
 * Server-side anti-proxy checks. Results are indicators for a human reviewer, not proof of fraud:
 * browser GPS is supplied by the device and can be spoofed.
 */
import { AgentLocation, Area, AgentProfile, Attendance, Survey } from '../models/index.js';
import { SURVEY_STATUS } from '../utils/constants.js';
import { haversine, fromPoint, isInsideArea } from '../utils/geo.js';
import { escapeRegex } from '../utils/helpers.js';

const TRACK_WINDOW_MS = 120000;

export const riskLevelFor = (score) => (score >= 60 ? 'high' : score >= 25 ? 'medium' : 'low');

/** Metres between two fixes, minus their combined uncertainty. */
const gap = (a, b) => Math.max(0, haversine(a, b) - (a.accuracy || 0) - (b.accuracy || 0));

async function trackDistance(agentId, fix, skewMs) {
  if (!fix?.capturedAt) return null;
  const at = fix.capturedAt.getTime() + skewMs;
  const points = await AgentLocation.find({
    agent: agentId,
    serverTimestamp: { $gte: new Date(at - TRACK_WINDOW_MS), $lte: new Date(at + TRACK_WINDOW_MS) },
  }).lean();
  if (!points.length) return null;
  return Math.round(Math.min(...points.map((p) => gap(fix, { ...fromPoint(p.location), accuracy: p.accuracy }))));
}

async function impossibleTravel(agentId, until, maxKmh) {
  const points = await AgentLocation.find({
    agent: agentId, serverTimestamp: { $gte: new Date(until - 30 * 60000), $lte: new Date(until + 1000) },
  }).sort('serverTimestamp').lean();
  return points.some((p, i) => {
    if (!i) return false;
    const prev = points[i - 1];
    const d = gap({ ...fromPoint(prev.location), accuracy: prev.accuracy }, { ...fromPoint(p.location), accuracy: p.accuracy });
    const hours = Math.max(1, p.serverTimestamp - prev.serverTimestamp) / 3600000;
    return d > 500 && d / 1000 / hours > maxKmh;
  });
}

/**
 * @param survey  hydrated Survey with gps.submission already set
 * @param skewMs  server clock minus device clock
 */
export async function verifySurvey(survey, settings, { skewMs = 0, submissionAgeMs = 0 } = {}) {
  const flags = [];
  const add = (code, weight, message) => flags.push({ code, weight, message });
  const agentId = survey.agent._id || survey.agent;
  const business = survey.gps?.business?.lat != null ? survey.gps.business : null;
  const submission = survey.gps?.submission?.lat != null ? survey.gps.submission : null;
  const point = fromPoint(survey.location);
  const now = Date.now();

  if (!point || !submission) add('LOCATION_MISSING', 40, 'GPS location is missing.');
  if (submission && submissionAgeMs > settings.gpsMaxAge * 1000) {
    add('LOCATION_STALE', 20, `Submission GPS fix was ${Math.round(submissionAgeMs / 1000)}s old (limit ${settings.gpsMaxAge}s).`);
  }
  const worst = Math.max(business?.accuracy || 0, submission?.accuracy || 0);
  if (worst > settings.gpsMaxAccuracy) {
    add('LOW_ACCURACY', 15, `GPS uncertainty was ${Math.round(worst)} m (limit ${settings.gpsMaxAccuracy} m).`);
  }

  let submitDistance = null;
  if (business && submission) {
    submitDistance = Math.round(haversine(business, submission));
    if (gap(business, submission) > settings.allowedSurveyDistance) {
      add('SUBMIT_FAR_FROM_BUSINESS', 25, `Submitted ${submitDistance} m away from the captured business location.`);
    }
  }

  const distance = await trackDistance(agentId, business, skewMs);
  if (distance == null) add('NO_TRACK_HISTORY', 20, 'No live tracking records around the time the business location was captured.');
  else if (distance > settings.allowedSurveyDistance) {
    add('TRACK_MISMATCH', 30, `Business location is ${distance} m from the agent's recorded track.`);
  }

  const onDuty = business?.capturedAt && await Attendance.exists({
    agent: agentId,
    checkIn: { $lte: new Date(business.capturedAt.getTime() + skewMs + 60000) },
    $or: [{ dutyStatus: 'on' }, { checkOut: { $gte: new Date(business.capturedAt.getTime() + skewMs - 60000) } }],
  });
  if (business && !onDuty) add('OFF_DUTY', 20, 'The business location was captured outside a duty session.');

  if (await impossibleTravel(agentId, now, settings.maxTravelSpeedKmh)) {
    add('UNREALISTIC_SPEED', 30, `Tracking shows movement faster than ${settings.maxTravelSpeedKmh} km/h.`);
  }

  const previous = await Survey.findOne({ agent: agentId, _id: { $ne: survey._id }, submittedAt: { $ne: null } }).sort('-submittedAt').lean();
  if (previous) {
    if (now - previous.submittedAt < settings.minSurveyInterval * 1000) {
      add('RAPID_SUBMISSIONS', 15, `Submitted within ${settings.minSurveyInterval}s of the previous survey.`);
    }
    const from = fromPoint(previous.location);
    if (from && point && previous.completedAt && survey.completedAt) {
      const d = haversine(from, point);
      const hours = Math.max(1000, Math.abs(survey.completedAt - previous.completedAt)) / 3600000;
      if (d > 1000 && d / 1000 / hours > settings.maxTravelSpeedKmh && !flags.some((f) => f.code === 'UNREALISTIC_SPEED')) {
        add('UNREALISTIC_SPEED', 30, `Travel from the previous survey would need over ${settings.maxTravelSpeedKmh} km/h.`);
      }
    }
  }

  const others = { _id: { $ne: survey._id }, status: { $nin: [SURVEY_STATUS.DRAFT, SURVEY_STATUS.REJECTED] } };
  if (survey.owner?.mobile && await Survey.exists({ ...others, 'owner.mobile': survey.owner.mobile })) {
    add('DUPLICATE_MOBILE', 20, 'Another survey has the same owner mobile number.');
  }
  if (survey.business?.name && await Survey.exists({
    ...others,
    'business.name': new RegExp(`^${escapeRegex(survey.business.name)}$`, 'i'),
    'address.pinCode': survey.address?.pinCode,
  })) add('DUPLICATE_BUSINESS', 20, 'A business with the same name already exists in this PIN code.');

  const hashes = survey.photos.map((p) => p.sha256).filter(Boolean);
  if (hashes.length && await Survey.exists({ _id: { $ne: survey._id }, status: { $ne: SURVEY_STATUS.DRAFT }, 'photos.sha256': { $in: hashes } })) {
    add('DUPLICATE_PHOTO', 35, 'An identical photograph was used in another survey.');
  }

  const { startedAt, completedAt } = survey;
  if (!startedAt || !completedAt || completedAt < startedAt || completedAt.getTime() + skewMs > now + 300000) {
    add('TIMESTAMP_INCONSISTENT', 15, 'Survey start and completion times are inconsistent.');
  } else if (completedAt - startedAt < settings.minSurveyDuration * 1000) {
    add('TOO_FAST', 15, `Survey was completed in under ${settings.minSurveyDuration}s.`);
  }

  const profile = await AgentProfile.findOne({ user: agentId }).lean();
  const assigned = await Area.find({ _id: { $in: profile?.assignedAreas || [] } }).lean();
  let insideArea = null;
  if (!assigned.length) add('NO_ASSIGNED_AREA', 10, 'The agent has no assigned survey area.');
  else if (point) {
    const chosen = assigned.find((a) => String(a._id) === String(survey.area?._id || survey.area));
    const match = chosen && isInsideArea(point, chosen) ? chosen : assigned.find((a) => isInsideArea(point, a));
    insideArea = Boolean(match);
    survey.area = (match || chosen || assigned[0])._id;
    if (!match) add('OUTSIDE_AREA', 30, 'Business location is outside the assigned survey area.');
  }

  if (survey.capturedOffline) add('OFFLINE_CAPTURE', 10, 'Captured while offline; the location was not live-verified.');

  const has = (...codes) => flags.some((f) => codes.includes(f.code));
  let gpsStatus = 'verified';
  if (has('LOCATION_MISSING', 'OUTSIDE_AREA', 'TRACK_MISMATCH', 'SUBMIT_FAR_FROM_BUSINESS')) gpsStatus = 'failed';
  else if (survey.capturedOffline) gpsStatus = 'unverified_offline';
  else if (has('LOCATION_STALE', 'LOW_ACCURACY', 'NO_TRACK_HISTORY', 'UNREALISTIC_SPEED', 'OFF_DUTY')) gpsStatus = 'warning';

  const score = Math.min(100, flags.reduce((sum, f) => sum + f.weight, 0));
  survey.fraudFlags = flags;
  survey.riskScore = score;
  survey.riskLevel = riskLevelFor(score);
  Object.assign(survey.verification, {
    gpsStatus, insideArea, trackDistance: distance, submitDistance, checkedAt: new Date(),
  });
  return survey;
}
