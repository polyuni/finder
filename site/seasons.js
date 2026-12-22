// The seasons and events of the year, all in one list. A new one is one new entry here (docs/TESTING.md, "Seasons");
// test mode's Season menu builds itself from this list.
//   id, name    a short id, and the name shown in test mode
//   start, end  "MM-DD", both days included; it may run over New Year
//   on          what it turns on:
//                 tree        color of the trees in the 3D campus
//                 snowGround  snow on the ground and the trees, Christmas trees and snowmen
//                 snowfall    falling snow on the map (the Snow switch in Settings and the menu wins)
// When two run at the same time both count, and the later one in the list wins where they differ.
import { nowDate } from "./clock.js";

export const SEASONS = [
  { id: "winter", name: "Winter", start: "12-01", end: "02-29", on: { tree: "#b9c3b6", snowGround: true, snowfall: true } },
  { id: "spring", name: "Spring", start: "03-01", end: "05-31", on: { tree: "#b8dfa6" } },
  { id: "summer", name: "Summer", start: "06-01", end: "08-31", on: { tree: "#8fca88" } },
  { id: "autumn", name: "Autumn", start: "09-01", end: "11-30", on: { tree: "#dfb07a" } },
];

const runsOn = ({ start, end }, day) => start <= end ? start <= day && day <= end : day >= start || day <= end;

// The seasons and events running on a date; test mode can name one instead ("none": nothing at all)
export function seasonsOn(date = nowDate(), list = SEASONS) {
  const picked = globalThis.testMode?.season();
  if (picked) return list.filter((s) => s.id === picked);
  const day = `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return list.filter((s) => runsOn(s, day));
}

// What they turn on, together
export const seasonLook = (date, list) => Object.assign({}, ...seasonsOn(date, list).map((s) => s.on));
