// Pure helpers, no DOM. Tested by scripts/test_logic.mjs.
import { nowMs, nowDate } from "./clock.js";
import { dateText, lang, listText, t as tx, weekdayName } from "./js/i18n.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// An icon: a <symbol> of index.html by its name
export const ic = (n) => `<svg class="i" aria-hidden="true"><use href="#${n}"/></svg>`;
// A day as "2026-12-23", in the time zone of the device
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// Counts that ETH's live feed leaves out (scripts/fetch_eth_extra.py: the Infozentrum HCI G 5.1), merged into its
// map id → attributes, in the same shape. ETH's own count wins; a reading older than 30 minutes is ignored.
export function withExtra(live, extra, now = nowMs()) {
  const at = extra?.generated && new Date(extra.generated);
  if (!at || now - at > 30 * 60e3) return live;
  for (const [id, e] of Object.entries(extra.places || {})) {
    const l = live.get(id);
    if (l && l.status && l.status !== "unknown" && l.occupancyPercentage != null) continue;
    live.set(id, { ...l, status: e.closed ? "closed" : "open", occupancyPercentage: e.pct, occupancy: e.occupancy, maxPeople: e.max,
      trend: e.trend, timestamp: extra.generated });
  }
  return live;
}

/* ---- Closures (data/closures.txt), one per line: first and last closed day (or one day), who, fields, a short note:
   "2026-12-24 2027-01-03 ETH reason=holiday reopen=08:00-20:00 src=manual Christmas"
   With open=yes or open=10:00-17:00 a line says that it is open on those days. src=auto: nobody wrote it (auto_closures.py).
   scripts/closures.txt explains them. scripts/closures.py reads the same lines by the same rules: change both. ---- */
const dayPlus = (date, n) => {
  const d = new Date(`${date}T12:00Z`); d.setUTCDate(d.getUTCDate() + n);
  return isNaN(d) ? "" : d.toISOString().slice(0, 10);
};
const isDay = (date) => dayPlus(date, 0) === date;
const weekdayOf = (date) => (new Date(`${date}T12:00Z`).getUTCDay() + 6) % 7; // 0 to 6, Monday first
const isTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const DATED = /^(\d{4}-\d\d-\d\d)\s+(?:(\d{4}-\d\d-\d\d)\s+)?(\S+)\s*(.*)$/;
const CLOSURE_FIELDS = {
  uni: (v) => ["eth", "uzh", "all"].includes(v),
  reason: (v) => ["holiday", "renovation", "exam", "other"].includes(v),
  reopen: (v) => isHours(v),
};
const isHours = (v) => { const [a, b, more] = String(v).split("-"); return isTime(a) && isTime(b) && a < b && more == null; };
// The beginning of a line: its days and whom it is for, and the words after that. Null if there is no such day
function datedLine(line) {
  const [, from, to = from, who, rest] = line.split("#")[0].trim().match(DATED) || [];
  if (!from || !isDay(from) || !isDay(to) || to < from) return null;
  return { from, to, who: who.replace(/_/g, " "), words: rest.split(/\s+/) };
}
function parseClosure(line) {
  const start = datedLine(line); if (!start) return null;
  const { words, ...c } = start;
  for (const [k, ok] of Object.entries(CLOSURE_FIELDS)) {
    const v = words.find((w) => w.startsWith(`${k}=`))?.slice(k.length + 1) || "";
    c[k] = ok(v) ? v : ""; // a field that makes no sense is left out, the closure still counts
  }
  c.note = words.filter((w) => !/^\w+=/.test(w)).join(" ");
  // "yes" or hours. Whatever stands there, a line that opens never becomes one that closes
  const open = words.find((w) => w.startsWith("open="))?.slice(5);
  c.open = open == null ? "" : isHours(open) ? open : "yes";
  c.auto = words.includes("src=auto");
  return c;
}
export const parseClosures = (text) => String(text || "").split("\n").map(parseClosure).filter(Boolean);

const GENERAL = { ETH: "eth", UZH: "uzh", ALL: "all" };
// The Zentralbibliothek belongs to neither university and keeps its own holidays: only a line that names it closes it
const OWN_HOLIDAYS = ["ZB"];
// How closely a closure names a place { id, b: building, uni, own }: 4 the place itself, 3 its building, 2 its university
// (UZH, ALL or a uni= field), 1 just ETH, 0 not at all. own: only a line for the place or its building closes it
const closeness = (c, { id, b, uni, own }) => {
  if (c.who === id) return 4;
  const whose = c.uni || GENERAL[c.who] || "all";
  if (whose !== "all" && whose !== uni) return 0;
  if (c.who === b) return 3;
  if (!GENERAL[c.who] || own || OWN_HOLIDAYS.includes(b)) return 0;
  return c.who === "ETH" && !c.uni ? 1 : 2;
};
// The line that counts on a date: written by hand before automatic, then the one that names the place most closely, one that
// opens before one that closes, and the one that ends last
const lineFor = (list, date, place) => list
  .filter((c) => c.from <= date && date <= c.to && closeness(c, place))
  .sort((a, b) => a.auto - b.auto || closeness(b, place) - closeness(a, place) || !!b.open - !!a.open || b.to.localeCompare(a.to))[0];
