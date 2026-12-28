import http from 'node:http';
import { env } from './config/env.js';
import { connectDb, disconnectDb } from './config/db.js';
import { createApp } from './app.js';
import { createSocketServer } from './sockets/index.js';
import { startJobs } from './jobs/index.js';

await connectDb(env.mongoUri).catch((err) => {
  console.error(`Could not connect to MongoDB: ${err.message}\nFor local development run "npm run db:dev" in another terminal.`);
  process.exit(1);
});

const server = http.createServer(createApp());
const io = createSocketServer(server);
const stopJobs = startJobs();

server.listen(env.port, () => console.log(`API listening on http://localhost:${env.port}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    stopJobs();
    io.close();
    await disconnectDb();
    process.exit(0);
  });
}
