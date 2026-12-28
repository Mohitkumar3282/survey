import { Schema, model, ref } from './shared.js';
import { env } from '../config/env.js';

const notificationSchema = new Schema(
  {
    recipient: ref('User', { required: true }),
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: { type: String, required: true },
    link: String,
    read: { type: Boolean, default: false },
  },
  { timestamps: true },
);
notificationSchema.index({ recipient: 1, read: 1, createdAt: -1 });

const auditSchema = new Schema(
  {
    user: ref('User'),
    userName: String,
    action: { type: String, required: true },
    resourceType: { type: String, required: true },
    resourceId: String,
    summary: String,
    ip: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
auditSchema.index({ createdAt: -1 });
auditSchema.index({ resourceType: 1, resourceId: 1 });

const sessionSchema = new Schema(
  {
    user: ref('User', { required: true, index: true }),
    family: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    revokedAt: Date,
    rotatedAt: Date,
    userAgent: String,
  },
  { timestamps: true },
);
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const settingsSchema = new Schema(
  {
    key: { type: String, default: 'system', unique: true },
    gpsMaxAccuracy: { type: Number, default: env.gpsMaxAccuracy },
    gpsMaxAge: { type: Number, default: env.gpsMaxAge },
    allowedSurveyDistance: { type: Number, default: 100 },
    trackingInterval: { type: Number, default: env.trackingInterval },
    staleAfter: { type: Number, default: 120 },
    minSurveyInterval: { type: Number, default: 180 },
    minSurveyDuration: { type: Number, default: 60 },
    maxTravelSpeedKmh: { type: Number, default: 90 },
    locationRetentionDays: { type: Number, default: 90 },
  },
  { timestamps: true },
);

const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });

const uploadSchema = new Schema(
  {
    owner: ref('User', { required: true, index: true }),
    provider: { type: String, enum: ['local', 'cloudinary'], required: true },
    key: { type: String, required: true },
    format: String,
    mimeType: String,
    size: Number,
    sha256: { type: String, index: true },
  },
  { timestamps: true },
);

export const Notification = model('Notification', notificationSchema);
export const AuditLog = model('AuditLog', auditSchema);
export const RefreshSession = model('RefreshSession', sessionSchema);
export const SystemSettings = model('SystemSettings', settingsSchema);
export const Counter = model('Counter', counterSchema);
export const Upload = model('Upload', uploadSchema);
