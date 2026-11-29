import test from 'node:test';
import assert from 'node:assert/strict';
import * as model from '../src/model.js';

const now = Date.parse('2026-11-29T12:00:00Z');
const at = seconds => new Date(now + seconds * 1000).toISOString();
const ok = { state: 'ok', observedAt: at(0) };
const run = (id, provider, agentId = provider) => ({ id, provider, agentId, name: agentId, floor: 1, state: 'working', startedAt: at(-60), observedAt: at(0) });
const raw = extra => model.normalizeSnapshot({ schemaVersion: 1, observedAt: at(0), sources: { sessions: ok, residents: ok, openclawSessions: ok, codexSessions: ok, hermesSessions: ok }, ...extra });
const view = data => { assert.equal(typeof model.officeSnapshot, 'function', 'Office needs a shared display filter'); return model.officeSnapshot(data, now); };

test('Office excludes Codex from people, counts, events, history and linked questions without changing the source', () => {
  const input = raw({ residents: [{ id: 'resident:codex', agentId: 'codex', kind: 'agent', floor: 1, observedAt: at(0) }], sessions: [run('opaque-codex', 'codex'), run('pio', 'openclaw', 'genie'), run('remote', 'hermes', 'genie-remote')], events: [{ id: 'event-code', sessionId: 'opaque-codex', type: 'arrived', occurredAt: at(-30) }, { id: 'event-remote', sessionId: 'remote', type: 'arrived', occurredAt: at(-30) }], activity: [{ id: 'event-code', floor: 1, label: '실행 시작', occurredAt: at(-30) }, { id: 'codex:old-history', floor: 1, label: '실행 종료', occurredAt: at(-50) }, { id: 'event-remote', floor: 1, label: '실행 시작', occurredAt: at(-30) }], questions: [{ id: 'code-question', sessionId: 'opaque-codex' }, { id: 'general-question', sessionId: null }] });
  const saved = structuredClone(input);
  const data = view(input);
  assert.deepEqual(model.officeActors(data, [], now).map(s => s.agentId), ['genie', 'genie-remote']);
  assert.equal(model.floorOccupancy(data, [], 1, now).sessionCount, 2);
  assert.equal(model.runtimeSessionCounts(data, now).workingCount, 2);
  assert.deepEqual(data.events.map(e => e.id), ['event-remote']);
  assert.deepEqual(model.recentActivity(data, 1, now).map(e => e.id), ['event-remote']);
  assert.deepEqual(data.questions.map(q => q.id), ['general-question']);
  assert.deepEqual(input, saved);
});

test('a hidden Codex source neither warns about nor masks the visible providers', () => {
  const input = raw({ sources: { sessions: { ...ok, state: 'partial' }, openclawSessions: ok, hermesSessions: ok, codexSessions: { state: 'unknown', observedAt: null } } });
  assert.equal(model.freshness(view(input), now).partial, false);
  input.sources.codexSessions = ok;
  input.sources.openclawSessions = { state: 'unknown', observedAt: null };
  input.sources.hermesSessions = { ...ok, observedAt: at(-721) };
  assert.equal(model.freshness(view(input), now).live, false);
});

test('a later failed Codex collection cannot restore previously hidden sessions', () => {
  const previous = view(raw({ sessions: [run('codex:one', 'codex')] }));
  const next = view(raw({ observedAt: at(30), sources: { sessions: { ...ok, state: 'partial' }, openclawSessions: ok, codexSessions: { state: 'unknown', observedAt: null } } }));
  assert.deepEqual(model.mergeSnapshot(previous, next, now).sessions, []);
});

test('remote Genie has a dedicated human sprite independent of Pio and the generic robot', () => {
  const remote = model.characterAsset({ agentId: 'genie-remote', provider: 'hermes' });
  assert.notEqual(remote, model.characterAsset({ agentId: 'codex' }));
  assert.notEqual(remote, model.characterAsset({ agentId: 'genie' }));
});
