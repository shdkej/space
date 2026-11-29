import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionVisual } from '../src/model.js';

const now = Date.parse('2026-11-29T12:00:00Z');
const at = seconds => new Date(now + seconds * 1000).toISOString();
const working = extra => ({ state: 'working', startedAt: at(-300), observedAt: at(-30), phaseObservedAt: at(-10), ...extra });

test('explicit fresh phases have distinct research, planning and execution poses', () => {
  const research = sessionVisual(working({ phase: 'research' }), now, 1);
  const planning = sessionVisual(working({ phase: 'planning' }), now, 1);
  const execution = sessionVisual(working({ phase: 'execution' }), now, 1);
  assert.equal(research.label, '시장조사 중');
  assert.equal(planning.label, '기획 중');
  assert.equal(execution.label, '실행 중');
  assert.deepEqual([research.phase, planning.phase, execution.phase], ['research', 'planning', 'execution']);
  assert.notEqual(research.row, 0, 'research uses a standing pose with reading props instead of typing');
  assert.notEqual(planning.row, 0, 'planning uses a standing pose beside its board instead of typing');
  assert.equal(execution.row, 0);
});

test('phases never rotate with animation ticks or infer a stage from an unknown value', () => {
  for (const phase of ['research', 'planning', 'execution']) {
    for (const tick of [0, 5, 50, 500]) assert.equal(sessionVisual(working({ phase }), now, tick).phase, phase);
  }
  for (const phase of [undefined, null, 'development', 'approved', '<script>']) {
    const visual = sessionVisual(working({ phase }), now, 1);
    assert.equal(visual.label, '작업 중');
    assert.equal(visual.phase, undefined);
  }
});

test('phase evidence must belong to this run and expire independently of source heartbeats', () => {
  const invalid = [
    { phaseObservedAt: undefined }, { phaseObservedAt: 'not-a-date' },
    { startedAt: undefined }, { phaseObservedAt: at(-301) },
    { startedAt: at(-900), phaseObservedAt: at(-721) },
    { phaseObservedAt: at(61) },
  ];
  for (const extra of invalid) assert.equal(sessionVisual(working({ phase: 'research', ...extra }), now).phase, undefined);
  const phase = working({ phase: 'research', startedAt: at(-900), phaseObservedAt: at(-720), observedAt: at(-750) });
  assert.equal(sessionVisual(phase, now).phase, 'research', 'a phase marker may be later than the last tool observation');
  assert.equal(sessionVisual(phase, now + 1000).phase, undefined);
});

test('waiting, blocked, ended and lifecycle events override any phase marker', () => {
  for (const state of ['waiting', 'blocked', 'ended', 'idle', 'unknown', 'reporting']) {
    assert.equal(sessionVisual(working({ state, phase: 'planning' }), now).phase, undefined);
  }
  for (const type of ['arrived', 'departed', 'reported']) {
    assert.equal(sessionVisual(working({ phase: 'research' }), now, 1, { type }).phase, undefined);
  }
});
