import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
// Runs the real page code with a fake canvas and lists the colours the limits slide uses.
const code = ["font.js", "clock.js"].map((f) => readFileSync(new URL("../public/" + f, import.meta.url), "utf8")).join("\n");
const NOW = Date.UTC(2026, 11, 28, 10);
function draw(limits, result, st = 0) {
  const el = { getContext: () => ({ fillRect() {} }), width: 960, height: 540 };
  const page = vm.createContext({ window: { addEventListener() {} }, AbortController, document: { getElementById: () => el, addEventListener() {} }, navigator: {}, performance: { now: () => 0 },
    setInterval() {}, setTimeout() {}, fetch: () => new Promise(() => {}), console, limits, NOW });
  return JSON.parse(vm.runInContext(code + `;data = { limits }; shift = NOW - Date.now(); st = ${st}; fb = Array(W * H).fill(null); SLIDE.limits();
    JSON.stringify(${result})`, page));
}
const colours = (limits) => draw(limits, "[fb.slice(0, 17 * W), fb.slice(17 * W)].map(p => [...new Set(p.filter(Boolean))].sort())");
const WHITE = "#fff6e8", LOW = "#ff7a45", GRAY = "#8d8896", DIM = "#a9a3b5", CLAUDE = "#d97757";
const fresh = { five: 62, week: 19, reset: NOW + 3600e3, checkedAt: NOW - 60e3 };
test("fresh data: white, and orange at 20% or less", () => assert.deepEqual(colours(fresh), [[CLAUDE, DIM, WHITE].sort(), [DIM, LOW].sort()]));
test("data older than an hour is grey, low numbers too", () =>
  assert.deepEqual(colours({ ...fresh, checkedAt: NOW - 61 * 60e3 }), [[CLAUDE, GRAY, DIM].sort(), [GRAY, DIM].sort()]));
test("an unknown window is grey, not a low warning", () =>
  assert.deepEqual(colours({ ...fresh, five: null, reset: null }), [[CLAUDE, GRAY, DIM].sort(), [DIM, LOW].sort()]));

// The icon sits above 5Г. The widest number must leave a free column beside it.
const PICTURE = ["..########..", "..#.####.#..", "..#.####.#..", "############", "..########..", "..#.#..#.#.."];
const corner = (limits) => draw(limits, `[2,3,4,5,6,7].map(y => fb.slice(y * W + 2, y * W + 15).map(c => c === '${CLAUDE}' ? '#' : c ? 'x' : '.').join(''))`);
for (const five of [100, 88, 5, 0, null])
  test(`the Claude icon is whole and clear of the number at ${five}`, () => assert.deepEqual(corner({ ...fresh, five }), PICTURE.map((r) => r + ".")));
test("the reset time takes the icon's place at zero", () =>
  assert.equal(draw({ ...fresh, five: 0 }, `fb.includes('${CLAUDE}')`, 3.5), false));
