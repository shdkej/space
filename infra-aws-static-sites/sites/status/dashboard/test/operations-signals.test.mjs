import assert from "node:assert/strict";
import test from "node:test";
import { operationsSignals } from "../src/operationsSignals.js";
import { attentionItems } from "../src/attention.js";

const now = Date.parse("2026-12-05T06:00:00Z");
const date = new Date(now).toISOString();
function healthy() {
  return {
    now, hasLoaded: true, data: { generatedAt: date, checks: [{ name: "Status", state: "ok" }] },
    live: { generatedAt: date, crons: [], roleWatchers: [],
      audit: { sections: ["role_watchers", "crons"].map(name => ({ name, state: "ok" })) },
      system: { knowledgeSource: { status: "ok", added24h: 0, added7d: 0 } } },
    workCounts: { observedAt: date, notion: { status: "ok", total: 0, withoutPlatform: 0 }, linear: { status: "ok", backlog: 0 } },
  };
}
const signals = input => operationsSignals({ ...input, attention: attentionItems(input) });

test("measured zero counts remain visible across a healthy home", () => {
  const regions = signals(healthy());
  assert.deepEqual(regions.map(row => row.state), ["ok", "ok", "ok"]);
  assert.deepEqual(regions[0].observations, [{ name: "Status", state: "ok" }]);
  assert.equal(regions[1].value, "관찰 역할 0개");
  assert.equal(regions[2].value, "자동 작업 0개");
});
test("one failing enabled job highlights only Loop and keeps its original evidence", () => {
  const input = healthy();
  input.live.crons = [{ id: "sample", name: "보고서 동기화", enabled: true, last_status: "error" }];
  const regions = signals(input);
  assert.deepEqual(regions.map(row => row.state), ["ok", "ok", "warn"]);
  assert.deepEqual(regions[2].observations, [{ name: "보고서 동기화", state: "warn" }]);
  assert.deepEqual(regions[2].details[0], { label: "보고서 동기화", value: "자동 작업 · 최근 실행 오류", view: "output" });
});
test("stale shared observations count once and hide historical watcher and run metrics", () => {
  const input = healthy();
  input.live.generatedAt = new Date(now - 4 * 3600_000).toISOString();
  input.live.roleWatchers = [{ name: "오래된 관측", state: "ok" }];
  input.live.crons = [{ name: "오래된 실행", enabled: true, last_status: "error" }];
  const regions = signals(input);
  assert.deepEqual(regions.map(row => row.state), ["ok", "none", "warn"]);
  assert.doesNotMatch(JSON.stringify(regions), /오래된 관측|오래된 실행/);
});
test("collector and service failures belong to the affected area only", () => {
  const input = healthy();
  input.live.audit.sections[0].state = "error";
  input.data.checks[0].state = "bad";
  const regions = signals(input);
  assert.deepEqual(regions.map(row => row.state), ["bad", "warn", "ok"]);
  assert.equal(regions[0].details[0].view, "surfaces");
  assert.equal(regions[1].details[0].view, "agents");
});
