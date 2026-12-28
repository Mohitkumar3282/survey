import { AuditLog, Notification, SystemSettings, Counter, User } from '../models/index.js';
import { emitToUser } from './realtime.js';

export const getSettings = () =>
  SystemSettings.findOneAndUpdate(
    { key: 'system' },
    { $setOnInsert: { key: 'system' } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  ).lean();

export async function nextSequence(name) {
  const doc = await Counter.findByIdAndUpdate(name, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  return doc.seq;
}

export function audit(req, action, resourceType, resourceId, summary) {
  return AuditLog.create({
    user: req?.user?._id,
    userName: req?.user?.name || 'System',
    action,
    resourceType,
    resourceId: resourceId ? String(resourceId) : undefined,
    summary,
    ip: req?.ip,
  }).catch((err) => console.error('[audit]', err.message));
}

export async function notify(recipients, { title, message, type, link }) {
  try {
    const docs = await Notification.insertMany(
      [recipients].flat().map((recipient) => ({ recipient, title, message, type, link })),
    );
    docs.forEach((d) => emitToUser(String(d.recipient), 'notification:new', d.toObject()));
  } catch (err) {
    console.error('[notify]', err.message);
  }
}

export async function notifyAdmins(payload) {
  const admins = await User.find({ role: 'admin', status: 'active' }).distinct('_id');
  await notify(admins, payload);
}
