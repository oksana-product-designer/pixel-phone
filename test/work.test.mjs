import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readEvents, workView } from "../netlify/lib/work.mts";
import { earliest } from "../netlify/lib/events.mts";
import receive from "../netlify/functions/work-calendar.mts";

const NOW = Date.UTC(2026, 11, 28, 9), H = 3600e3, e = (title, h) => ({ title, start: NOW + h * H, reminders: [] });
const file = (f) => readFileSync(new URL("../google/" + f, import.meta.url), "utf8");

// The Google script, run with stand-ins for Google's services
function google(items, defaultReminders) {
  const props = {}, log = [], sent = [];
  const g = vm.createContext({
    console: { log: (s) => log.push(s) }, Date: class extends Date { static now() { return NOW; } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: (k) => { delete props[k]; } }) },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() {} }) }) }) },
    Utilities: { getUuid: () => "uuid", DigestAlgorithm: {}, computeDigest: (_, s) => [...new Int8Array(createHash("sha256").update(s).digest())] },
    Calendar: { Events: { list: () => ({ items, defaultReminders }) } },
    UrlFetchApp: { fetch: (url, o) => { sent.push({ url, ...o }); return { getResponseCode: () => 204 }; } },
  });
  vm.runInContext(file("work-calendar.gs"), g);
  return { run: (f) => vm.runInContext(f + "()", g), props, log, sent };
}
const item = (h, o) => ({ summary: "Meeting", start: { dateTime: new Date(NOW + h * H).toISOString() }, reminders: { useDefault: true }, location: "secret", hangoutLink: "secret", attendees: [{ email: "x", self: true, responseStatus: "accepted" }], ...o });

test("the script sends three fields and skips all-day, declined and started events", () => {
  const s = google([item(1), item(2, { reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 30 }, { method: "email", minutes: 60 }] } }),
    item(3, { attendees: [{ self: true, responseStatus: "declined" }] }), item(4, { start: { date: "2026-12-29" } }), item(-1)], [{ method: "popup", minutes: 10 }]);
  s.run("setup"); s.run("send");
  assert.deepEqual(JSON.parse(s.sent[0].payload), { events: [
    { title: "Meeting", start: NOW + H, reminders: [NOW + H - 600e3] }, { title: "Meeting", start: NOW + 2 * H, reminders: [NOW + 1.5 * H] }] });
});
test("the script's code matches its key, and the key is never printed", async () => {
  const s = google([], []); s.run("setup"); s.run("send");
  process.env.WORK_CALENDAR_KEY_SHA256 = s.log[0].split(": ")[1];
  assert.ok(!s.log.join().includes(s.props.key));
  const post = (authorization) => receive(new Request("https://x/", { method: "POST", headers: { authorization }, body: "{}" }));
  assert.equal((await post("Bearer wrong")).status, 401);
  assert.equal((await post(s.sent[0].headers.Authorization)).status, 400); // right key, wrong data
  delete process.env.WORK_CALENDAR_KEY_SHA256;
});
test("the script can only read events", () =>
  assert.deepEqual(JSON.parse(file("appsscript.json")).oauthScopes.filter((s) => s.includes("calendar")), ["https://www.googleapis.com/auth/calendar.events.readonly"]));

test("server keeps known fields only and refuses bad lists", () => {
  assert.deepEqual(readEvents({ events: [{ ...e("  A\n b ", 1), location: "x" }] }, NOW), { events: [e("A b", 1)], checkedAt: NOW });
  for (const b of [null, {}, { events: "x" }, { events: [null] }, { events: [{ title: 1, start: 1, reminders: [] }] }, { events: [{ title: "a", start: "1", reminders: [] }] }, { events: [{ title: "a", start: 1, reminders: ["1"] }] }, { events: Array(31).fill(e("a", 1)) }])
    assert.equal(readEvents(b, NOW), null);
});
test("next event from the saved list, hidden when the script is silent for an hour", () => {
  const s = { events: [e("Tomorrow afternoon", 26), e("Late", 5), e("Next", 2), e("Past", -1)], checkedAt: NOW };
  assert.equal(workView(s, NOW).title, "Next");
  assert.equal(workView({ ...s, checkedAt: NOW - 61 * 60e3 }, NOW), null);
  assert.equal(workView(null, NOW), null);
});
test("the earlier of the two calendars wins", () => {
  assert.equal(earliest([e("Work", 2), e("Home", 1)]).title, "Home");
  assert.equal(earliest([null, e("Work", 2)]).title, "Work");
  assert.equal(earliest([null, null]), null);
});
