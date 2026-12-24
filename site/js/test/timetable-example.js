// An invented timetable in the format of ETH's file: invented courses, lecturers and numbers. For test mode, and for scripts/test_timetable*.mjs.
// One event per lesson, no rules, no time zone, lines folded after 75 bytes, a new UID each time, only spaces where there is no room.

// [name, number, type, lecturer, link, weekday (0: Monday), from, to, room, how]. how: first and last week (0 to 14, the 5th is free), every: 2
const KITES = ["Kite Flying II (für Anfänger und Profis)", "999-0101-10L", "Q. Muster", "https://example.org/kites/2027/spring/course-page-with-a-long-name"];
const CHEESE = ["History of Cheese", "999-0202-00L", "T. Beispiel/ B. Erfunden", ""], SNOW = ["Snowball Dynamics", "999-0303-00L", "F. Flocke", "https://example.org/snow"];
const JUGGLE = ["Juggling for Engineers", "999-0404-00L", "V. Ball", ""], ROBOTS = ["Robot Gardening Lab", "999-0505-10L", "R. Rost", ""], TEA = ["Tea, Biscuits and Logic", "999-0606-00L", "E. Earl", ""];
const PLANES = ["Paper Planes I", "999-0707-00L", "P. Falter", ""], WALK = ["Excursion to the Cheese Cellar", "999-0202-00L", "T. Beispiel", ""];
const SLOTS = [
  [KITES, "V", 0, "09:15", "11:00", "CAB G 61"], [KITES, "V", 2, "13:15", "15:00", "CAB G 61"],
  [KITES, "U", 1, "08:15", "10:00", "ML F 36"], [KITES, "U", 1, "08:15", "10:00", ""], [KITES, "U", 3, "09:15", "11:00", ""],
  [CHEESE, "V", 1, "12:15", "14:00", "HG E 3"], [CHEESE, "U", 2, "09:15", "11:00", ""], [CHEESE, "U", 4, "09:15", "11:00", ""],
  [SNOW, "V", 0, "14:15", "16:00", "HCI G 7"], [SNOW, "V", 3, "17:15", "19:00", "HCI G 7", { last: 3 }],
  [JUGGLE, "V", 1, "14:15", "16:00", "CHN C 14"], [JUGGLE, "V", 2, "13:15", "15:00", "ML D 28"],
  [ROBOTS, "P", 3, "12:15", "16:00", "", { every: 2 }], [ROBOTS, "P", 4, "12:15", "16:00", "", { first: 1, every: 2 }],
  [TEA, "V", 4, "11:15", "13:00", "ETZ E 8", { first: 6 }], [WALK, "P", 5, "10:00", "16:00", "", { first: 8, last: 8 }],
];
// The same a month later: a room for one exercise, a lecture at another time, one course gone, one new, one lesson less
const LATER = SLOTS.filter(([course]) => course !== TEA).map((s) => {
  if (s[0] === KITES && s[2] === 3) return [...s.slice(0, 5), "CAB H 56"];
  if (s[0] === CHEESE && s[1] === "V") return [CHEESE, "V", 1, "16:15", "18:00", "HG E 3"];
  return s[0] === SNOW && s[2] === 0 ? [...s, { first: 1 }] : s;
}).concat([[PLANES, "V", 4, "11:15", "13:00", "HG E 7"]]);

