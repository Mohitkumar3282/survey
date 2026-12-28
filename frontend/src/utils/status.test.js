import test from 'node:test';
import assert from 'node:assert/strict';
import { agentState } from './status.js';

const thresholds = { maxAge: 30, staleAfter: 120, maxAccuracy: 100 };
const seen = (seconds) => new Date(Date.now() - seconds * 1000);

test('an old location is never reported as live', () => {
  const base = { dutyStatus: 'on', accuracy: 10 };
  assert.equal(agentState({ ...base, lastSeen: seen(5) }, thresholds), 'live');
  assert.equal(agentState({ ...base, lastSeen: seen(60) }, thresholds), 'delayed');
  assert.equal(agentState({ ...base, lastSeen: seen(600) }, thresholds), 'lost');
  assert.equal(agentState({ ...base, accuracy: 500, lastSeen: seen(5) }, thresholds), 'delayed');
  assert.equal(agentState({ dutyStatus: 'off', lastSeen: seen(5) }, thresholds), 'off');
});
