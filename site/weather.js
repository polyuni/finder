// The weather on the 3D map, from data/weather.json (scripts/fetch_weather.py: MeteoSwiss, every 10 minutes).
import { nowMs } from "./clock.js";

const FRESH = 30 * 60e3; // an older file isn't "now" any more: then nothing is shown
const DRIZZLE = .3; // mm in 10 minutes, up to here it is called light rain
export const SKIES = ["clear", "cloudy", "rain", "heavy_rain", "snow", "fog"];
const WORDS = { clear: "clear", cloudy: "cloudy", rain: "rain", heavy_rain: "heavy rain", snow: "snow", fog: "possible fog" };
// ?weather=rain shows a state whatever is measured, with these values where there are none
const SAMPLE = { clear: { temp: 18 }, cloudy: { temp: 12 }, rain: { temp: 9, rain: .2 }, heavy_rain: { temp: 14, rain: 3 }, snow: { temp: -1, rain: .4 }, fog: { temp: 4 } };

export const forcedSky = (search = globalThis.location?.search || "") => { const v = new URLSearchParams(search).get("weather"); return SKIES.includes(v) ? v : null; };

// The measurement for a campus, or null if there is none or it is too old: { sky, temp, rain, time, forced }
export function weatherNow(file, area, { now = nowMs(), forced = forcedSky() } = {}) {
  if (forced) return { ...SAMPLE[forced], sky: forced, time: new Date(now).toISOString(), forced: true };
  if (!file?.generated || !(now - new Date(file.generated) < FRESH)) return null;
  const at = file.areas?.[area] || file;
  return at.temp == null && !at.sky ? null : at;
}

// "6 °C · light rain"; what wasn't measured is left out
export function weatherText(w) {
  const word = w.sky === "rain" && w.rain <= DRIZZLE ? "light rain" : WORDS[w.sky], temp = w.temp == null ? "" : `${String(Math.round(w.temp) || 0).replace("-", "−")} °C`;
  return [temp, word].filter(Boolean).join(" · ");
}
