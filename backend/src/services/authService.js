import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User, RefreshSession } from '../models/index.js';
import { ApiError, durationToMs } from '../utils/helpers.js';

const ROUNDS = env.isTest ? 4 : 12;
const MAX_FAILED = 5;
const LOCK_MS = 15 * 60000;
const ROTATION_GRACE_MS = 10000;
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', ROUNDS);

export const hashPassword = (password) => bcrypt.hash(password, ROUNDS);
const sha256 = (s) => crypto.createHmac('sha256', env.refreshSecret).update(s).digest('hex');

export const signAccess = (user, family) =>
  jwt.sign({ sub: String(user._id), role: user.role, sid: family }, env.accessSecret, { expiresIn: env.accessExpiresIn });

export const verifyAccess = (token) => jwt.verify(token, env.accessSecret);

async function createSession(user, userAgent, family = crypto.randomUUID()) {
  const refreshToken = crypto.randomBytes(48).toString('base64url');
  const expiresAt = new Date(Date.now() + durationToMs(env.refreshExpiresIn));
  await RefreshSession.create({ user: user._id, family, tokenHash: sha256(refreshToken), expiresAt, userAgent });
  return { refreshToken, expiresAt, accessToken: signAccess(user, family) };
}

export async function login({ email, password, portal }, userAgent) {
  const user = await User.findOne({ email }).select('+passwordHash +failedLogins +lockUntil');
  if (user?.lockUntil > new Date()) {
    throw new ApiError(429, 'Too many failed attempts. Try again in 15 minutes.', 'ACCOUNT_LOCKED');
  }
  const valid = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
  if (!user || !valid || (portal && user.role !== portal)) {
    if (user && !valid) {
      user.failedLogins += 1;
      if (user.failedLogins >= MAX_FAILED) {
        user.lockUntil = new Date(Date.now() + LOCK_MS);
        user.failedLogins = 0;
      }
      await user.save();
    }
    throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }
  if (user.status !== 'active') throw new ApiError(403, 'This account has been deactivated', 'ACCOUNT_DISABLED');

  user.failedLogins = 0;
  user.lockUntil = undefined;
  user.lastLogin = new Date();
  await user.save();
  return { user, ...(await createSession(user, userAgent)) };
}

export async function refresh(token, userAgent) {
  if (!token) throw new ApiError(401, 'Session expired. Please log in again.', 'NO_SESSION');
  const session = await RefreshSession.findOne({ tokenHash: sha256(token) });
  if (!session || session.expiresAt < new Date() || session.revokedAt) {
    throw new ApiError(401, 'Session expired. Please log in again.', 'SESSION_INVALID');
  }
  // Claim the token atomically so that it can only be rotated once.
  const claimed = await RefreshSession.findOneAndUpdate(
    { _id: session._id, rotatedAt: null },
    { rotatedAt: new Date() },
  );
  if (!claimed) {
    const rotatedAt = (await RefreshSession.findById(session._id)).rotatedAt;
    if (Date.now() - rotatedAt.getTime() < ROTATION_GRACE_MS) {
      throw new ApiError(409, 'Session is being refreshed, retry shortly', 'REFRESH_RACE');
    }
    await revokeFamily(session.family); // token reuse: assume theft
    throw new ApiError(401, 'Session revoked. Please log in again.', 'TOKEN_REUSE');
  }
  const user = await User.findById(session.user);
  if (!user || user.status !== 'active') {
    await revokeFamily(session.family);
    throw new ApiError(403, 'This account has been deactivated', 'ACCOUNT_DISABLED');
  }
  return { user, ...(await createSession(user, userAgent, session.family)) };
}

export const revokeFamily = (family) => RefreshSession.updateMany({ family, revokedAt: null }, { revokedAt: new Date() });
export const revokeAllSessions = (userId) => RefreshSession.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });

export async function logout(token) {
  if (!token) return;
  const session = await RefreshSession.findOne({ tokenHash: sha256(token) });
  if (session) await revokeFamily(session.family);
}

/** Resolves a bearer token to a live, active user. Used by HTTP and sockets. */
export async function authenticateToken(token) {
  let payload;
  try {
    payload = verifyAccess(token);
  } catch (err) {
    throw new ApiError(401, 'Invalid or expired token', err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID');
  }
  const [user, session] = await Promise.all([
    User.findById(payload.sub),
    RefreshSession.exists({ family: payload.sid, revokedAt: null, expiresAt: { $gt: new Date() } }),
  ]);
  if (!user || user.status !== 'active') throw new ApiError(401, 'Account is not active', 'ACCOUNT_DISABLED');
  if (!session) throw new ApiError(401, 'Session has ended', 'SESSION_INVALID');
  return { user, family: payload.sid };
}

export async function changePassword(user, { currentPassword, newPassword }, family) {
  const doc = await User.findById(user._id).select('+passwordHash');
  if (!(await bcrypt.compare(currentPassword, doc.passwordHash))) {
    throw new ApiError(400, 'Current password is incorrect', 'WRONG_PASSWORD');
  }
  if (currentPassword === newPassword) throw new ApiError(400, 'New password must be different');
  doc.passwordHash = await hashPassword(newPassword);
  doc.mustChangePassword = false;
  doc.passwordChangedAt = new Date();
  await doc.save();
  await RefreshSession.updateMany({ user: doc._id, family: { $ne: family }, revokedAt: null }, { revokedAt: new Date() });
  return doc;
}
