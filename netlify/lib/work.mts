// Work calendar. A script in the owner's Google account (google/work-calendar.gs) sends upcoming events; the last list is kept in Netlify Blobs.
import { getStore } from "@netlify/blobs";
import { horizon, tidyTitle, type Event } from "./events.mts";

type Saved = { events: Event[]; checkedAt: number };
const KEEP = 60 * 60e3; // hide the list when the script has been silent for an hour
const store = () => getStore("work-calendar");

// Returns null for anything unexpected, and drops unknown fields
export function readEvents(body: any, now: number): Saved | null {
  if (!Array.isArray(body?.events) || body.events.length > 30) return null;
  const events: Event[] = [];
  for (const e of body.events) {
    if (typeof e?.title !== "string" || !Number.isFinite(e.start) || !Array.isArray(e.reminders) || e.reminders.length > 10 || !e.reminders.every(Number.isFinite)) return null;
    events.push({ title: tidyTitle(e.title), start: e.start, reminders: [...new Set<number>(e.reminders)].sort((a, b) => a - b) });
  }
  return { events, checkedAt: now };
}

export function workView(saved: Saved | null, now: number): Event | null {
  if (!saved || now - saved.checkedAt > KEEP) return null;
  return saved.events.filter((e) => e.start > now && e.start < horizon(now)).sort((a, b) => a.start - b.start)[0] || null;
}

export const saveEvents = (s: Saved) => store().setJSON("latest", s);

export async function getWorkEvent(): Promise<Event | null> {
  if (!process.env.WORK_CALENDAR_KEY_SHA256) return null; // removing the code in Netlify also hides the calendar
  try {
    return workView(await store().get("latest", { type: "json" }), Date.now());
  } catch (e) {
    console.error("work calendar:", (e as Error).message);
    return null;
  }
}
