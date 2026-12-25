// The day plan in test mode: an invented timetable (timetable-example.js), a day in the invented semester, and what the site then knows of it.
// data.js reads WORLD: menus and bookings for these days, which the real files don't have.
import { appGone, appReal, setClock } from "./state.js";
import { exampleFile } from "./timetable-example.js";
import { again, find, openFile, skipLessons } from "./timetable.js";

const OPEN = { mensas: "open", rooms: "free" };
export const WORLD = { day: OPEN, short: OPEN, campus: OPEN, noroom: OPEN, far: OPEN, over: OPEN, skip: OPEN, skipall: OPEN, closed: { rooms: "free", closures: "holiday" }, nomenu: { ...OPEN, mensas: "nomenu" }, none: OPEN };
// When it is, and for far another day
const TIMES = {
  day: "2027-04-13T08:40", short: "2027-04-14T08:40", campus: "2027-04-12T08:40", noroom: "2027-04-15T08:40", skip: "2027-04-12T08:40", skipall: "2027-04-12T08:40", far: "2027-04-13T08:40", closed: "2027-04-13T08:40", nomenu: "2027-04-13T08:40",
  over: "2027-04-13T12:25", none: "2027-04-13T08:40",
};
const FAR = "2027-05-18";
export async function dayPlanAt(app, v) {
  setClock(v ? +new Date(TIMES[v]) : null);
  await app.refresh(); app.ACT.whennow();
  if (!v || v === "none") { if (v) appGone("lessons"); else appReal("lessons"); again(); } else { appGone("lessons"); again(); await openFile(app, exampleFile({ days: true })); (document.querySelector("[data-act=ttdone]"))?.click(); }
  if (v === "skip") skipLessons([["0303", 0, { skip: true }]]); // the one on the other campus
  if (v === "skipall") skipLessons([["0606", 0, { skip: true }], ["0303", 0, { skipOn: ["2027-04-12"] }], ["0404", 0, { skip: true }]]);
  app.go("#dayplan"); await find("#dp");
  if (v === "far") app.ACT.dpgo({ dataset: { v: FAR } }); else if (v && v !== "none") app.ACT.dptoday();
}
