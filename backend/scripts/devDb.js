/**
 * Local development database: runs a real mongod on port 27017 with data kept in backend/.data.
 * Not for production; use MongoDB Atlas or a managed server there.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';

const dbPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.data');
fs.mkdirSync(dbPath, { recursive: true });

const server = await MongoMemoryServer.create({ instance: { port: 27017, dbPath, storageEngine: 'wiredTiger' } });
console.log(`MongoDB running at ${server.getUri()} (data in ${dbPath}). Press Ctrl+C to stop.`);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await server.stop({ doCleanup: false });
    process.exit(0);
  });
}
setInterval(() => {}, 1 << 30);
