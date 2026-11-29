import test from 'node:test';
import assert from 'node:assert/strict';
import * as model from '../src/model.js';

const now = Date.parse('2026-11-29T12:00:00Z');
const at = seconds => new Date(now + seconds * 1000).toISOString();
const ok = { state: 'ok', observedAt: at(0) };
const resident = (agentId, provider = 'openclaw') => ({ id: `resident:${agentId}`, agentId, provider, name: agentId === 'genie-remote' ? '지니 · 원격' : '피오', kind: 'agent', floor: 1, observedAt: at(0) });
const run = (id, agentId, provider) => ({ id, agentId, provider, name: agentId, floor: 1, state: 'working', startedAt: at(-60), observedAt: at(0) });
const snapshot = (extra = {}) => model.normalizeSnapshot({ schemaVersion: 1, observedAt: at(0), residents: [resident('genie'), resident('genie-remote', 'hermes')], sessions: [], sources: { residents: ok, sessions: ok, openclawSessions: ok, codexSessions: ok, hermesSessions: ok }, ...extra });

test('remote Genie binds its own provider without replacing Pio or duplicating an active person', () => {
  const data = snapshot({ sessions: [run('pio', 'genie', 'openclaw'), run('remote', 'genie-remote', 'hermes')] });
  const room = model.floorOccupancy(data, [], 1, now);
  assert.equal(room.count, 2);
  assert.equal(room.sessionCount, 2);
  const remote = room.seated.find(actor => actor.agentId === 'genie-remote');
  assert.equal(remote.provider, 'hermes');
  assert.equal(remote.sessionId, 'remote');
  assert.equal(room.seated.find(actor => actor.agentId === 'genie').sessionId, 'pio');
});

test('failed Hermes observations freeze only remote work and cannot fall back to a healthy local source', () => {
  const data = snapshot({ sessions: [run('pio', 'genie', 'openclaw'), run('remote', 'genie-remote', 'hermes')] });
  data.sources.sessions = { ...ok, state: 'partial' };
  data.sources.hermesSessions = { ...ok, state: 'unknown' };
  assert.equal(model.freshness(data, now).live, true);
  const room = model.floorOccupancy(data, [], 1, now);
  assert.equal(room.sessionCount, 1);
  assert.equal(room.unknownSessionCount, 1);
  assert.equal(model.freshness(data, now, room.seated.find(actor => actor.provider === 'openclaw')).live, true);
  assert.equal(model.freshness(data, now, room.seated.find(actor => actor.provider === 'hermes')).live, false);
  delete data.sources.hermesSessions;
  assert.equal(model.freshness(data, now, data.sessions[1]).live, false);
});

test('healthy remote activity is independent of failed local sessions and local roster', () => {
  const data = snapshot({ sessions: [run('remote', 'genie-remote', 'hermes')] });
  for (const key of ['residents', 'openclawSessions', 'codexSessions']) data.sources[key] = { ...ok, state: 'unknown' };
  data.sources.sessions = { ...ok, state: 'partial' };
  assert.equal(model.freshness(data, now).live, true);
  const remote = model.floorOccupancy(data, [], 1, now).seated.find(actor => actor.provider === 'hermes');
  assert.equal(model.freshness(data, now, remote).live, true);
});

test('failed remote source retains its last resident and session without refreshing evidence; recovery clears ended work', () => {
  const previous = snapshot({ sessions: [run('remote', 'genie-remote', 'hermes')] });
  const next = snapshot({ residents: [resident('genie')], observedAt: at(60) });
  next.sources.hermesSessions = { state: 'unknown', observedAt: at(0) };
  next.sources.sessions = { ...ok, state: 'partial' };
  const merged = model.mergeSnapshot(previous, next, now + 60_000);
  assert.equal(merged.residents.length, 2);
  assert.equal(merged.sessions[0].observedAt, at(0));
  assert.equal(model.freshness(merged, now + 60_000, merged.sessions[0]).live, false);
  assert.equal(model.mergeSnapshot(merged, snapshot(), now).sessions.length, 0);
  const idle = model.floorOccupancy(snapshot(), [], 1, now).seated.find(actor => actor.agentId === 'genie-remote');
  assert.equal(model.sessionVisual(idle, now).label, '대기 중');
  assert.equal(model.sessionVisual(idle, now, 7).col, 0, 'remote waiting never uses the sleeping frame');
});

test('recent floor activity is sorted, bounded, deduplicated and expires after 24 hours without lifecycle replay', () => {
  const activity = Array.from({ length: 10 }, (_, i) => ({ id: `a${i}`, agentId: 'genie-remote', name: '지니 · 원격', floor: 1, label: '응답 종료', occurredAt: at(-i * 60) }));
  activity.push(activity[0], { ...activity[0], id: 'old', occurredAt: at(-86_401) }, { ...activity[0], id: 'future', occurredAt: at(61) }, { ...activity[0], id: 'other-floor', floor: 2 });
  const data = snapshot({ activity });
  assert.deepEqual(model.recentActivity(data, 1, now).map(event => event.id), ['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7']);
  assert.deepEqual(model.advanceSnapshot(null, data, now).events, []);
});
