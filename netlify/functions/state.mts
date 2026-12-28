// The one endpoint the clock reads. A source that is not connected yet is null, and its slide stays hidden.
import { earliest } from "../lib/events.mts";
import { getEvent } from "../lib/icloud.mts";
import { getLimits } from "../lib/limits.mts";
import { getWeather } from "../lib/weather.mts";
import { getWorkEvent } from "../lib/work.mts";

function kyivOffsetMinutes(d: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Kyiv", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(d).map((x) => [x.type, x.value]));
  const local = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return Math.round((local - Math.floor(d.getTime() / 60e3) * 60e3) / 60e3);
}

export default async () => {
  const [weather, home, work, limits] = await Promise.all([getWeather(), getEvent(), getWorkEvent(), getLimits()]);
  const now = new Date();
  return Response.json(
    { now: now.getTime(), offset: kyivOffsetMinutes(now), weather, alert: null, light: null, event: earliest([home, work]), limits },
    { headers: { "Cache-Control": "no-store" } },
  );
};

export const config = { path: "/api/state" };