// The first day after one, up to another, on which a line opens the place again in the middle of a closure
function openDay(list, after, to, place) {
  const from = list.filter((c) => c.open && c.from <= to && c.to > after && closeness(c, place)).map((c) => c.from).sort()[0];
  if (!from) return "";
  for (let d = from > after ? from : dayPlus(after, 1); d <= to; d = dayPlus(d, 1)) if (lineFor(list, d, place)?.open) return d;
  return "";
}
// A line that opens a place on a date, while others are closed or for other hours than usual: { hours: [from, to] in minutes, or null
// for the usual ones, auto: nobody wrote it }
export function openingOn(list, date, place) {
  const c = lineFor(list, date, place);
  return c?.open ? { hours: c.open === "yes" ? null : c.open.split("-").map(inMinutes), auto: c.auto } : null;
}

// Why it is closed, short enough for a card: the note ("closed over Christmas": "Christmas"), else a word for the reason
const NOTE_MAX = 24, REASONS = { holiday: tx("closed.reasonHoliday"), renovation: tx("closed.reasonRenovation"), exam: tx("closed.reasonExam") };
// The notes that scripts/draft_closures.py writes (ETH_NAMES and the others there): said in the language of the site. Other notes stay as they are
const KNOWN = { Christmas: "christmas", "New Year": "newYear", Easter: "easter", "Labour Day": "labourDay", Ascension: "ascension", Whitsun: "whitsun", "National Day": "nationalDay",
  "ETH Day": "ethDay", Renovation: "renovation", "Construction work": "construction", Maintenance: "maintenance", "Building maintenance": "building", "Staff excursion": "excursion", Summer: "summer" };
export const closureWord = ({ note, reason }) => {
  const s = note.replace(/^closed\b\s*/i, "").replace(/^(over|for|during|due to|because of)\s+(the\s+)?/i, "");
  if (KNOWN[s]) return tx(`reason.${KNOWN[s]}`);
  return s && s.length <= NOTE_MAX ? s[0].toUpperCase() + s.slice(1) : REASONS[reason] || "";
};

// null, or while a place is closed on that date { to: its last closed day, opens: the day after, reopen: that day's hours
// [from, to] or null, why }. If another line covers the day after, that one's end counts: never promise an opening.
// A line that opens the place in between ends the closure.
export function closureOn(list, date, place) {
  const first = lineFor(list, date, place); if (!first || first.open) return null;
  let last = first, why = closureWord(first), day = date, opens, next;
  for (;;) {
    opens = openDay(list, day, last.to, place) || dayPlus(last.to, 1);
    next = lineFor(list, opens, place);
    if (!next || next.open) break;
    if (closureWord(next) !== why) why = "";
    day = last.to; last = next;
  }
  const hours = isHours(next?.open) ? next.open : opens > last.to ? last.reopen : "";
  return { to: dayPlus(opens, -1), opens, reopen: hours ? hours.split("-") : null, why };
}
// Several places that are all closed: the first one to open again counts. null if one of them is open
export function allClosed(list) {
  if (!list.length || !list.every(Boolean)) return null;
  const word = list.every((c) => c.word) ? list[0].word : "";
  if (!list.every((c) => c.to)) return { word, to: null };
  const to = list.map((c) => c.to).sort()[0], [one, ...more] = list.filter((c) => c.to === to);
  const same = (k) => more.every((c) => String(c[k] || "") === String(one[k] || ""));
  return { word, to, opens: one.opens, reopen: same("reopen") ? one.reopen : null, why: same("why") ? one.why : "" };
}

/* ---- "Holiday: opening hours may differ", on places that are shown as open ---- */
export const MANY_CLOSED = 0.3; // from this share of all places of a kind on, the hours of the others may be wrong too
export const HOLIDAY_NOTE = tx("closed.mayDiffer");
// Is it a public holiday or a closure of the whole university for a place of uni ("eth", "uzh"), or do the lines close many places of
// this kind? places: all of them { id, b, uni, own }, not only the ones that fit the filters
export function hoursMayDiffer(list, date, uni, places) {
  if (closureOn(list, date, { uni })) return true;
  const shut = places.filter((p) => closureOn(list, date, p)).length;
  return shut > 0 && shut >= places.length * MANY_CLOSED;
}

