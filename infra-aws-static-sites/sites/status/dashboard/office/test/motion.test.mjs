import test from 'node:test';
import assert from 'node:assert/strict';
import * as model from '../src/model.js';

const now = Date.parse('2026-11-29T12:00:00Z');
const at = seconds => new Date(now + seconds * 1000).toISOString();
const ok = seconds => ({ state: 'ok', observedAt: at(seconds) });
const run = (id, provider = 'openclaw', state = 'working') => ({ id, agentId: provider === 'hermes' ? 'genie-remote' : 'main', provider, floor: 3, state, startedAt: at(5), observedAt: at(20) });
const feed = (seconds = 0, extra = {}) => model.normalizeSnapshot({ schemaVersion: 1, observedAt: at(seconds), sources: { sessions: ok(seconds), residents: ok(seconds), openclawSessions: ok(seconds), hermesSessions: ok(seconds) }, sessions: [], ...extra });

test('a resident moves on observed execution boundaries and stays registered after the run', () => {
  const finished = run('one', 'openclaw', 'ended');
  const data = feed(20, { residents: [{ id: 'resident:main', agentId: 'main', kind: 'agent', floor: 3, observedAt: at(20) }], sessions: [finished] });
  const event = { id: 'end', sessionId: 'one', type: 'departed', occurredAt: at(19) };
  const queue = [{ session: finished, events: [event] }];
  const actor = model.officeActors(data, queue, now + 20_000)[0];
  assert.equal(model.actorEvent(actor, queue)?.id, 'end');
  assert.equal(actor.state, 'idle');
  assert.equal(model.officeActors(data, [], now + 20_000)[0].id, actor.id);
  assert.equal(model.sessionVisual(actor, now, 0, event).label, '실행 종료');
});

test('blocked work does not type, waiting does not claim progress and a start is not daily attendance', () => {
  const blocked = model.sessionVisual({ state: 'blocked' }, now, 1);
  assert.notEqual(blocked.row, 0);
  assert.equal(blocked.label, '도움 필요');
  assert.deepEqual(model.sessionVisual({ state: 'blocked' }, now, 2), blocked);
  assert.equal(model.sessionVisual({ state: 'working' }, now, 2).row, 0);
  assert.equal(model.sessionVisual({ state: 'waiting' }, now, 2).label, '대기 중');
  assert.equal(model.sessionVisual({ state: 'working' }, now, 2, { type: 'arrived' }).label, '작업 시작');
});

test('healthy local events animate while the remote source fails, without replay on remote recovery', () => {
  const initial = model.advanceSnapshot(null, feed(), now);
  const local = run('local');
  const remote = run('remote', 'hermes');
  const next = feed(20, { sessions: [local, remote], events: [
    { id: 'local-start', sessionId: local.id, type: 'arrived', occurredAt: at(5) },
    { id: 'remote-start', sessionId: remote.id, type: 'arrived', occurredAt: at(5) },
  ] });
  next.sources.hermesSessions = { state: 'unknown', observedAt: at(0) };
  next.sources.sessions.state = 'partial';
  const update = model.advanceSnapshot(initial.ledger, next, now + 20_000);
  assert.deepEqual(update.events.map(e => e.id), ['local-start']);
  assert.equal(update.reset, false);
  assert.ok(update.resetSources.includes('hermesSessions'));
  const recovery = model.advanceSnapshot(update.ledger, feed(40, { sessions: [remote], events: [...next.events, { id: 'old-report', sessionId: remote.id, type: 'reported', occurredAt: at(30) }] }), now + 40_000);
  assert.deepEqual(recovery.events, []);
  assert.ok(recovery.resetSources.includes('hermesSessions'));
});

test('provider reset removes only its queued movements', () => {
  const queue = ['openclaw', 'hermes'].map(provider => ({ session: run(provider, provider), events: [{ id: provider, type: 'arrived' }], ticks: 1 }));
  const kept = model.enqueueSessionEvents(queue, [], [], ['hermesSessions']);
  assert.deepEqual(kept.map(item => item.session.provider), ['openclaw']);
});

test('resident rest and desk positions differ, and ending returns nearby without leaving the floor', () => {
  assert.equal(typeof model.actorPlacement, 'function');
  const layout = { seats: [[40, 60]], entrance: [10, 60] };
  const resident = { resident: true, state: 'idle' };
  const rest = model.actorPlacement(resident, layout, 0);
  const desk = model.actorPlacement({ ...resident, state: 'working' }, layout, 0);
  assert.notDeepEqual(rest.position, desk.position);
  assert.deepEqual(desk.position, layout.seats[0]);
  assert.equal(rest.motion, '');
  const start = model.actorPlacement(resident, layout, 0, { type: 'arrived' });
  assert.deepEqual(start.position, desk.position);
  assert.deepEqual(start.from, rest.position);
  const end = model.actorPlacement(resident, layout, 0, { type: 'departed' });
  assert.deepEqual(end.position, rest.position);
  assert.deepEqual(end.from, desk.position);
  assert.equal(end.motion, 'returning');
  assert.notDeepEqual(end.position, layout.entrance);
  const building = model.actorPlacement(resident, { ...layout, building: true, bottom: 62 }, 0);
  assert.ok(building.position[1] < 62);
  const question = model.actorPlacement(resident, { ...layout, queue: [[70, 60]] }, 0, { type: 'departed' }, {});
  assert.equal(question.motion, '', 'a pending decision never sends a resident outside');
});

test('fast activity expires on its own 90 second source TTL while per-run evidence retains the legacy limit', () => {
  const session = run('one');
  const data = feed(20, { sessions: [session] });
  data.sources.openclawSessions.staleAfterSeconds = 90;
  data.sources.hermesSessions.staleAfterSeconds = 90;
  const visible = model.officeSnapshot(data, now + 20_000);
  assert.equal(visible.sources.sessions.staleAfterSeconds, 90);
  assert.equal(model.freshness(visible, now + 110_000, session).live, true);
  assert.equal(model.freshness(visible, now + 111_000, session).live, false);
  assert.equal(model.freshness(visible, now + 111_000).live, false);
  assert.equal(model.observationState({ ...ok(0), staleAfterSeconds: 90 }, now + 91_000), 'stale');
  assert.equal(model.observationState({ ...ok(0), staleAfterSeconds: -1 }, now + 91_000), 'ok');
  const latest = feed(100, { sessions: [{ ...session, observedAt: at(-600) }] });
  latest.sources.openclawSessions.staleAfterSeconds = 90;
  assert.equal(model.freshness(latest, now + 100_000, latest.sessions[0]).live, true);
  assert.equal(model.freshness(latest, now + 121_000, latest.sessions[0]).live, false, 'heartbeat cannot refresh a stale run');
});
