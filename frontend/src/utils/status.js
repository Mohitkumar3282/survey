/** Freshness of an agent's last fix. Must match the server rule so that old points are never shown as live. */
export function agentState({ dutyStatus, lastSeen, accuracy }, thresholds, now = Date.now()) {
  if (dutyStatus !== 'on') return 'off';
  if (!lastSeen) return 'lost';
  const age = (now - new Date(lastSeen).getTime()) / 1000;
  if (age > thresholds.staleAfter) return 'lost';
  return age > thresholds.maxAge || accuracy > thresholds.maxAccuracy ? 'delayed' : 'live';
}