// What the site says: "until 3 Jan", "Closed until 3 Jan · Christmas", "Opens 4 Jan, 08:00 to 20:00"
export const dayMonth = (date) => dateText(new Date(`${date}T12:00`), { day: "numeric", month: "short" });
export const untilText = (c) => (c.to ? tx("closed.until", { day: dayMonth(c.to) }) : "");
export const closedText = (c) => [c.word || tx("closed.word"), untilText(c)].filter(Boolean).join(lang === "zh" ? "，" : " ") + (c.why ? ` · ${c.why}` : "");
export const opensText = (c) => (c.reopen ? tx("closed.opens", { day: dayMonth(c.opens), hours: tx("time.span", { from: c.reopen[0], to: c.reopen[1] }) }) : "");

/* ---- Exam hours (data/exam_hours.txt), one per line: first and last day, who, hours, days of the week, a note:
   "2027-01-09 2027-02-14 uzh:MathBib 09:00-17:00 days=sat-sun math.ethz.ch"
   scripts/exam_hours.txt explains them. On those days they take the place of the normal hours. ---- */
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], EVERY = [0, 1, 2, 3, 4, 5, 6];
// "mon-fri" → [0, 1, 2, 3, 4], "sat" → [5], "mon,wed" → [0, 2]; null if it makes no sense
function weekdaysIn(text) {
  const days = [];
  for (const part of text.toLowerCase().split(",")) {
    const [a, b = a, more] = part.split("-").map((d) => WEEKDAYS.indexOf(d));
    if (a < 0 || b < a || more != null) return null;
    for (let d = a; d <= b; d++) days.push(d);
  }
  return [...new Set(days)].sort();
}
const inMinutes = (t) => t.slice(0, 2) * 60 + +t.slice(3);
// A line with hours or days that make no sense is left out: better the normal hours than a closed door
function parseExamLine(line) {
  const start = datedLine(line); if (!start || !isHours(start.words[0])) return null;
  const { words: [hours, ...words], ...x } = start, on = words.find((w) => w.startsWith("days="));
  const days = on ? weekdaysIn(on.slice(5)) : EVERY;
  return days && { ...x, days, hours: hours.split("-").map(inMinutes) };
}
export const parseExamHours = (text) => String(text || "").split("\n").map(parseExamLine).filter(Boolean);

// The lines whose dates cover a date and that name the place { id, b } or its building, whatever the day of the week. The one
// for the place itself comes first, then the one for fewer days
const daysLong = (x) => Date.parse(x.to) - Date.parse(x.from);
export const examLines = (list, date, place) => list
  .filter((x) => x.from <= date && date <= x.to && closeness(x, place) >= 3)
  .sort((a, b) => closeness(b, place) - closeness(a, place) || daysLong(a) - daysLong(b));
// The one that counts on a date, or null: then the normal hours do
export const examHoursOn = (list, date, place) => examLines(list, date, place).find((x) => x.days.includes(weekdayOf(date))) || null;
const spanText = ([a, b]) => tx("time.span", { from: fmtMin(a), to: fmtMin(b) });
export const examHoursText = (x) => tx("hours.exam", { hours: spanText(x.hours) }); // on a card
// "Exam hours until 14 Feb, Sat - Sun: 09:00 to 17:00", for the list of opening hours
export function examLineText({ to, days, hours }) {
  const name = (d) => weekdayName(d, "short"), row = days.every((d, i) => d === days[0] + i);
  const when = days.length === 7 ? "" : `, ${row && days.length > 1 ? `${name(days[0])} - ${name(days.at(-1))}` : days.map(name).join(", ")}`;
  return tx("hours.examUntil", { day: dayMonth(to), days: when, hours: spanText(hours) });
}

/* ---- Periods (data/forecast.json, from scripts/periods.txt) and exam mode ---- */
// "semester", "lernphase" or "exam"; null between two of them
export const phaseOn = (fc, date) => (fc?.periods || []).find((p) => p.from <= date && date <= p.to)?.kind || null;
// The usual levels of a place for a date. fc.spaces has them for the next Monday, Tuesday and so on, fc.ahead for the periods that
// begin soon: that way a day in the exam session has its own level during the Lernphase already. A normal day never gets the
// level of the exam session: where that is the next such weekday, the latest normal period known has to do
export function forecastOn(fc, id, date) {
  const ahead = fc?.ahead || [], next = fc?.spaces?.[id];
  const own = ahead.find((p) => p.from <= date && date <= p.to); if (own) return own.spaces[id] ?? next;
  const P = next?.basis_phase; if (!P?.includes("exam") || P[weekdayOf(date)] !== "exam" || phaseOn(fc, date) === "exam") return next;
  return ahead.findLast((p) => p.phase !== "exam")?.spaces[id];
}

