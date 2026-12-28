import { env } from '../config/env.js';
import { AgentProfile, User } from '../models/index.js';
import * as auth from '../services/authService.js';
import { audit } from '../services/common.js';
import { imageUrl } from '../services/storageService.js';
import { ok } from '../utils/helpers.js';

const COOKIE = 'vc_refresh';
const cookieOptions = () => ({
  httpOnly: true,
  secure: env.isProd || env.cookieSameSite === 'none',
  sameSite: env.cookieSameSite,
  path: '/api/v1/auth',
});

async function presentUser(user) {
  const doc = await User.findById(user._id).populate('profilePhoto');
  const data = doc.toJSON();
  data.photoUrl = imageUrl(doc.profilePhoto);
  delete data.profilePhoto;
  if (doc.role === 'agent') {
    data.profile = await AgentProfile.findOne({ user: doc._id }).populate('assignedAreas', 'name city').lean();
  }
  return data;
}

async function startSession(res, result) {
  res.cookie(COOKIE, result.refreshToken, { ...cookieOptions(), expires: result.expiresAt });
  ok(res, { accessToken: result.accessToken, user: await presentUser(result.user) });
}

export async function login(req, res) {
  const result = await auth.login(req.body, req.get('user-agent'));
  req.user = result.user;
  await audit(req, 'auth.login', 'User', result.user._id, `${result.user.role} signed in`);
  await startSession(res, result);
}

export async function refresh(req, res) {
  await startSession(res, await auth.refresh(req.cookies?.[COOKIE], req.get('user-agent')));
}

export async function logout(req, res) {
  await auth.logout(req.cookies?.[COOKIE]);
  res.clearCookie(COOKIE, cookieOptions());
  ok(res, { loggedOut: true });
}

export async function me(req, res) {
  ok(res, await presentUser(req.user));
}

export async function changePassword(req, res) {
  await auth.changePassword(req.user, req.body, req.sessionFamily);
  await audit(req, 'auth.change_password', 'User', req.user._id);
  ok(res, await presentUser(req.user));
}
