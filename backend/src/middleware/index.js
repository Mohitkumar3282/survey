import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { authenticateToken } from '../services/authService.js';
import { ApiError } from '../utils/helpers.js';

/** Routes a user with a temporary password may still call. */
const PASSWORD_EXEMPT = ['/api/v1/auth/me', '/api/v1/auth/change-password', '/api/v1/auth/logout'];

export async function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) throw new ApiError(401, 'Authentication required', 'NO_TOKEN');
  const { user, family } = await authenticateToken(header.slice(7));
  req.user = user;
  req.sessionFamily = family;
  if (user.mustChangePassword && !PASSWORD_EXEMPT.includes(req.originalUrl.split('?')[0])) {
    throw new ApiError(403, 'You must change your temporary password first', 'PASSWORD_CHANGE_REQUIRED');
  }
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) throw new ApiError(403, 'You do not have permission to do this', 'FORBIDDEN');
  next();
};

export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw new ApiError(422, details.map((d) => `${d.field}: ${d.message}`).join('; '), 'VALIDATION_ERROR', details);
  }
  if (source === 'body') {
    req.rawBody = req.body ?? {};
    req.body = result.data;
  }
  next();
};

export function validateId(req, _res, next, id) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(404, 'Resource not found', 'NOT_FOUND');
  next();
}

/** Blocks MongoDB operator injection ($ne, $gt, dotted keys) in bodies and query strings. */
function assertClean(value, depth = 0) {
  if (!value || typeof value !== 'object') return;
  if (depth > 8) throw new ApiError(400, 'Input is nested too deeply');
  for (const [key, child] of Object.entries(value)) {
    if (key.startsWith('$') || key.includes('.') || key === '__proto__') throw new ApiError(400, `Illegal field name: ${key}`, 'ILLEGAL_INPUT');
    assertClean(child, depth + 1);
  }
}

export function sanitize(req, _res, next) {
  assertClean(req.body);
  assertClean(req.query);
  for (const v of Object.values(req.query)) {
    if (typeof v !== 'string') throw new ApiError(400, 'Query parameters must be single values', 'ILLEGAL_INPUT');
  }
  next();
}

/** CSRF protection for the cookie-authenticated endpoints (refresh / logout). */
export function csrfGuard(req, _res, next) {
  const origin = req.headers.origin;
  if (req.headers['x-requested-with'] !== 'VyaparConnect' || (origin && !env.frontendUrls.includes(origin))) {
    throw new ApiError(403, 'Request blocked by CSRF protection', 'CSRF');
  }
  next();
}

const limiter = (windowMs, limit, message, options = {}) =>
  rateLimit({
    ...options,
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.isTest,
    message: { success: false, error: { message, code: 'RATE_LIMITED' } },
  });

export const apiLimiter = limiter(15 * 60000, 2000, 'Too many requests, please slow down');
export const loginLimiter = limiter(15 * 60000, 20, 'Too many failed attempts, try again later', {
  // Only failures count: many agents can share one mobile-carrier IP address.
  skipSuccessfulRequests: true,
});

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
}).single('image');

export function notFound(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.path}`, 'NOT_FOUND'));
}

export function errorHandler(err, _req, res, _next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message;
  let code = err.code;
  if (err instanceof mongoose.Error.ValidationError) [status, code] = [422, 'VALIDATION_ERROR'];
  else if (err instanceof mongoose.Error.CastError) [status, message, code] = [400, `Invalid ${err.path}`, 'INVALID_VALUE'];
  else if (err.code === 11000) {
    [status, code] = [409, 'DUPLICATE'];
    message = `A record with this ${Object.keys(err.keyValue || { value: 1 }).join(', ')} already exists`;
  } else if (err instanceof multer.MulterError) [status, code] = [400, 'UPLOAD_ERROR'];
  if (status >= 500) {
    console.error(err);
    if (env.isProd) message = 'Something went wrong';
  }
  res.status(status).json({
    success: false,
    error: { message, code: typeof code === 'string' ? code : 'ERROR', ...(err.details && { details: err.details }) },
  });
}
