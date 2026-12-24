// The timetable in test mode: an invented file (timetable-example.js) is opened on the page as a person would do it, at a time that fits.
// The real timetable stays as it is: what is kept here goes to "test:app:lessons" (state.js).
import { appGone, appReal, setClock } from "./state.js";
import { calendar, exampleFile } from "./timetable-example.js";

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const find = async (target) => { for (let i = 0; i < 60; i++) { const el = document.querySelector(target); if (el) return el; await wait(50); } return null; };
const again = () => dispatchEvent(new StorageEvent("storage", { key: "lessons" })); // the page reads anew what is kept

// Opens a text as a file on the page of the timetable
async function openFile(app, text) {
  app.go("#timetable"); await find("#tt");
  document.querySelector("#tt [data-act=ttdone]")?.click(); // it was still asking for the exercise times
  const box = await find("#tt input[type=file]"); if (!box) return;
  const all = new DataTransfer(); all.items.add(new File([text], "timetable.ics", { type: "text/calendar" }));
  box.files = all.files; box.dispatchEvent(new Event("change", { bubbles: true }));
  await wait(100); await find("#tt .ttsay");
}
async function openFirst(app) { appGone("lessons"); again(); await openFile(app, exampleFile()); }

/* ---- The menu: when it is, seen from the invented semester ---- */
const TIMES = { before: "2027-01-20T11:00", week: "2027-04-14T14:05", free: "2027-03-31T10:00", saturday: "2027-04-24T11:00", ended: "2027-06-22T10:00" };
export async function timetableAt(app, v) {
  setClock(v && v !== "none" ? +new Date(TIMES[v]) : null);
  await app.refresh(); app.ACT.whennow();
  if (!v || v === "none") { if (v) appGone("lessons"); else appReal("lessons"); app.go("#timetable"); await find("#tt"); return again(); }
  await openFirst(app); (await find("[data-act=ttdone]"))?.click();
}

/* ---- The buttons ---- */
const isThere = () => { try { return !!JSON.parse(localStorage.getItem("lessons"))?.slots.length; } catch { return false; } };
export async function newerFile(app) {
  if (!isThere()) { await openFirst(app); (await find("[data-act=ttdone]"))?.click(); await wait(100); }
  await openFile(app, exampleFile({ later: true }));
}
export const askTimes = (app) => openFirst(app);
export const brokenFile = (app) => openFile(app, exampleFile().slice(0, 4000));
// A file that wants to do harm: tags, a script, addresses that aren't web pages, marks that turn the text round, a line without an end
const HARM = [
  ["<img src=x onerror=alert(1)> (V) <b>Bold</b> Muster", "javascript:alert(1)", "\"><script>alert(1)</script>"], ["\u202egnitirw desreveR (V) \u2066Q. Muster", "data:text/html,<script>alert(1)</script>", "HG E 3"],
  [`${"Long".repeat(80)} (U) ${"Muster".repeat(60)}`, "https://kim:secret@example.org/", "Room".repeat(40)], ["' onclick='alert(1) (V) Q. Muster", "https://example.org/?a=1&b=\"onmouseover=alert(1)", "HG' E 3"], ["\u0000\u0007 (V)", "//example.org", "  "],
];
export function harmfulFile(app) {
  const day = ["20270222", "20270223", "20270224", "20270225", "20270226"];
  appGone("lessons"); again();
  return openFile(app, calendar(HARM.flatMap(([title, link, room], i) => ["BEGIN:VEVENT", `DTSTART:${day[i]}T101500`, `DTEND:${day[i]}T120000`, `SUMMARY:${title}`, `DESCRIPTION:LE Nr.  999-0${i}00-00L Hauptlink: ${link}`, `LOCATION:${room}`, `UID:${i}`, "END:VEVENT"])));
}
