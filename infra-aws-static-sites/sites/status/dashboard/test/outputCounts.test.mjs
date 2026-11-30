import assert from "node:assert/strict";
import test from "node:test";
import { outputDates, outputRows } from "../src/outputCounts.js";

const now = Date.parse("2026-11-30T15:05:00Z");
const payload = { observedAt: "2026-11-30T15:00:00Z", dates: ["2026-11-30", "2026-12-01"], agents: [
  { agentId: "main", name: "SAM", status: "ok", counts: { "2026-11-30": 5, "2026-12-01": 0 } },
  { agentId: "genie", name: "피오", status: "unavailable" },
  { agentId: "genie-remote", name: "지니", status: "unconnected" },
] };

test("calendar uses KST and exposes seven days across a month boundary", () => {
  assert.equal(outputDates(now).length, 7);
  assert.equal(outputDates(now)[0], "2026-12-01");
  assert.equal(outputDates(now).at(-1), "2026-11-25");
});

test("zero, missing and unconnected are visibly different; date changes counts", () => {
  assert.deepEqual(outputRows(payload, "2026-12-01", now).map(r => r.value), ["0개", "미수집", "연결 필요"]);
  assert.equal(outputRows(payload, "2026-11-30", now)[0].value, "5개");
});

test("stale, future, invalid and missing dates never appear as today's zero", () => {
  for (const observedAt of ["2026-11-30T12:00:00Z", "2026-12-01T15:00:00Z", "invalid"]) {
    assert.equal(outputRows({ ...payload, observedAt }, "2026-12-01", now)[0].value, "갱신 필요");
  }
  assert.equal(outputRows(payload, "2026-11-29", now)[0].value, "미수집");
  assert.deepEqual(outputRows(null, "2026-12-01", now), []);
  const broken = { ...payload, agents: [{ ...payload.agents[0], counts: { "2026-12-01": -1 } }] };
  assert.equal(outputRows(broken, "2026-12-01", now)[0].value, "미수집");
  assert.equal(outputRows({ ...payload, dates: 7 }, "2026-12-01", now)[0].value, "미수집");
  assert.equal(outputRows({ ...payload, agents: [{ ...payload.agents[0], name: {} }] }, "2026-12-01", now)[0].name, "main");
});
