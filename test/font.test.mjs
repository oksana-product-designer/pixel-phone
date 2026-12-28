import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
// Runs the real page code with a fake canvas and checks the letter heights and the room around them.
const code = ["font.js", "clock.js"].map((f) => readFileSync(new URL("../public/" + f, import.meta.url), "utf8")).join("\n");
const el = { getContext: () => ({ fillRect() {} }), width: 960, height: 540 };
const page = vm.createContext({ window: { addEventListener() {} }, AbortController, document: { getElementById: () => el, addEventListener() {} }, navigator: {}, performance: { now: () => 0 },
  setInterval() {}, setTimeout() {}, fetch: () => new Promise(() => {}), console });
vm.runInContext(code, page);
const run = (js) => JSON.parse(vm.runInContext(`JSON.stringify(${js})`, page));
// Rows of the grid that the bottom line lights up
const rows = (text, alert) => run(`(data = { alert: ${JSON.stringify(alert)} }, fb = Array(W * H).fill(null), low(${JSON.stringify(text)}, 'x'),
  [...Array(H).keys()].filter(y => fb.slice(y * W, y * W + W).some(Boolean)))`);
const span = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

test("every letter and digit fills all 7 body rows", () => {
  for (const [ch, m] of Object.entries(run("F"))) {
    assert.equal(m.length, 9, ch);
    if (/[\p{L}\d]/u.test(ch)) assert.ok(m.slice(1, 8).every(Boolean), ch);
  }
});
test("only tails go below the body, only marks above", () => {
  const f = Object.entries(run("F"));
  assert.deepEqual(f.filter(([, m]) => m[0]).map(([c]) => c).sort(), [..."ЙЇҐ"].sort());
  assert.deepEqual(f.filter(([, m]) => m[8]).map(([c]) => c).sort(), [..."ДЦЩ"].sort());
});
test("without a frame, marks and tails stay clear of the top line (ends at row 15)", () => assert.deepEqual(rows("ЙЇҐДЦЩ", null), span(17, 25)));
test("with a frame, tails stay clear of its empty ring (row 25)", () => {
  for (const level of ["yellow", "red"]) assert.deepEqual(rows("ЙЇҐДЦЩ", { level }), span(16, 24));
});
test("scrolling text keeps its tails", () => assert.deepEqual(rows("ЩОДЕННИЙ ЦИКЛ ДЗВІНКІВ", null), span(17, 25)));
test("no letter has a solid block in the middle", () => {
  const solid = (m, w) => m.slice(1, 6).some((row, i) => [...Array(w - 1).keys()].some((b) => [0, 1, 2].every((r) => (m[1 + i + r] >> b & 3) === 3)));
  const width = run("GW");
  assert.deepEqual(Object.entries(run("F")).filter(([c, m]) => /\p{L}/u.test(c) && solid(m, width[c])).map(([c]) => c), []);
});
test("the longest reminder fits the top line", () => assert.ok(run("tw('90', 2) + 5 + tw('ХВ', 2)") <= 44));
