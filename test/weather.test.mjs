import test from "node:test";
import assert from "node:assert/strict";
import { parseWeather, kind } from "../netlify/lib/weather.mts";
const make = (code, temp, hours, is_day = 1) => ({
  current: { time: "2026-12-27T20:45", temperature_2m: temp, weather_code: code, is_day },
  hourly: { time: hours.map((h) => `2026-12-27T${h[0]}`), weather_code: hours.map((h) => h[1]), precipitation: hours.map((h) => h[2]) },
});
test("the next snow is named with its hour", () =>
  assert.deepEqual(parseWeather(make(3, -2.4, [["20:00", 73, 1], ["21:00", 3, 0], ["22:00", 71, 0.3]])), { temp: -2, icon: "cloud", text: "СНІГ 22:00" }));
test("falling now shows the word alone", () => assert.equal(parseWeather(make(61, 5, [["21:00", 61, 1]])).text, "ДОЩ"));
test("trace amounts are ignored", () => assert.equal(parseWeather(make(0, 5, [["21:00", 51, 0]])).text, "ЯСНО"));
test("no minus zero, and a moon at night", () => assert.deepEqual(parseWeather(make(0, -0.3, [], 0)), { temp: 0, icon: "moon", text: "ЯСНО" }));
test("codes", () => assert.deepEqual([0, 2, 45, 55, 66, 75, 81, 86, 95].map(kind), ["clear", "cloud", "fog", "rain", "rain", "snow", "rain", "snow", "storm"]));
