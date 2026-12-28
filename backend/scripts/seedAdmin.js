/** Creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD. Safe to run repeatedly. */
import { env } from '../src/config/env.js';
import { connectDb, disconnectDb } from '../src/config/db.js';
import { User } from '../src/models/index.js';
import { hashPassword } from '../src/services/authService.js';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;

if (!email || !password || password.length < 10) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 10 characters) in backend/.env');
  process.exit(1);
}

await connectDb(env.mongoUri);
if (await User.exists({ email })) {
  console.log(`An account for ${email} already exists; nothing changed.`);
} else {
  await User.create({ name: process.env.ADMIN_NAME || 'Administrator', email, role: 'admin', passwordHash: await hashPassword(password) });
  console.log(`Admin ${email} created.`);
}
await disconnectDb();
