/** Dashboards, reports, notifications, uploads, settings and audit logs. */
import path from 'node:path';
import { env } from '../config/env.js';
import { AuditLog, Notification, SystemSettings, Upload } from '../models/index.js';
import * as reports from '../services/reportService.js';
import { audit, getSettings } from '../services/common.js';
import { checkSignature, imageUrl, saveImage, useCloudinary } from '../services/storageService.js';
import { ApiError, ok, pageMeta, paging, istDay, escapeRegex } from '../utils/helpers.js';

export async function adminDashboard(_req, res) {
  ok(res, await reports.adminDashboard());
}
export async function agentDashboard(req, res) {
  ok(res, await reports.agentDashboard(req.user));
}
export async function surveyReport(req, res) {
  ok(res, await reports.surveyReport(req.query, req.user));
}
export async function agentReport(req, res) {
  ok(res, await reports.agentReport(req.query));
}
export async function attendanceReport(req, res) {
  ok(res, await reports.attendanceReport(req.query));
}

export async function exportReport(req, res) {
  const { type = 'surveys', format = 'csv', includeContacts } = req.query;
  if (!reports.EXPORT_TYPES.includes(type) || !['csv', 'xlsx'].includes(format)) throw new ApiError(400, 'Unsupported export type or format');
  const contacts = includeContacts === 'true';
  const buffer = await reports.buildExport(type, format, req.query, req.user, contacts);
  await audit(req, 'report.export', 'Report', type, `${format} export${contacts ? ' including contact numbers' : ''}`);
  res.set({
    'Content-Type': format === 'csv' ? 'text/csv; charset=utf-8' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="${type}-${istDay()}.${format}"`,
  });
  res.send(buffer);
}

// ---------- Notifications ----------
export async function notifications(req, res) {
  const { page, limit, skip } = paging(req.query);
  const filter = { recipient: req.user._id, ...(req.query.unread === 'true' && { read: false }) };
  const [items, total, unread] = await Promise.all([
    Notification.find(filter).sort('-createdAt').skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: req.user._id, read: false }),
  ]);
  ok(res, items, { ...pageMeta(page, limit, total), unread });
}
export async function readNotification(req, res) {
  const doc = await Notification.findOneAndUpdate({ _id: req.params.id, recipient: req.user._id }, { read: true }, { returnDocument: 'after' });
  if (!doc) throw new ApiError(404, 'Notification not found', 'NOT_FOUND');
  ok(res, doc);
}
export async function readAllNotifications(req, res) {
  await Notification.updateMany({ recipient: req.user._id, read: false }, { read: true });
  ok(res, { done: true });
}

// ---------- Uploads ----------
export async function upload(req, res) {
  if (!req.file) throw new ApiError(400, 'No image was uploaded');
  const doc = await saveImage(req.file, req.user._id);
  ok(res, { _id: doc._id, url: imageUrl(doc) }, undefined, 201);
}

export async function file(req, res) {
  if (useCloudinary || !checkSignature(req.params.id, req.query.exp, req.query.sig)) {
    throw new ApiError(403, 'This image link is invalid or has expired', 'FORBIDDEN');
  }
  const doc = await Upload.findById(req.params.id);
  if (!doc) throw new ApiError(404, 'Image not found', 'NOT_FOUND');
  res.set({
    'Content-Type': doc.mimeType,
    'Cache-Control': 'private, max-age=3600',
    'Cross-Origin-Resource-Policy': 'cross-origin',
  });
  res.sendFile(path.join(env.uploadDir, path.basename(doc.key)), { dotfiles: 'allow' });
}

// ---------- Settings and audit ----------
export async function settings(_req, res) {
  ok(res, await getSettings());
}
export async function updateSettings(req, res) {
  await getSettings();
  const doc = await SystemSettings.findOneAndUpdate({ key: 'system' }, req.body, { returnDocument: 'after', runValidators: true });
  await audit(req, 'settings.update', 'SystemSettings', doc._id, JSON.stringify(req.body));
  ok(res, doc);
}
export async function auditLogs(req, res) {
  const { page, limit, skip } = paging(req.query);
  const filter = {};
  if (req.query.resourceId) filter.resourceId = req.query.resourceId;
  if (req.query.search) {
    const re = new RegExp(escapeRegex(req.query.search.slice(0, 80)), 'i');
    filter.$or = [{ action: re }, { userName: re }, { summary: re }];
  }
  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort('-createdAt').skip(skip).limit(limit),
    AuditLog.countDocuments(filter),
  ]);
  ok(res, items, pageMeta(page, limit, total));
}
