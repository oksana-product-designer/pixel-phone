// Turns calendar files (iCalendar) into the one event the clock shows: the next one, with title, start and reminders only.
import ICAL from "ical.js";

export type Event = { title: string; start: number; reminders: number[] };
const ZONE = "Europe/Kyiv", DAY = 864e5;

function parts(ms: number, zone: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(ms).map((x) => [x.type, +x.value]));
  return { y: p.year, m: p.month, d: p.day, asUtc: Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) };
}
// The moment when a wall clock in this zone shows the given time (written as if it were UTC)
function fromWall(wall: number, zone: string) {
  let t = wall;
  for (let i = 0; i < 2; i++) t = wall - (parts(t, zone).asUtc - t);
  return t;
}
// Events are shown until noon tomorrow, Kyiv time
export function horizon(now: number) {
  const p = parts(now, ZONE);
  return fromWall(Date.UTC(p.y, p.m - 1, p.d + 1, 12), ZONE);
}

// The clock has no emoji, so they are removed
export const tidyTitle = (s: string) => s.replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f\u20e3]/gu, "").replace(/\s+/g, " ").trim().slice(0, 100) || "Подія";
export const earliest = (list: (Event | null)[]): Event | null => list.filter((e) => e !== null).sort((a, b) => a.start - b.start)[0] || null;

// Times normally carry their own time zone rules. Without them, use the zone's name, and Kyiv if there is none.
function ms(t: any, prop: any) {
  if (t.zone !== ICAL.Timezone.localTimezone) return t.toUnixTime() * 1000;
  const wall = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  try { return fromWall(wall, prop?.getParameter("tzid") || ZONE); } catch { return fromWall(wall, ZONE); }
}

function reminders(e: any, start: number, end: number) {
  const out = new Set<number>();
  for (const a of e.getAllSubcomponents("valarm")) {
    const trigger = a.getFirstProperty("trigger"), v = trigger?.getFirstValue();
    if (!v || String(a.getFirstPropertyValue("action")).toUpperCase() === "NONE") continue; // Apple's "no reminder" marker
    const at = v instanceof ICAL.Duration ? (trigger.getParameter("related") === "END" ? end : start) + v.toSeconds() * 1000 : ms(v, trigger);
    if (at <= start) out.add(at);
  }
  return [...out].sort((a, b) => a - b);
}

// Why an event is never shown, or null
function skipped(e: any, me: string) {
  if (e.getFirstPropertyValue("status") === "CANCELLED") return "cancelled";
  if (e.getFirstPropertyValue("dtstart")?.isDate !== false) return "all-day";
  const declined = e.getAllProperties("attendee").some((a: any) =>
    String(a.getParameter("partstat")).toUpperCase() === "DECLINED" &&
    [a.getFirstValue(), a.getParameter("email")].some((x) => String(x).replace(/^mailto:/i, "").toLowerCase() === me.toLowerCase()));
  return declined ? "declined" : null;
}

// tally counts events by outcome for the log, which must never hold titles
export type Tally = Record<string, number>;
export function eventsIn(ics: string, now: number, me: string, tally: Tally = {}): Event[] {
  const until = horizon(now), out: Event[] = [];
  const all = new ICAL.Component(ICAL.parse(ics)).getAllSubcomponents("vevent");
  const key = (e: any, t: any) => e.getFirstPropertyValue("uid") + " " + ms(t, e.getFirstProperty("recurrence-id") || e.getFirstProperty("dtstart"));
  const changed = new Set(all.filter((e: any) => e.hasProperty("recurrence-id")).map((e: any) => key(e, e.getFirstPropertyValue("recurrence-id"))));

  for (const e of all) {
    const why = skipped(e, me), before = out.length;
    let result = "past";
    const done = () => { const k = why || (out.length > before ? "upcoming" : result); tally[k] = (tally[k] || 0) + 1; };
    if (why) { done(); continue; }
    const prop = e.getFirstProperty("dtstart"), first = prop.getFirstValue(), length = new ICAL.Event(e).duration.toSeconds() * 1000;
    const add = (start: number) => {
      if (start >= until) result = "later";
      if (start <= now || start >= until) return;
      const title = tidyTitle(String(e.getFirstPropertyValue("summary") || ""));
      out.push({ title, start, reminders: reminders(e, start, start + length) });
    };
    const repeats = !e.hasProperty("recurrence-id") && (e.hasProperty("rrule") || e.hasProperty("rdate"));
    if (!repeats) { add(ms(first, prop)); done(); continue; }
    const it = new ICAL.RecurExpansion({ component: e, dtstart: first });
    for (let t = it.next(), n = 0; t && n < 50000; t = it.next(), n++) {
      const start = ms(t, prop);
      if (start >= until) { result = "later"; break; }
      if (!changed.has(key(e, t))) add(start); // a moved or edited occurrence is in the list on its own
    }
    done();
  }
  return out;
}

export function nextEvent(files: string[], now: number, me: string, tally: Tally = {}): Event | null {
  const all = files.flatMap((f) => {
    try { return eventsIn(f, now, me, tally); } catch (e) { console.error("calendar entry skipped:", (e as Error).name); return []; } // no titles in logs
  });
  return earliest(all);
}

// What to ask a calendar server for: a little wider than what is shown
export const range = (now: number) => [now - DAY, horizon(now) + DAY];
