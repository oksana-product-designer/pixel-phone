import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readReport, limitsView, keyMatches } from "../netlify/lib/limits.mts";
import { usageFrom } from "../mac/limits.mjs";

const NOW = Date.UTC(2026, 11, 28, 9), H = 3600e3;
const saved = (o) => ({ five: { used: 38, resetAt: NOW + 2 * H }, week: { used: 81, resetAt: NOW + 50 * H }, checkedAt: NOW - 60e3, ...o });

// --- The Mac helper: Claude Code's documented usage_report, reduced to the two account-wide windows
const row = (kind, percent, resets_at) => ({ kind, group: "x", percent, resets_at, severity: "normal", is_active: false });
const output = (limits) => [
  JSON.stringify({ type: "system", subtype: "init" }),
  JSON.stringify({ type: "assistant", message: { content: [] }, usage_report: { session: {}, rate_limits: limits && { limits } } }),
  JSON.stringify({ type: "result" }),
].join("\n");
test("helper keeps only the 5-hour and the whole-account weekly rows", () =>
  assert.deepEqual(usageFrom(output([row("session", 38, "2026-12-28T11:00:00Z"), row("weekly_scoped", 99, "2026-12-30T11:00:00Z"), row("weekly_all", 81, "2026-12-30T11:00:00Z")])),
    { five: { used: 38, resetAt: NOW + 2 * H }, week: { used: 81, resetAt: NOW + 50 * H } }));
test("helper accepts a window that has not started", () =>
  assert.deepEqual(usageFrom(output([row("session", 0, null)])), { five: { used: 0, resetAt: null }, week: null }));
test("helper sends nothing when Claude Code has no plan data", () => {
  assert.equal(usageFrom(output(null)), null);
  assert.equal(usageFrom(output([])), null);
  assert.equal(usageFrom("not json\n"), null);
});

// --- What the server accepts
test("server keeps known fields only", () =>
  assert.deepEqual(readReport({ five: { used: 38, resetAt: 5, email: "x" }, week: null, note: "x" }, NOW), { five: { used: 38, resetAt: 5 }, week: null, checkedAt: NOW }));
test("server refuses bad reports", () => {
  for (const b of [null, "x", {}, { five: null, week: null }, { five: { used: "38", resetAt: null } }, { five: { used: -1, resetAt: null } }, { five: { used: 101, resetAt: null } }, { five: { used: 5, resetAt: "soon" } }])
    assert.equal(readReport(b, NOW), null);
});
test("only the right key is accepted, and never when none is set up", () => {
  const hash = createHash("sha256").update("secret").digest("hex");
  assert.equal(keyMatches("Bearer secret", hash), true);
  assert.equal(keyMatches("Bearer wrong", hash), false);
  assert.equal(keyMatches(null, hash), false);
  assert.equal(keyMatches("Bearer secret", undefined), false);
  assert.equal(keyMatches("Bearer ", ""), false);
});

// --- What the clock receives
test("remaining percent, 5-hour reset and age", () =>
  assert.deepEqual(limitsView(saved(), NOW), { five: 62, week: 19, reset: NOW + 2 * H, checkedAt: NOW - 60e3 }));
test("zero only when the limit is really reached", () =>
  assert.equal(limitsView(saved({ five: { used: 99.6, resetAt: NOW + H } }), NOW).five, 1));
test("after a reset the old number is unknown, not repeated", () => {
  const v = limitsView(saved({ five: { used: 100, resetAt: NOW - 1 } }), NOW);
  assert.equal(v.five, null); assert.equal(v.reset, null); assert.equal(v.week, 19);
});
test("nothing known hides the slide", () => {
  assert.equal(limitsView(null, NOW), null);
  assert.equal(limitsView(saved({ five: null, week: { used: 1, resetAt: NOW - 1 } }), NOW), null);
});