// mode: the setting, "auto" (on while the day shown is in an exam session), "on" or "off"
export const examModeOn = (mode, phase) => mode === "on" || (mode !== "off" && phase === "exam");
// How loud a study place is, by ETH's own words: 0 quiet, 1 normal, 2 lively, 3 not known
const NOISE = ["um.ruhig", "um.normal", "um.laut"];
const noise = (s) => { const i = NOISE.findIndex((k) => s.keys.has(k)); return i < 0 ? NOISE.length : i; };
// The order of exam mode: quiet places first, then the emptier ones. level(place): how full it is, null (last) if nobody knows
export const quietFirst = (level) => (a, b) => noise(a) - noise(b) || (level(a) ?? 200) - (level(b) ?? 200);

// "no-cache" always asks the server too, but a file that is still the same isn't sent again
export const getJSON = (p) => fetch(p, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); });

// UZH buildings with rooms or study spaces: UZH's own points (ziplaene-api.uzh.ch/v1/map/buildings); ZB from OSM.
export const UZH_BUILDINGS = {
  AFL: [47.410822, 8.540082], AND: [47.413167, 8.548717], BIM: [47.413811, 8.548754], BIN: [47.414532, 8.549137],
  BOT: [47.358897, 8.560108], C1R: [47.375399, 8.553557], FRE: [47.371025, 8.554153], GLT: [47.374916, 8.553074],
  HAH: [47.376102, 8.554057], KAB: [47.371471, 8.54857], KO2: [47.375194, 8.548007], KOH: [47.374271, 8.548243],
  KOL: [47.374544, 8.548613], KUM: [47.37492, 8.546629], PLD: [47.37322, 8.553648], PLM: [47.374176, 8.552626],
  RAA: [47.372056, 8.550049], RAI: [47.373305, 8.550802], RAK: [47.375321, 8.548866], SOC: [47.373999, 8.549605],
  SOD: [47.373036, 8.549289], SOE: [47.37353, 8.549235], SOF: [47.372851, 8.549755], TFA: [47.400915, 8.55163],
  Y03: [47.397245, 8.548948], Y04: [47.3972, 8.549348], Y10: [47.397854, 8.547568], Y13: [47.3976, 8.549122],
  Y14: [47.397428, 8.549523], Y15: [47.397538, 8.549988], Y16: [47.397368, 8.550265], Y17: [47.397197, 8.550544],
  Y21: [47.397138, 8.548216], Y22: [47.397126, 8.548607], Y23: [47.396749, 8.548742], Y24: [47.396781, 8.549234],
  Y27: [47.396697, 8.550141], Y35: [47.397937, 8.550145], Y44: [47.396168, 8.548743], Y63: [47.3955, 8.549948],
  KAA: [47.371137, 8.548295], KIR: [47.370205, 8.544529], PEA: [47.370801, 8.534326], PET: [47.372749, 8.555471],
  PLF: [47.37427, 8.553428], PLG: [47.37251, 8.554648], PLK: [47.372136, 8.55449], RAE: [47.371655, 8.550801],
  RAF: [47.3716, 8.55121], RAG: [47.371979, 8.551169], TEL: [47.373575, 8.551207], WIH: [47.388239, 8.547085],
  WIL: [47.370101, 8.554034], Y01: [47.397469, 8.548099], Y25: [47.396494, 8.549288], ZOA: [47.357767, 8.559665],
  ZUB: [47.372504, 8.551153],
  ZB: [47.3742527, 8.5453412],
  MEN: [47.374003, 8.548252], // Künstlergasse 10, the Obere and Untere Mensa (OSM)
};
export const uniOf = (building) => (building in UZH_BUILDINGS ? "uzh" : "eth");
// Is this place, classroom, mensa or building one of the chosen university ("eth", "uzh"; "" shows both)? It says so itself
// in "uni", a mensa in "u", else its building decides. A study place has a "u" too, but that is its web link
export const ofUniversity = (x, uni) => {
  const own = [x.uni, x.u].find((v) => v === "eth" || v === "uzh") ?? uniOf(x.b);
  return !uni || own === uni;
};
// "HG E 5" at ETH, "KOL-F-101" at UZH: each the way its own university writes it
export const roomTitle = (r) => [r.building, r.floor, r.room].join(r.uni === "uzh" ? "-" : " ");

