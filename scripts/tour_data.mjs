// For tests and pictures that shouldn't depend on today's data: the files of site/data/ made from what the guided tour shows
// (site/js/tour/content.json, always the same Wednesday at 11:00), with a menu and bookings for its whole week.
import { readFileSync } from "node:fs";

const text = readFileSync(new URL("../site/js/tour/content.json", import.meta.url), "utf8");
export const TOUR_DAY = JSON.parse(text).moment.slice(0, 10); // the day in the file

const dayAfter = (date, n) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// The week the day is in, Monday to Friday
function weekOf(date) {
  const weekday = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
  return [0, 1, 2, 3, 4].map((n) => dayAfter(date, n - weekday));
}

// → { "rooms.json": text, … }. today: the day they are for, a weekday
export function dataFiles(today = TOUR_DAY) {
  const tour = JSON.parse(text.replaceAll(TOUR_DAY, today)), week = weekOf(today);
  const files = {
    "closures.txt": "", "exam_hours.txt": "", "health.json": { ok: true, problems: [] }, "weather.json": {}, "eth_extra.json": {}, "menu_history.json": {},
    "foodtrucks.json": { v: 3, generated: tour.moment, places: {}, trucks: {}, visits: [], season: { spans: {} } },
    "outdoor.json": { velo: [], water: [] }, "status.json": { at: tour.moment }, "forecast.json": { spaces: {} }, "uzh_spaces.json": { spaces: [] },
    ...tour.files,
  };
  for (const room of files["rooms.json"].rooms) room.busy = week.flatMap((date) => room.busy.map((span) => span.map((time) => date + time.slice(10))));
  // the menu of that day and what is usual then, on every day of its week
  const menus = files["menus.json"];
  menus.dishes = week.flatMap((date) => menus.dishes.filter((d) => d.date === today).map((d) => ({ ...d, date })));
  for (const m of Object.values(menus.mensas)) {
    if (m.days?.[today]) m.days = Object.fromEntries(week.map((date) => [date, m.days[today]]));
    if (m.official) m.official = week;
  }
  for (const s of Object.values(files["forecast.json"].spaces)) s.days = s.days.map((levels, i) => (i < 5 ? s.days[2] : levels));
  files["rooms.json"].generated = `${today}T06:00:00+02:00`;
  return Object.fromEntries(Object.entries(files).map(([name, x]) => [name, typeof x === "string" ? x : JSON.stringify(x)]));
}
