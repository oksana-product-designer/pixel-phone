import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// The clock phone runs Firefox 68 for Android. These are missing there and fail without any message.
const code = ["clock.js", "font.js"].map((f) => readFileSync(new URL("../public/" + f, import.meta.url), "utf8").replace(/\/\/.*$/gm, "")).join("\n");
test("no pointer events (Firefox for Android has them since 79)", () => assert.doesNotMatch(code, /['"]pointer\w+['"]/));
test("no optional chaining or ??", () => assert.doesNotMatch(code, /\?\.[a-zA-Z_[(]|\?\?/));
