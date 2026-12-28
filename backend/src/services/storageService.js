import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { Upload } from '../models/index.js';
import { ApiError } from '../utils/helpers.js';

const { cloudName, apiKey, apiSecret } = env.cloudinary;
export const useCloudinary = Boolean(cloudName && apiKey && apiSecret);
if (useCloudinary) cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });

const URL_TTL = 3600;

/** Trust the file's bytes, not the client-declared mime type. */
export function sniffImage(buf) {
  if (buf.length > 12) {
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
    if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
    if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

export async function saveImage(file, ownerId) {
  const type = sniffImage(file.buffer);
  if (!type) throw new ApiError(400, 'Only JPEG, PNG or WebP images are allowed', 'INVALID_FILE');
  const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
  let provider = 'local';
  let key;
  if (useCloudinary) {
    provider = 'cloudinary';
    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: 'vyapar-connect', type: 'authenticated', resource_type: 'image' }, (e, r) => (e ? reject(e) : resolve(r)))
        .end(file.buffer);
    });
    key = result.public_id;
  } else {
    key = `${crypto.randomUUID()}.${type.ext}`;
    await fs.mkdir(env.uploadDir, { recursive: true });
    await fs.writeFile(path.join(env.uploadDir, key), file.buffer);
  }
  return Upload.create({ owner: ownerId, provider, key, format: type.ext, mimeType: type.mime, size: file.size, sha256 });
}

const sign = (id, exp) => crypto.createHmac('sha256', env.accessSecret).update(`${id}.${exp}`).digest('base64url');

/** Short-lived signed URL. Only call this after the caller has been authorised to see the record. */
export function imageUrl(upload) {
  if (!upload?.key) return null;
  if (upload.provider === 'cloudinary') {
    return cloudinary.url(upload.key, { type: 'authenticated', sign_url: true, secure: true, format: upload.format });
  }
  const exp = Math.floor(Date.now() / 1000) + URL_TTL;
  return `/api/v1/uploads/files/${upload._id}?exp=${exp}&sig=${sign(upload._id, exp)}`;
}

export function checkSignature(id, exp, sig) {
  const expected = Buffer.from(sign(id, exp));
  const given = Buffer.from(String(sig || ''));
  return Number(exp) > Date.now() / 1000 && expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

export async function deleteImage(upload) {
  try {
    if (upload.provider === 'cloudinary') await cloudinary.uploader.destroy(upload.key, { type: 'authenticated' });
    else await fs.rm(path.join(env.uploadDir, path.basename(upload.key)), { force: true });
    await Upload.deleteOne({ _id: upload._id });
  } catch (err) {
    console.error('[storage] delete failed', err.message);
  }
}