const FREE = 5, WEEKS = 15; // the week of Easter
const START = Date.UTC(2027, 1, 22); // a Monday
const day = (ms) => new Date(ms).toISOString().slice(0, 10).replaceAll("-", "");
const escaped = (text) => text.replace(/([\\,;])/g, "\\$1");
// Not more than 75 bytes in a line, and no letter cut in two
export function fold(line) {
  const bytes = (c) => { const n = c.codePointAt(0); return n < 0x80 ? 1 : n < 0x800 ? 2 : n < 0x10000 ? 3 : 4; }, out = [""]; let n = 0;
  for (const c of line) { if (n + bytes(c) > 75) { out.push(" "); n = 1; } out[out.length - 1] += c; n += bytes(c); }
  return out.join("\r\n");
}
function lessons([[name, no, who, link], type, wd, from, to, room, { first = 0, last = WEEKS - 1, every = 1 } = {}], uid) {
  const all = [];
  for (let week = first; week <= last; week += every) {
    if (week === FREE) continue;
    const date = day(START + (week * 7 + wd) * 864e5), time = (t) => `${date}T${t.replace(":", "")}00`;
    all.push({ at: time(from), lines: ["BEGIN:VEVENT", "DTSTAMP:20261201T080000Z", `DTSTART:${time(from)}`, `SUMMARY:${escaped(name)} (${type}) ${escaped(who)}`, `DTEND:${time(to)}`,
      `DESCRIPTION:LE Nr.  ${no}${link ? ` Hauptlink: ${link}` : ""}`, `LOCATION:${room || "  "}`, `UID:${uid()}`, "END:VEVENT"] });
  }
  return all;
}
export const calendar = (lines) => `${["BEGIN:VCALENDAR", "PRODID:-//An invented example//EN", "VERSION:2.0", "CALSCALE:GREGORIAN", ...lines, "END:VCALENDAR"].map(fold).join("\r\n")}\r\n`;
// Days for the day plan (dayplan.js): one with time between the lessons, one with short breaks, one on two campuses, one without rooms
const DAYS = [
  [KITES, "V", 1, "08:15", "10:00", "CAB G 61"], [CHEESE, "V", 1, "14:15", "16:00", "HG E 3"],
  [CHEESE, "V", 2, "09:15", "10:00", "HG E 3"], [SNOW, "V", 2, "10:15", "11:00", "HG E 5"], [KITES, "V", 2, "11:15", "13:00", "CAB G 61"], [JUGGLE, "V", 2, "13:00", "14:00", "ML D 28"],
  [TEA, "V", 0, "09:15", "11:00", "HG E 7"], [SNOW, "V", 0, "11:15", "13:00", "HCI G 7"], [JUGGLE, "V", 0, "15:15", "17:00", "HG E 7"],
  [KITES, "V", 3, "09:15", "11:00", "CAB G 61"], [ROBOTS, "P", 3, "12:15", "14:00", ""], [PLANES, "V", 3, "16:15", "18:00", ""],
];
export function exampleFile({ later = false, days = false } = {}) {
  let n = later ? 700000 : 100000; const uid = () => ++n;
  const all = (days ? DAYS : later ? LATER : SLOTS).flatMap((slot) => lessons(slot, uid)).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  return calendar(all.flatMap((x) => x.lines));
}

// A file that wants to do harm: tags, a script, addresses that aren't web pages, marks that turn the text round, a line without an end
const HARM = [
  ["<img src=x onerror=alert(1)> (V) <b>Bold</b> Muster", "javascript:alert(1)", "\"><script>alert(1)</script>"], ["\u202egnitirw desreveR (V) \u2066Q. Muster", "data:text/html,<script>alert(1)</script>", "HG E 3"],
  [`${"Long".repeat(80)} (U) ${"Muster".repeat(60)}`, "https://kim:secret@example.org/", "Room".repeat(40)], ["' onclick='alert(1) (V) Q. Muster", "https://example.org/?a=1&b=\"onmouseover=alert(1)", "HG' E 3"], ["\u0000\u0007 (V)", "//example.org", "  "],
];
// more: 1 for a newer one that has other rooms
export function harmfulText(more = 0) {
  const day = ["20270222", "20270223", "20270224", "20270225", "20270226"];
  return calendar(HARM.flatMap(([title, link, room], i) => ["BEGIN:VEVENT", `DTSTART:${day[i]}T111500`, `DTEND:${day[i]}T130000`, `SUMMARY:${title}`, `DESCRIPTION:LE Nr.  999-0${i}00-00L Hauptlink: ${link}`, `LOCATION:${more ? `<i>${room}` : room}`, `UID:${i}`, "END:VEVENT"]));
}
