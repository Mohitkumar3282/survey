import { AgentLocation } from '../models/index.js';
import { detectLostAgents } from '../services/locationService.js';
import { closeAbandonedSessions } from '../services/attendanceService.js';
import { getSettings } from '../services/common.js';

export async function purgeOldLocations() {
  const { locationRetentionDays } = await getSettings();
  const cutoff = new Date(Date.now() - locationRetentionDays * 86400000);
  const { deletedCount } = await AgentLocation.deleteMany({ serverTimestamp: { $lt: cutoff } });
  return deletedCount;
}

export function startJobs() {
  const run = (job) => () => job().catch((err) => console.error(`[job ${job.name}]`, err.message));
  const timers = [
    setInterval(run(detectLostAgents), 30000),
    setInterval(run(closeAbandonedSessions), 15 * 60000),
    setInterval(run(purgeOldLocations), 6 * 3600000),
  ];
  run(purgeOldLocations)();
  return () => timers.forEach(clearInterval);
}
