import test from 'node:test';
import assert from 'node:assert/strict';
import * as feed from '../src/activity-feed.js';
import { knownSource, advanceSnapshot } from '../src/model.js';

const base = { schemaVersion: 1, observedAt: '2026-11-29T13:00:00Z', residents: [], sessions: [], events: [], activity: [],
  sources: { sessions: { state: 'ok', observedAt: '2026-11-29T13:00:00Z' }, metrics: { state: 'ok', observedAt: '2026-11-29T13:00:00Z' } },
  projects: [{ id: 'p', observedAt: '2026-11-29T13:00:00Z' }], tasks: [{ id: 'approved-plan', status: 'active' }], questions: [], strategy: {}, day: {} };
const fast = { schemaVersion: 1, observedAt: '2026-11-29T13:06:00Z', cadenceSeconds: 30, staleAfterSeconds: 90,
  residents: [{ id: 'resident:main', agentId: 'main', floor: 3, kind: 'agent' }], sessions: [{ id: 's', agentId: 'main', provider: 'openclaw', floor: 3, state: 'working', observedAt: '2026-11-29T13:05:58Z' }],
  events: [], activity: [], sources: { sessions: { state: 'ok', observedAt: '2026-11-29T13:06:00Z' }, openclawSessions: { state: 'ok', observedAt: '2026-11-29T13:06:00Z' }, residents: { state: 'ok', observedAt: '2026-11-29T13:06:00Z' } } };

test('fast activity replaces only runtime fields and preserves metric/task observation times', () => {
  assert.equal(typeof feed.composeOfficeSnapshot, 'function');
  const next = feed.composeOfficeSnapshot(base, fast);
  assert.deepEqual(next.sessions, fast.sessions);
  assert.equal(next.observedAt, fast.observedAt);
  assert.deepEqual(next.projects, base.projects);
  assert.deepEqual(next.sources.metrics, base.sources.metrics);
  assert.deepEqual(next.tasks, base.tasks);
  assert.equal(next.sources.openclawSessions.staleAfterSeconds, 90);
  assert.equal(next.sessions[0].observedAt, fast.sessions[0].observedAt);
});
test('failed fast fetch keeps the last pose evidence but marks execution sources unknown', () => {
  assert.equal(typeof feed.composeOfficeSnapshot, 'function');
  const next = feed.composeOfficeSnapshot(base, fast, true);
  assert.deepEqual(next.sessions, fast.sessions);
  assert.equal(next.sources.openclawSessions.state, 'unknown');
  assert.equal(next.sources.openclawSessions.observedAt, fast.observedAt);
  assert.deepEqual(next.sources.metrics, base.sources.metrics);
});
test('fast feed cannot override slow metrics, questions, plans or strategy', () => {
  assert.equal(typeof feed.composeOfficeSnapshot, 'function');
  const next = feed.composeOfficeSnapshot(base, { ...fast, projects: [{ id: 'bad' }], tasks: [], questions: [{ id: 'bad' }], sources: { ...fast.sources, metrics: { state: 'ok', observedAt: fast.observedAt } } });
  assert.deepEqual(next.projects, base.projects);
  assert.deepEqual(next.tasks, base.tasks);
  assert.deepEqual(next.questions, base.questions);
  assert.deepEqual(next.sources.metrics, base.sources.metrics);
});
test('activity can render without slow feed, and absent activity preserves legacy source', () => {
  assert.equal(typeof feed.composeOfficeSnapshot, 'function');
  assert.deepEqual(feed.composeOfficeSnapshot(base, null), base);
  const next = feed.composeOfficeSnapshot(null, fast);
  assert.deepEqual(next.tasks, []);
  assert.deepEqual(next.sessions, fast.sessions);
});
test('first activity outage never silently presents slow sessions as current activity', () => {
  const next = feed.composeOfficeSnapshot(base, null, true);
  assert.equal(next.sources.sessions.state, 'unknown');
  assert.deepEqual(next.projects, base.projects);
});
test('stalled activity does not make freshly collected tasks stale', () => {
  const now = Date.parse('2026-11-29T13:20:00Z');
  const current = { ...base, observedAt: new Date(now).toISOString(), sources: { ...base.sources, tasks: { state: 'ok', observedAt: new Date(now).toISOString() } } };
  const next = feed.composeOfficeSnapshot(current, fast, true);
  assert.equal(knownSource(next, 'tasks', now), true);
  assert.equal(next.activityObservedAt, fast.observedAt);
});
test('activity event cursor is independent of a newer slow snapshot', () => {
  const observedAt = '2026-11-29T13:06:05Z';
  const next = feed.composeOfficeSnapshot({ ...base, observedAt }, fast);
  const update = advanceSnapshot(null, next, Date.parse(observedAt));
  assert.equal(update.ledger.time, Date.parse(fast.observedAt));
});
test('a newly discovered event on the previous collection second animates exactly once', () => {
  const initial = feed.composeOfficeSnapshot(base, fast);
  const before = advanceSnapshot(null, initial, Date.parse(fast.observedAt));
  const event = { id: 'edge-start', sessionId: 's', type: 'arrived', occurredAt: fast.observedAt };
  const later = { ...fast, observedAt: '2026-11-29T13:06:30Z', events: [event] };
  const next = feed.composeOfficeSnapshot(base, later);
  const update = advanceSnapshot(before.ledger, next, Date.parse(later.observedAt));
  assert.deepEqual(update.events, [event]);
  assert.deepEqual(advanceSnapshot(update.ledger, next, Date.parse(later.observedAt)).events, []);
});
