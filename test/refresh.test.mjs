import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
// Runs the real page code with a clock we can move, to check that the phone keeps asking for news.
const code = ["font.js", "clock.js"].map((f) => readFileSync(new URL("../public/" + f, import.meta.url), "utf8")).join("\n");
const NOW = Date.UTC(2026, 11, 28, 10), MIN = 60e3;
function phone(answer) {
  const p = { t: 1, sent: [], aborted: 0, on: {}, answer }, el = { getContext: () => ({ fillRect() {} }), width: 960, height: 540 };
  const listen = (k, f) => { (p.on[k] = p.on[k] || []).push(f); };
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [NOW + p.t])); } static now() { return NOW + p.t; } }
  p.doc = { getElementById: () => el, addEventListener: listen, hidden: false };
  const ctx = vm.createContext({ document: p.doc, window: { addEventListener: listen }, navigator: {}, performance: { now: () => p.t }, Date: Clock, console,
    AbortController: class { constructor() { this.signal = {}; } abort() { p.aborted++; } },
    setInterval: (f) => { p.tick = f; }, setTimeout() {}, fetch: () => { p.sent.push(p.t); return p.answer(); } });
  vm.runInContext(code, ctx);
  p.get = (s) => vm.runInContext(s, ctx);
  p.wait = async (ms, step = 1000) => { for (const end = p.t + ms; p.t < end;) { p.t += step; p.tick(); await null; await null; await null; await null; await null; } };
  return p;
}
const event = { title: "TEST", start: NOW + 100 * MIN, reminders: [NOW + 90 * MIN] };
const good = (p) => () => Promise.resolve({ ok: true, json: () => ({ now: NOW + p.t, offset: 120, weather: { temp: 1, icon: "rain", text: "X" }, alert: null, light: null, event, limits: null }) });
const online = async () => { const p = phone(() => new Promise(() => {})); p.sent = []; p.answer = good(p); await p.wait(60e3); return p; };
const hang = () => new Promise(() => {}), fail = () => Promise.reject(new Error("offline"));

test("asks every 5 minutes while all is well", async () => {
  const p = await online(); p.sent = []; await p.wait(30 * MIN); assert.equal(p.sent.length, 6);
});
test("a request that never answers does not stop later ones", async () => {
  const p = await online(); p.answer = hang; await p.wait(20 * MIN); assert.ok(p.aborted > 3);
  p.answer = good(p); await p.wait(2 * MIN); assert.ok(p.get("performance.now() - got") < 2 * MIN); assert.equal(p.get("stale()"), false);
});
test("failures are repeated at most once a minute", async () => {
  const p = await online(); p.answer = fail; await p.wait(6 * MIN); p.sent = []; await p.wait(10 * MIN); assert.ok(p.sent.length >= 9 && p.sent.length <= 10);
});
test("an answer that comes after its time limit is ignored", async () => {
  const p = await online(); let late; p.answer = () => new Promise((r) => { late = late || r; }); await p.wait(6 * MIN);
  late({ ok: true, json: () => ({ now: 0, offset: 0 }) }); await p.wait(1000); assert.equal(p.get("data.offset"), 120);
});
test("after 15 minutes without news: no old weather or event, and the clock says so", async () => {
  const p = await online(); assert.equal(p.get("slides().join()"), "clock,weather,event");
  p.answer = fail; await p.wait(14 * MIN); assert.equal(p.get("stale()"), false);
  await p.wait(2 * MIN); assert.equal(p.get("slides().join()"), "clock");
  const bottom = "fb = Array(W * H).fill(null); SLIDE.clock(); fb.slice(18 * W).filter(Boolean)[0]";
  assert.equal(p.get(bottom), "#8d8896");
  p.answer = good(p); await p.wait(2 * MIN); assert.equal(p.get("slides().join()"), "clock,weather,event"); assert.equal(p.get(bottom), "#a9a3b5");
});
test("a known reminder still appears without a connection", async () => {
  const p = await online(); p.answer = fail; await p.wait(89 * MIN + 5000); assert.equal(p.get("queue.length"), 1); assert.equal(p.get("queue[0].k"), "event");
});
test("the first load failing is shown after 30 seconds", async () => {
  const p = phone(fail); await p.wait(20e3); assert.equal(p.get("stale()"), false); await p.wait(20e3); assert.equal(p.get("stale()"), true);
});
test("asks at once when the page is shown again or the network returns", async () => {
  for (const e of ["visibilitychange", "online"]) { const p = await online(); await p.wait(2 * MIN); p.sent = []; p.on[e].forEach((f) => f()); await p.wait(1000); assert.equal(p.sent.length, 1); }
});
