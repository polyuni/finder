// What the pages show during the guided tour: always the same normal Wednesday at 11:00 with a full menu (content.json, made by
// scripts/make_tour_content.mjs), so the tour works on a holiday and at night, too. Only its date and its weather are those of the season
// that runs now (season.js). It has the same files as data/, and app.js reads them the same way (load in app.js); its clock stands still
// meanwhile (showMoment in clock.js).

import { tourSeason } from "./season.js";

// The same ?v= as this file (the deploy step stamps it)
const address = () => new URL(`./content.json${new URL(import.meta.url).search}`, import.meta.url);

// The lectures of the one day in the file, on every day of its week: the app knows a day only by its own bookings
const daysAround = (moment) => [-2, -1, 0, 1, 2].map((n) => { const day = new Date(moment); day.setDate(day.getDate() + n); return day.toLocaleDateString("sv"); }); // 2027-05-24
const everyDay = (rooms, moment) => ({ ...rooms, rooms: rooms.rooms.map((r) => ({ ...r, busy: daysAround(moment).flatMap((day) => r.busy.map((span) => span.map((t) => day + t.slice(10)))) })) });

let content = null;
// season: which day it shows and how the weather is then (season.js)
// → { moment: ms, json(path), text(path) } like the site's own files, or null if it can't be loaded: then the tour shows the real data
export async function tourContent(season = tourSeason()) {
  let moment, files;
  try {
    content ??= await fetch(address()).then((answer) => { if (!answer.ok) throw new Error(`content.json: ${answer.status}`); return answer.text(); });
    // One day in all the files: this season's day takes its place
    const [written] = content.match(/\d{4}-\d\d-\d\d/); ({ moment, files } = JSON.parse(content.replaceAll(written, season.day)));
  } catch (e) { console.warn(e); content = null; return null; }
  Object.assign(files["weather.json"], season.weather);
  return {
    moment: +new Date(moment),
    json: async (path) => {
      const file = structuredClone(files[path.replace("data/", "")]); if (!file) throw new Error(`${path}: not in the tour`);
      return path === "data/rooms.json" ? everyDay(file, moment) : file;
    },
    text: async () => "", // no closures and no exam hours
  };
}
