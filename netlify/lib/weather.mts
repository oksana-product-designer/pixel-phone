// Weather from Open-Meteo (no key needed), reduced to what the clock shows.
export type Weather = { temp: number; icon: string; text: string };

const LAT = 49.8156, LON = 24.1297; // Vynnyky
const URL_ = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}` +
  "&current=temperature_2m,weather_code,is_day&hourly=weather_code,precipitation&forecast_hours=12&timezone=Europe%2FKyiv";

// WMO weather codes
export function kind(code: number): string {
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 51) return "rain";
  if (code === 45 || code === 48) return "fog";
  if (code >= 2) return "cloud";
  return "clear";
}
const WORD: Record<string, string> = { storm: "ГРОЗА", snow: "СНІГ", rain: "ДОЩ", fog: "ТУМАН", cloud: "ХМАРНО", clear: "ЯСНО" };
const wet = (k: string) => k === "storm" || k === "snow" || k === "rain";

export function parseWeather(d: any): Weather {
  const now = kind(d.current.weather_code);
  let text = WORD[now];
  if (!wet(now)) {
    // First hour from now on with real precipitation
    const i = d.hourly.time.findIndex((t: string, n: number) =>
      t > d.current.time && d.hourly.precipitation[n] >= 0.1 && wet(kind(d.hourly.weather_code[n])));
    if (i >= 0) text = `${WORD[kind(d.hourly.weather_code[i])]} ${d.hourly.time[i].slice(11, 16)}`;
  }
  return {
    temp: Math.round(d.current.temperature_2m) || 0, // no "-0"
    icon: now === "clear" && !d.current.is_day ? "moon" : now,
    text,
  };
}

let cache: { at: number; value: Weather } | null = null;
export async function getWeather(): Promise<Weather | null> {
  if (cache && Date.now() - cache.at < 10 * 60e3) return cache.value;
  try {
    const r = await fetch(URL_, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
    cache = { at: Date.now(), value: parseWeather(await r.json()) };
  } catch (e) {
    console.error("weather", e);
    if (cache && Date.now() - cache.at > 2 * 3600e3) cache = null; // hide stale weather
  }
  return cache ? cache.value : null;
}
