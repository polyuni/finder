// The seasons and events of the year, all in one list. A new one is one new entry here (docs/TESTING.md, "Seasons");
// test mode's Season menu builds itself from this list, and ?season=<id> in the address shows one on every day.
//   id, name    a short id, and the name shown in test mode
//   start, end  "MM-DD", both days included; it may run over New Year
//   on          what it turns on in the 3D campus:
//                 tree        color of the trees, or a list of colors: then every tree always has the same one of them
//                 petals      colors of petals falling from the trees that have one of these colors
//                 leaves      the same for leaves
//                 bare        trees without leaves: only trunk and branches
//                 warm        brighter, warmer light during the day
//                 lake        more boats on the lake, and people on its shore
//                 snowGround  snow on the ground and the trees, Christmas trees and snowmen
//                 snowfall    falling snow on the map (the Snow switch in Settings and the menu wins)
// When two run at the same time both count, and the later one in the list wins where they differ. Spring and autumn have
// three parts each; exactly one season or part runs on every day of the year, so events go below them.
import { nowDate } from "./clock.js";

// Softer and darker than the colors that say how full a building is (C3 in app.js), so that nobody mixes them up
const PINK = ["#efa6c0", "#f5c4d3"], FOLIAGE = ["#bc6c37", "#a04735", "#d4bc54"];

export const SEASONS = [
  { id: "winter", name: "Winter", start: "12-01", end: "02-29", on: { tree: "#b9c3b6", snowGround: true, snowfall: true } },
  { id: "early-spring", name: "Early spring: first green", start: "03-01", end: "03-14", on: { tree: "#b8dfa6" } },
  { id: "spring", name: "Spring: blossom", start: "03-15", end: "04-30", on: { tree: [...PINK, "#fbeef1", "#b8dfa6"], petals: PINK } }, // nobody would see white petals on the light map
  { id: "late-spring", name: "Late spring: light green", start: "05-01", end: "05-31", on: { tree: ["#b3dc8a", "#c0e59a", "#a5d27b"] } },
  { id: "summer", name: "Summer", start: "06-01", end: "08-31", on: { tree: ["#5f9c58", "#6ba862", "#548e50"], warm: true, lake: true } },
  { id: "early-autumn", name: "Early autumn: still green", start: "09-01", end: "09-30", on: { tree: ["#84b87a", "#92bf7f", "#a0c07c"] } },
  { id: "autumn", name: "Autumn: colored leaves", start: "10-01", end: "11-25", on: { tree: FOLIAGE, leaves: FOLIAGE } },
  { id: "late-autumn", name: "Late autumn: bare trees", start: "11-26", end: "11-30", on: { bare: true } },
];

const runsOn = ({ start, end }, day) => start <= end ? start <= day && day <= end : day >= start || day <= end;

// The id in ?season=<id>, "none" for a map without any season, or null
export function seasonInAddress(search = globalThis.location?.search || "") {
  const id = new URLSearchParams(search).get("season");
  return id === "none" || SEASONS.some((s) => s.id === id) ? id : null;
}
// The one picked instead of the date's: in test mode's menu, else in the address
export const pickedSeason = () => globalThis.testMode?.season() || seasonInAddress();

// The seasons and events running on a date, or only the picked one ("none": nothing at all)
export function seasonsOn(date = nowDate(), list = SEASONS) {
  const picked = pickedSeason();
  return picked ? list.filter((s) => s.id === picked) : seasonsByDate(date, list);
}
// The same without what was picked
export function seasonsByDate(date, list = SEASONS) {
  const day = `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return list.filter((s) => runsOn(s, day));
}

// What they turn on, together
export const seasonLook = (date, list) => Object.assign({}, ...seasonsOn(date, list).map((s) => s.on));
