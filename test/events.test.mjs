import test from "node:test";
import assert from "node:assert/strict";
import { nextEvent, horizon, eventsIn, tidyTitle } from "../netlify/lib/events.mts";

const NOW = Date.UTC(2026, 11, 28, 9), H = 3600e3, ME = "me@example.com"; // Monday, 11:00 in Kyiv
const ZONE = ["BEGIN:VTIMEZONE", "TZID:Europe/Kyiv", "BEGIN:STANDARD", "DTSTART:19961027T040000", "TZOFFSETFROM:+0300", "TZOFFSETTO:+0200", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD",
  "BEGIN:DAYLIGHT", "DTSTART:19970330T030000", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0300", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT", "END:VTIMEZONE"];
const ev = (...lines) => ["BEGIN:VEVENT", ...(lines.some((l) => l.startsWith("UID")) ? [] : ["UID:1"]), ...lines, "END:VEVENT"];
const cal = (...events) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...ZONE, ...events.flat(), "END:VCALENDAR"].join("\r\n");
const at = (t) => "DTSTART;TZID=Europe/Kyiv:" + t;
const next = (...e) => nextEvent([cal(...e)], NOW, ME);

test("title, start and reminders only", () =>
  assert.deepEqual(next(ev(at("20261228T150000"), "DTEND;TZID=Europe/Kyiv:20261228T160000", "SUMMARY:Test one", "LOCATION:secret", "DESCRIPTION:secret",
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT15M", "END:VALARM", "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER;RELATED=END:-PT2H", "END:VALARM",
    "BEGIN:VALARM", "ACTION:NONE", "TRIGGER;VALUE=DATE-TIME:19760401T005545Z", "END:VALARM")),
    { title: "Test one", start: NOW + 4 * H, reminders: [NOW + 3 * H, NOW + 3.75 * H] }));
test("the earliest event that has not started", () =>
  assert.equal(next(ev("UID:a", at("20261228T105900"), "SUMMARY:Past"), ev("UID:b", at("20261228T180000"), "SUMMARY:Late"), ev("UID:c", at("20261228T120000"), "SUMMARY:Soon")).title, "Soon"));
test("all-day, declined and cancelled events are skipped", () => {
  assert.equal(next(ev("DTSTART;VALUE=DATE:20261229", "SUMMARY:x")), null);
  assert.equal(next(ev(at("20261228T150000"), "STATUS:CANCELLED")), null);
  assert.equal(next(ev(at("20261228T150000"), "ATTENDEE;PARTSTAT=DECLINED:mailto:ME@example.com")), null);
  assert.ok(next(ev(at("20261228T150000"), "ATTENDEE;PARTSTAT=DECLINED:mailto:other@example.com")));
});
test("nothing from noon tomorrow on", () => {
  assert.equal(horizon(NOW), NOW + 25 * H);
  assert.ok(next(ev(at("20261229T115900"))));
  assert.equal(next(ev(at("20261229T120000"))), null);
});
test("a weekly event keeps its local hour across the summer change", () =>
  assert.equal(next(ev(at("20200706T150000"), "RRULE:FREQ=WEEKLY")).start, NOW + 4 * H));
test("deleted, moved and ended repeats", () => {
  const daily = [at("20261201T150000"), "RRULE:FREQ=DAILY", "SUMMARY:Daily"];
  assert.equal(next(ev(...daily, "EXDATE;TZID=Europe/Kyiv:20261228T150000")), null);
  assert.deepEqual(next(ev(...daily), ev("RECURRENCE-ID;TZID=Europe/Kyiv:20261228T150000", at("20261228T170000"), "SUMMARY:Moved")), { title: "Moved", start: NOW + 6 * H, reminders: [] });
  assert.equal(next(ev(...daily), ev("RECURRENCE-ID;TZID=Europe/Kyiv:20261228T150000", at("20261228T150000"), "STATUS:CANCELLED")), null);
  assert.equal(next(ev(at("20261201T150000"), "RRULE:FREQ=DAILY;COUNT=3")), null);
});
test("other ways to write the time", () => {
  assert.equal(next(ev("DTSTART:20261228T130000Z")).start, NOW + 4 * H);
  assert.equal(next(ev("DTSTART:20261228T150000")).start, NOW + 4 * H); // no zone: Kyiv
  assert.equal(next(ev("DTSTART;TZID=Europe/London:20261228T130000")).start, NOW + 4 * H); // zone without its rules
});
test("one broken entry does not hide the rest", () =>
  assert.equal(nextEvent(["broken", cal(ev(at("20261228T150000"), "SUMMARY:Good"))], NOW, ME).title, "Good"));
test("the log counts say why events are hidden, without titles", () => {
  const tally = {};
  eventsIn(cal(ev("UID:a", at("20261228T100000"), "SUMMARY:x"), ev("UID:b", at("20261228T150000"), "SUMMARY:x"), ev("UID:c", at("20261229T150000")), ev("UID:d", "DTSTART;VALUE=DATE:20261228"),
    ev("UID:e", at("20261228T150000"), "STATUS:CANCELLED"), ev("UID:f", at("20261222T140000"), "RRULE:FREQ=WEEKLY"), ev("UID:g", at("20261201T140000"), "RRULE:FREQ=DAILY;COUNT=2")), NOW, ME, tally);
  assert.deepEqual(tally, { past: 2, upcoming: 1, later: 2, "all-day": 1, cancelled: 1 });
});
test("emoji are removed, digits and words stay", () => {
  assert.equal(tidyTitle("🎈 Test 1:1"), "Test 1:1");
  assert.equal(tidyTitle("👩🏻‍💻Test №2 ❤️"), "Test №2");
  assert.equal(tidyTitle("🎈"), "Подія");
});