// ETH building centroids, taken from the Google Maps links on ethz.ch/en/utils/location.html.
export const BUILDINGS = {
  ...UZH_BUILDINGS,
  CAB: [47.37837, 8.548801], CHN: [47.379377, 8.548462], CLA: [47.377575, 8.546827],
  ETA: [47.377951, 8.553109], ETF: [47.377433, 8.552293], ETZ: [47.377666, 8.552768],
  GLC: [47.3775467, 8.5534081], HCI: [47.407528, 8.507715], HCP: [47.40629, 8.50745],
  MM: [47.376303, 8.546537], HPI: [47.408341, 8.508015], OCT: [47.413218, 8.537491], // mensas: Polyterrasse, Mendokoro, Octavo (OSM)
  HG: [47.37642, 8.547995], HIL: [47.408739, 8.506854], HIT: [47.410381, 8.508163],
  HPH: [47.407615, 8.50919], HPK: [47.409216, 8.510883], HPL: [47.409096, 8.5114],
  HPR: [47.408014, 8.509737], HPT: [47.408777, 8.508579], HPV: [47.407398, 8.510144],
  HWC: [47.40723, 8.505961], IFW: [47.380382, 8.544716], LEE: [47.3782378, 8.5457771],
  LFO: [47.377849, 8.550182], LFV: [47.377732, 8.549823], LFW: [47.377545, 8.549016],
  ML: [47.377945, 8.547755], NO: [47.378439, 8.547159], RZ: [47.380412, 8.545091],
};

// Longer names for the wider screens (phones keep the codes). Only names checked against ETH's and UZH's own pages:
// the address where that is how the university itself names the building. Others just show their code.
export const BUILDING_NAMES = {
  MM: "Polyterrasse", HPI: "Wolfgang-Pauli-Strasse 14", OCT: "Binzmühlestrasse 130", MEN: "UZH Mensa, Künstlergasse 10",
  HG: tx("place.main"), CAB: "Universitätstrasse 6", CHN: "Universitätstrasse 16", GLC: "Gloriastrasse 37/39",
  HCI: "Chemistry, Vladimir-Prelog-Weg", HIL: "Stefano-Franscini-Platz 5", HIT: "Wolfgang-Pauli-Strasse 27",
  IFW: "Haldeneggsteig 4", LEE: "Leonhardstrasse 21", LFW: "Universitätstrasse 2", ML: "Sonneggstrasse 3",
  NO: "Sonneggstrasse 5", RZ: "Clausiusstrasse 59",
  KOL: tx("place.uzhMain"), KO2: "Karl-Schmid-Strasse 4", RAI: "Rämistrasse 74", RAK: "Rämistrasse 73",
  SOC: "Rämistrasse 69", SOD: "Schönberggasse 9", SOF: "Schönberggasse 1", TEL: "Rämistrasse 78",
  HAH: "Häldeliweg 2", PET: "Pestalozzistrasse 50", PLM: "Plattenstrasse 14", KAB: "Kantonsschulstrasse 3",
  KUM: "Künstlergasse 15", GLT: "Gloriastrasse 12b", AND: "Andreasstrasse 15", BIN: "Binzmühlestrasse 14",
  AFL: "Affolternstrasse 56", ZB: "Zentralbibliothek", TFA: "Tierspital", C1R: "Careum",
};
// "HG" plus "· Main building" that only wide screens show (CSS .bname); esc'd by the caller's template
export const buildingName = (b) => BUILDING_NAMES[b] ?? (/^Y\d\d$/.test(b) ? tx("place.irchel") : "");
export const buildingLabel = (b) => buildingName(b) ? `${b}<span class="bname"> · ${buildingName(b)}</span>` : b;
// the name alone, before the campus on a card: "Main building · " (wide screens only)
export const bnamePrefix = (b) => buildingName(b) && buildingName(b) !== tx("place.irchel") ? `<span class="bname">${buildingName(b)} · </span>` : "";

