// The timetable in test mode: an invented file (timetable-example.js) is opened on the page as a person would do it, at a time that fits.
// The real timetable stays as it is: what is kept here goes to "test:app:lessons" (state.js).
import { appGone, appReal, setClock } from "./state.js";
import { exampleFile, harmfulText } from "./timetable-example.js";

export const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
export const find = async (target) => { for (let i = 0; i < 60; i++) { const el = document.querySelector(target); if (el) return el; await wait(50); } return null; };
export const again = () => dispatchEvent(new StorageEvent("storage", { key: "lessons" })); // the page reads anew what is kept

// Opens a text as a file on the page of the timetable
export async function openFile(app, text) {
  app.go("#timetable"); await find("#tt");
  document.querySelector("#tt [data-act=ttdone]")?.click(); // it was still asking for the exercise times
  const box = await find("#tt input[type=file]"); if (!box) return;
  const all = new DataTransfer(); all.items.add(new File([text], "timetable.ics", { type: "text/calendar" }));
  box.files = all.files; box.dispatchEvent(new Event("change", { bubbles: true }));
  await wait(100); await find("#tt .ttsay");
}
async function openFirst(app) { appGone("lessons"); again(); await openFile(app, exampleFile()); }

// Lessons somebody doesn't go to: [[a part of the course number, weekday, { skip, skipOn }], …], written the way data.js keeps them
export function skipLessons(list) {
  const all = JSON.parse(localStorage.getItem("lessons"));
  for (const [no, wd, values] of list) for (const slot of all.slots) if (slot.course.includes(no) && slot.wd === wd && slot.type === "V") all.picks[slot.key] = values;
  localStorage.setItem("lessons", JSON.stringify(all)); again();
}

/* ---- The menu: when it is, seen from the invented semester ---- */
const TIMES = { before: "2027-01-20T11:00", week: "2027-04-14T14:05", skip: "2027-04-13T11:00", free: "2027-03-31T10:00", saturday: "2027-04-24T11:00", ended: "2027-06-22T10:00" };
export async function timetableAt(app, v) {
  setClock(v && v !== "none" ? +new Date(TIMES[v]) : null);
  await app.refresh(); app.ACT.whennow();
  if (!v || v === "none") { if (v) appGone("lessons"); else appReal("lessons"); app.go("#timetable"); await find("#tt"); return again(); }
  await openFirst(app); (await find("[data-act=ttdone]"))?.click();
  if (v === "skip") skipLessons([["0101", 0, { skipOn: ["2027-04-12"] }], ["0404", 2, { skip: true }], ["0303", 0, { skip: true, goOn: ["2027-04-12"] }]]);
}

/* ---- The buttons ---- */
const isThere = () => { try { return !!JSON.parse(localStorage.getItem("lessons"))?.slots.length; } catch { return false; } };
export async function newerFile(app) {
  if (!isThere()) { await openFirst(app); (await find("[data-act=ttdone]"))?.click(); await wait(100); }
  await openFile(app, exampleFile({ later: true }));
}
export const askTimes = (app) => openFirst(app);
export const brokenFile = (app) => openFile(app, exampleFile().slice(0, 4000));
export function harmfulFile(app) { appGone("lessons"); again(); return openFile(app, harmfulText()); }
