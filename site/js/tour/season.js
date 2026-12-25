// The day the guided tour shows: one in the middle of the season that runs now, so that the map, the light, the weather and every date
// fit together. It all comes from seasons.js: a new or changed season needs nothing here.
import { SEASONS, pickedSeason, seasonsByDate } from "../../seasons.js";
import { nowDate } from "../../clock.js";

const YEAR = 2027; // always the same one, no page of the tour shows it: so the same season always gives the same day
const WEDNESDAY = 3; // the lectures, counts and menus of content.json are those of a Wednesday
const iso = (d) => d.toLocaleDateString("sv"); // 2027-05-26

// "winter", or "winter+snowball" while an event runs, too. "none" if nothing does
export const idOf = (list) => list.map((s) => s.id).join("+") || "none";
// The longest time without a break in which isOn(day) is true, in two years from this one on
function longest(isOn, year) {
  let best = [], run = [];
  for (const d = new Date(year, 0, 1, 12); d.getFullYear() < year + 2; d.setDate(d.getDate() + 1)) {
    if (isOn(d)) run.push(new Date(d)); else run = [];
    if (run.length > best.length) best = run;
  }
  return best;
}
// The Wednesday nearest to the middle. A short season has none in some years: then another year
function dayIn(isOn) {
  for (let year = YEAR; year < YEAR + 12; year++) {
    const days = longest(isOn, year), middle = (days.length - 1) / 2;
    const [found] = days.map((d, i) => [d, Math.abs(i - middle)]).filter(([d]) => d.getDay() === WEDNESDAY).sort((a, b) => a[1] - b[1]);
    if (found) return iso(found[0]);
  }
  return `${YEAR}-05-26`;
}

// How warm it usually is at 11:00 in Zurich, January to December, in °C
const USUAL = [1, 3, 8, 12, 18, 21, 24, 23, 18, 13, 7, 2];
function weatherOf(day, look) {
  const temp = USUAL[+day.slice(5, 7) - 1];
  if (look.snowGround) return { temp: Math.min(temp, -1), sky: "cloudy" };
  return { temp, sky: look.bare ? "cloudy" : "clear" };
}

const known = new Map();
// Every season and event that is alone or together with others on some day of the year: what the pictures are made for
export const allSeasons = () => [...new Set(longest(() => true, YEAR).map((d) => idOf(seasonsByDate(d))))].map((id) => daysOf(id, (d) => idOf(seasonsByDate(d)) === id));
function daysOf(id, isOn) {
  if (!known.has(id)) {
    const day = dayIn(isOn), look = Object.assign({}, ...SEASONS.filter((s) => id.split("+").includes(s.id)).map((s) => s.on));
    known.set(id, { id, day, weather: weatherOf(day, look) });
  }
  return known.get(id);
}
// → { id, day: "2027-01-13", weather: { temp, sky } } of now, or of the season picked by hand (?season=, test mode). Seasons switched off
// (or "none" picked) changes only what the map wears, see look3 in app.js: it is still cold in winter
export function tourSeason(now = nowDate()) {
  const picked = pickedSeason();
  if (picked && picked !== "none") return daysOf(picked, (d) => seasonsByDate(d).some((s) => s.id === picked));
  const id = idOf(seasonsByDate(now));
  return daysOf(id, (d) => idOf(seasonsByDate(d)) === id);
}