// North of the city centre: Hönggerberg (west), Oerlikon, Irchel (incl. the Tierspital).
export const campusOf = (building) => {
  const [lat, lon] = BUILDINGS[building] ?? [0, 0];
  return lat > 47.405 ? (lon < 8.52 ? "Hönggerberg" : "Oerlikon") : lat > 47.39 ? "Irchel" : "Zentrum";
};
// Campus names with their universities: Zentrum and Oerlikon have both (UZH's main building and mensas, ETH's
// main building; UZH Binzmühle, ETH's Octavo). [prefix, name]: the prefix is left out where there's no room.
export const CAMPUS_LABELS = {
  Zentrum: ["ETH & UZH", "Zentrum"],
  "Hönggerberg": ["ETH", "Hönggerberg"],
  Irchel: ["UZH", "Irchel"],
  Oerlikon: ["ETH & UZH", "Oerlikon"],
};
export const campusLabel = (c) => (CAMPUS_LABELS[c] ? CAMPUS_LABELS[c].join(" ") : c);
// The same as HTML for a tight spot (a chip, a map button): the prefix in .cl-pre, which style.css hides on phones
export const campusLabelHtml = (c) => CAMPUS_LABELS[c]
  ? `<span class="cl-pre">${esc(CAMPUS_LABELS[c][0])} </span>${esc(CAMPUS_LABELS[c][1])}` : esc(c);
// Crisp home icon instead of the "⌂" character, which renders tiny and misaligned in system fonts.
export const HOME_ICON = `<svg class="home-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>`;

