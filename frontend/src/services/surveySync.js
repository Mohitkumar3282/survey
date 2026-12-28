/** Turns a locally stored draft into API requests. Safe to repeat: the server keys on clientRequestId. */
import { api, uploadImage } from './api';
import { getLocalDraft, saveLocalDraft } from './drafts';
import { getFix } from '../utils/device';

const list = (v) => [].concat(v || []).filter(Boolean);

export function toPayload(draft) {
  const d = draft.data;
  return {
    ...d,
    clientRequestId: draft.clientRequestId,
    business: { ...d.business, types: list(d.business?.types) },
    digital: { ...d.digital, paymentMethods: list(d.digital?.paymentMethods) },
    products: (d.products || []).filter((p) => p.name?.trim()),
    suppliers: (d.suppliers || []).filter((s) => s.name?.trim() || s.businessName?.trim()),
    photos: draft.photos.filter((p) => p.uploadId).map((p) => ({ upload: p.uploadId, type: p.type })),
    gps: draft.gps,
    startedAt: draft.startedAt,
    ...(draft.completedAt && { completedAt: draft.completedAt }),
    capturedOffline: Boolean(draft.capturedOffline),
  };
}

/** Uploads pending photos then creates or updates the server draft. Progress is saved after each step. */
export async function syncDraft(draft) {
  const next = { ...draft, photos: [...draft.photos] };
  for (let i = 0; i < next.photos.length; i++) {
    const photo = next.photos[i];
    if (photo.uploadId) continue;
    const saved = await uploadImage(photo.blob);
    next.photos[i] = { ...photo, uploadId: saved._id, url: saved.url };
    await saveLocalDraft(next);
  }
  const res = next.serverId
    ? await api.patch(`/surveys/${next.serverId}`, toPayload(next))
    : await api.post('/surveys', toPayload(next));
  next.serverId = res.data.data._id;
  next.surveyId = res.data.data.surveyId;
  // A replayed create returns the old record, so send the latest answers as well.
  if (!draft.serverId && res.status === 200) await api.patch(`/surveys/${next.serverId}`, toPayload(next));
  await saveLocalDraft(next);
  return next;
}

/** Always takes a new GPS reading: an old or offline position is never submitted as current. */
export async function submitDraft(clientRequestId) {
  const synced = await syncDraft(await getLocalDraft(clientRequestId));
  const fix = await getFix();
  const res = await api.post(`/surveys/${synced.serverId}/submit`, {
    location: { lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy, capturedAt: new Date(fix.timestamp).toISOString() },
    sentAt: new Date().toISOString(),
  });
  return res.data.data;
}