// Haversine distance in metres.
export function distance([lat1, lon1], [lat2, lon2]) {
  const R = 6371000, rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Paths are ~1.3x the straight line; walking ~80 m/min.
export const walkMinutes = (m) => Math.max(1, Math.round((m * 1.3) / 80));

export function formatDistance(m) {
  if (m == null) return "";
  const d = m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
  return m > 3000 ? d : `${d} · ${walkMinutes(m)} min walk`;
}

const DAY_START = 7, DAY_END = 21; // teaching buildings are realistically usable 07–21

// busy: [[isoFrom, isoTo], ...] in local time. Returns {free, until: Date|null, next: Date|null, nextFree: Date|null}.
// free means no booking, not that nobody is in the room. next: start of the next booking today, if any.
export function roomStatus(busy, now = nowDate()) {
  const dayEnd = new Date(now); dayEnd.setHours(DAY_END, 0, 0, 0);
  const h = now.getHours();
  if (h < DAY_START || h >= DAY_END) return { free: false, closed: true, until: null, nextFree: null };
  const iv = busy.map(([a, b]) => [new Date(a), new Date(b)]).sort((x, y) => x[0] - y[0]);
  const current = iv.find(([a, b]) => a <= now && now < b);
  if (current) {
    // Walk forward through back-to-back bookings to find when it really frees up.
    let end = current[1];
    for (const [a, b] of iv) if (a <= end && b > end) end = b;
    return { free: false, until: null, nextFree: end < dayEnd ? end : null };
  }
  const n = iv.find(([a]) => a > now), next = n && n[0] < dayEnd ? n[0] : null;
  return { free: true, until: next ?? dayEnd, next, nextFree: null };
}

// Minutes a free room stays free once you get there, when under SHORT_STAY; otherwise null.
const SHORT_STAY = 30;
export function shortStay(st, at, walk = 0) {
  if (!st.free) return null;
  const left = Math.round((st.until - at) / 6e4) - walk;
  return left < SHORT_STAY ? left : null;
}

// Today's bookings clipped to 07–21, as [startFraction, endFraction] for a timeline bar.
export function dayTimeline(busy, now = nowDate()) {
  const s = new Date(now); s.setHours(DAY_START, 0, 0, 0);
  const span = (DAY_END - DAY_START) * 3600e3;
  return busy
    .map(([a, b]) => [(new Date(a) - s) / span, (new Date(b) - s) / span])
    .filter(([a, b]) => b > 0 && a < 1)
    .map(([a, b]) => [Math.max(0, a), Math.min(1, b)]);
}

// One day 07–21 as consecutive blocks [from, to, booked], overlapping bookings merged.
export function daySchedule(busy, day = nowDate()) {
  const at = (h) => { const d = new Date(day); d.setHours(h, 0, 0, 0); return d; };
  const start = at(DAY_START), end = at(DAY_END), out = [];
  let t = start;
  for (const [a, b] of busy.map(([a, b]) => [new Date(a), new Date(b)]).sort((x, y) => x[0] - y[0])) {
    if (a >= end) break; // later days
    const from = a < start ? start : a, to = b > end ? end : b;
    if (to <= t) continue;
    if (from > t) out.push([t, from, false]);
    const last = out[out.length - 1];
    if (last?.[2] && from <= last[1]) last[1] = to; else out.push([from > t ? from : t, to, true]);
    t = to;
  }
  if (t < end) out.push([t, end, false]);
  return out;
}

// ETH's own `isOpen` flag is unreliable, so read the published hours instead. Lines look like
// "Mon - Fri: 06.00 - 22.00", "Sat: Closed", "Meal time: Mon - Fri: 11.00 - 14.00" and
// "Meal times: Mon - Fri: 11.15 - 14.00 and 17.30 - 19.30" (a Mensa with lunch and dinner).
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HOURS_RE = /^(Meal times?:\s*)?([A-Z][a-z]{2})(?:\s*-\s*([A-Z][a-z]{2}))?:\s*(Closed|\d{1,2}\.\d{2}\s*-\s*\d{1,2}\.\d{2}(?:\s*(?:and|,)\s*\d{1,2}\.\d{2}\s*-\s*\d{1,2}\.\d{2})*)$/;
const SPAN_RE = /(\d{1,2})\.(\d{2})\s*-\s*(\d{1,2})\.(\d{2})/g;
const DAY = 1440; // minutes
const fmtMin = (n) => { const m = n > DAY ? n - DAY : n; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const fmtSpan = (s) => `${fmtMin(s[0])}–${fmtMin(s[1])}`;

// One such line, taken apart once: {from, to: days, meal, spans}, or null when it says something else. What closes after
// midnight ends above 1440: "18.00 - 02.00" is [1080, 1560]
const readLines = new Map();
function hoursLine(line) {
  if (!readLines.has(line)) {
    const x = line.trim().match(HOURS_RE);
    readLines.set(line, x && {
      from: DAYS.indexOf(x[2]), to: DAYS.indexOf(x[3] || x[2]), meal: !!x[1],
      spans: [...x[4].matchAll(SPAN_RE)].map((m) => [m[1] * 60 + +m[2], m[3] * 60 + +m[4]]).map(([a, b]) => [a, b > a ? b : b + DAY]),
    });
  }
  return readLines.get(line);
}

// What the lines say about a weekday (0: Sunday): {today: its hours, "closed" or undefined (nothing), meals: [hours]}
function linesOn(hours, day) {
  let today, meals = [];
  for (const line of hours) {
    const x = hoursLine(line);
    if (!x) continue;
    const { from: a, to: b, spans } = x;
    if (a < 0 || b < 0 || !(a <= b ? day >= a && day <= b : day >= a || day <= b)) continue;
    if (x.meal) meals = spans; else today = spans[0] ?? "closed";
  }
  return { today, meals };
}
// Such a line in the language of the site. In English as it comes; a line that says something else stays as it is
export function hoursText(line) {
  if (lang === "en" || !hoursLine(line)) return line;
  return line.replace(/^Meal times?:/, `${tx("hours.mealTime")}:`).replace(/\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\b/g, (day) => weekdayName((DAYS.indexOf(day) + 6) % 7, "short"))
    .replace(/Closed$/, tx("closed.word")).replace(/ and /g, ` ${tx("common.and")} `).replace(/(\d)\.(\d\d)/g, "$1:$2");
}
const inSpan = (s, m) => Array.isArray(s) && m >= s[0] && m < s[1];

// Returns {open: true|false|null (unknown), today: "08:00–17:00"|"Closed"|null, mealNow, mealText: "11:15–14:00, 17:30–19:30"|null,
// mealUntil: "14:00" while a meal time is on}.
export function openingStatus(hours, has24h, at = nowDate()) {
  const day = at.getDay(), now = at.getHours() * 60 + at.getMinutes(), { today, meals } = linesOn(hours, day);
  const night = inSpan(linesOn(hours, (day + 6) % 7).today, now + DAY); // still open from the day before
  const meal = meals.find((s) => inSpan(s, now)); // cafeteria spaces are only for studying outside meal times
  const open = meal ? false : has24h || night ? true : today === undefined ? null : inSpan(today, now);
  return {
    open, mealNow: !!meal,
    today: Array.isArray(today) ? fmtSpan(today) : today === "closed" ? tx("closed.word") : null,
    mealText: meals.length ? meals.map(fmtSpan).join(", ") : null,
    mealUntil: meal ? fmtMin(meal[1]) : null,
  };
}

// From when to when a place is open on a weekday (0: Sunday) outside meal times, from a half hour to the minute it closes:
// [480, 1200] minutes, above 1440 after midnight, or null when it is closed all day. Worked out once: the pages ask for every
// place and day whenever the data is loaded
const openDays = new Map();
export function openSpan(hours, day) {
  const key = `${day} ${hours.join("|")}`;
  if (!openDays.has(key)) {
    const { today, meals } = linesOn(hours, day), open = [];
    for (let m = 0; m < 2 * DAY; m += 30) if (inSpan(today, m) && !meals.some((s) => inSpan(s, m))) open.push(m);
    const last = open.at(-1), ends = [last + 30, today?.[1], ...meals.map((s) => s[0]).filter((m) => m > last)];
    openDays.set(key, open.length ? [open[0], Math.min(...ends)] : null);
  }
  return openDays.get(key);
}

/* ---- "Closes in 25 min": the one rule for study places, mensas and food trucks ---- */
export const SOON = 60, LAST_CALL = 15; // minutes before closing: from when on it says so, and from when on in red
// Minutes until it closes, or null: closed, not open yet, open day and night, or nobody knows the hours.
// today, before: the hours of the day of "at" and of the day before, in minutes after midnight: [from, to], null (closed) or
// undefined (not known). It closes after midnight when "to" is above 1440 or not after "from". Counted between two points in
// time, so an hour more or less in the night the clock changes is right too
export function minutesLeft(today, before, at) {
  const left = (hours, day) => {
    if (!hours) return null;
    const [from, to] = hours, end = to > from ? to : to + DAY;
    const [opens, closes] = [from, end].map((m) => new Date(at.getFullYear(), at.getMonth(), at.getDate() + day, 0, m));
    return end - from < DAY && opens <= at && at < closes ? Math.ceil((closes - at) / 6e4) : null;
  };
  return left(today, 0) ?? left(before, -1);
}
// What the label says while no more than SOON minutes are left, else null. serves: a mensa, which stops serving; short: where
// it is tight; more: the time, in a popup; say: the whole sentence, for screen readers; tone: the color of the label (.wtag)
export function closingText(left, at, serves = false) {
  if (left == null || left > SOON) return null;
  const time = hhmm(new Date(+at + left * 6e4)), is = serves ? "serves" : "closes";
  return {
    tone: left <= LAST_CALL ? "no" : "guess", short: tx("closing.short", { n: left }), more: tx(`closing.${is}More`, { time }),
    text: tx(`closing.${is}`, { n: left }), say: tx(`closing.${is}Say`, { n: left, time }),
  };
}
// Is it worth going there? 0: yes, 1: less than half an hour is left after the walk, 2: it closes before you get there
export const STAY = 30;
export const tooLate = (left, walk) => (left == null || left - walk >= STAY ? 0 : walk > left ? 2 : 1);

// Study places in one building: occupancy-tracked first, then libraries, then the rest; bigger first within each.
const rank = (s) => (s.pct != null ? 2 : /bibliothek|library|^UB /i.test(`${s.title} ${s.description ?? ""}`) ? 1 : 0);
export const placeOrder = (a, b) => rank(b) - rank(a) || (b.seats || 0) - (a.seats || 0);

export const occupancyLevel = (pct) =>
  pct == null ? "unknown" : pct < 50 ? "low" : pct < 80 ? "medium" : "high";

// Live occupancy against the forecast for now, like Google Maps: within 10 points counts as usual.
export const vsUsual = (pct, usual) => pct == null || usual == null ? null
  : pct > usual + 10 ? "busier than usual" : pct < usual - 10 ? "less busy than usual" : "as busy as usual";

// What the usual level on a weekday is made of (data/forecast.json, scripts/forecast.py), for one place or many: how many
// past days, and in words what to know about them: { days: 6, marks: ", including normal-period days, early" }. With many
// places a mark counts when it is true for more than half of them. Null without a usual level.
const EARLY = 4; // full days: NEED in scripts/forecast.py
export function madeOf(forecasts, wd) {
  const F = forecasts.filter((f) => f?.n?.[wd]), most = (is) => F.filter(is).length > F.length / 2;
  if (!F.length) return null;
  const others = [
    most((f) => f.mixed?.[wd]) && (most((f) => f.basis_phase?.[wd] === "exam") ? tx("basis.nonExam") : tx("basis.normal")),
    most((f) => f.basis?.[wd] === "days") && tx("basis.otherDays"),
    most((f) => f.basis?.[wd] === "any") && tx("basis.otherPeriods"),
  ].filter(Boolean);
  const early = most((f) => f.neff?.[wd] < EARLY);
  return {
    days: Math.round(F.reduce((sum, f) => sum + f.n[wd], 0) / F.length),
    marks: (others.length ? tx("basis.including", { what: listText(others) }) : "") + (early ? tx("basis.early") : ""),
  };
}

// How full a place gets at most during a stay. levels: one for each half hour, null where nobody counted; open: is it open
// in that half hour? A gap is skipped while it is open. Null if it closes in between or less than half of the stay is known.
export function stayLevel(levels, open) {
  const known = levels.filter((v) => v != null);
  if (levels.some((v, i) => v == null && !open[i])) return null;
  return known.length && known.length * 2 >= levels.length ? Math.max(...known) : null;
}

export const hhmm = (d) => d.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
