// Invented numbers for dashboard.html?demo=1: the same answers as those of the sync service, made up here. The page shows them exactly as
// it would show real ones, and says that they are invented. Always the same ones on the same day; what is marked or deleted stays so
// until the page is loaded again.
import { dayBefore } from "./dashboard-numbers.js";

const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(Date.now());
// "Random" numbers from 0 to 1 that are always the same
function dice(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PAGES = { study: .31, home: .26, mensa: .18, rooms: .12, map: .07, trends: .03, predict: .02, saved: .01 };
const DEVICES = { phone: .52, "phone app": .17, desktop: .26, tablet: .04, "tablet app": .01 };
const ERRORS = [["map3d.js:812 TypeError: Cannot read properties of null (reading …)", 0, .3], ["js/outdoor/pins.js:64 RangeError: Invalid array length", 2, .1], ["app.js:2210 TypeError: undefined is not an object (evaluating …)", 6, .6]];
const FILES = { "menus.json": .55, sharedmobility: .35, "foodtrucks.json": .1 };

function perDay(days) {
  const last = today(), rows = [], counts = [], checks = [];
  for (let ago = 2 * days; ago >= 0; ago--) {
    const day = dayBefore(last, ago), roll = dice(Date.parse(day) / 864e5), week = new Date(day).getUTCDay(), quiet = week === 0 || week === 6 ? .3 : 1;
    const visitors = Math.round((190 + (180 - ago) * .9) * quiet * (.8 + .4 * roll()) * (ago ? 1 : .45)), some = (chance, most) => (roll() < chance ? Math.ceil(roll() * most) : 0);
    const add = (list, what, n) => { if (n) list.push({ day, what, n }); };
    add(rows, "first", visitors); add(rows, "view", Math.round(visitors * (2.4 + roll() * .5))); add(rows, "error", some(.25, 3)); add(rows, "failed", some(.3, 5));
    add(counts, "dish-rate", Math.round(visitors * .04 * roll() * 2)); add(counts, "place-rate", some(.6, 4)); add(counts, "place-report", ago ? some(.5, 6) : 7);
    const all = ago ? 144 : 61, failed = ago === 9 ? 5 : ago === 2 * days - 3 ? 9 : 0, slow = some(.3, 4);
    checks.push({ day, good: all - failed - slow, slow, failed, aged: all - failed, age_sum: Math.round((all - failed) * (6 + roll() * 3)), age_most: ago === 9 ? 74 : 12 + Math.round(roll() * 9), old: ago === 9 ? 2 : 0 });
  }
  return { rows, counts, checks };
}

function summary(days) {
  const { rows, counts, checks } = perDay(days), from = dayBefore(today(), days - 1), total = (what) => rows.filter((r) => r.what === what && r.day >= from).reduce((n, r) => n + r.n, 0);
  const parts = (what, shares) => Object.entries(shares).map(([name, share]) => ({ what, name, n: Math.round(total(what) * share) })).filter((x) => x.n);
  return {
    today: today(), days, perDay: rows, counts, checks, since: { hits: dayBefore(today(), 300), counts: dayBefore(today(), 300), checks: dayBefore(today(), 300) },
    names: [...parts("view", PAGES), ...parts("first", DEVICES), ...parts("failed", FILES)],
    errors: ERRORS.filter(([, ago]) => ago < days).map(([name, ago, share]) => ({ name, n: Math.max(1, Math.round(total("error") * share)), last: dayBefore(today(), ago) })),
    last: { last_at: Date.now() - 4 * 60e3, last_state: "good", last_age: 8 },
    places: { places: 23, stars: 341, votes: 86 }, dishes: { votes: 412, stars: 1622 },
    top: [["space:Example reading room", 19, 84], ["space:Example library", 15, 61], ["space:Invented hall", 11, 39], ["space:Made-up lounge", 8, 34], ["space:Pretend study room", 6, 21]].map(([place, votes, stars]) => ({ place, votes, stars })),
    reports: [{ place: "space:Example library", kind: "full", people: 4 }, { place: "room:Invented room 12", kind: "locked", people: 2 }, { place: "space:Pretend study room", kind: "wifi", people: 1 }],
    messages: ["new", "done"].map((state) => ({ state, n: messages.filter((m) => m.state === state).length })), hitsMost: 60000,
  };
}

let messages = [
  [0, "problem", "The map stays white on my old phone.\nIt worked last week.", "someone@example.org", "map", "phone", "new"],
  [1, "request", "Could you add the opening hours of the coffee corners?", null, null, null, "new"],
  [1, "feedback", "I like the walking times. Thank you!", null, "study", "desktop", "new"],
  [3, "problem", "This one has <b>HTML</b> in it. It is only text here: <img src=x onerror=alert(1)>", "html@example.org", null, null, "new"],
  [4, "feedback", "Cheap watches for every student, today only!", null, null, null, "new", true],
  [6, "request", "A dark map by default would be nice.", "someone@example.org", "map", "phone", "done"],
  [12, "feedback", "The dish photos load fast now.", null, "mensa", "phone", "done"],
].map(([ago, kind, text, email, page, device, state, spam], i) => ({ id: 60 - i, day: dayBefore(today(), ago), kind, text, email, page, device, state, ...(spam && { spam }) }));

const CHANGE = {
  done: (m, { id }) => m.id === id && Object.assign(m, { state: "done" }), new: (m, { id }) => m.id === id && Object.assign(m, { state: "new" }),
  delete: (m, { id }) => m.id === id, deleteFrom: (m, { email }) => m.email?.toLowerCase() === email.toLowerCase(),
};
function change(body) {
  const hit = messages.filter((m) => CHANGE[body.do](m, body));
  if (body.do.startsWith("delete")) messages = messages.filter((m) => !hit.includes(m));
  return { changed: hit.length };
}

// Answers as withToken() in dashboard-service.js does
export async function demo(path, body = null) {
  const { pathname, searchParams: how } = new URL(path, location.origin);
  if (pathname === "/admin/summary") return { status: 200, answer: summary(Number(how.get("days"))) };
  if (body) return { status: 200, answer: change(body) };
  return { status: 200, answer: { messages: messages.filter((m) => ["state", "kind"].every((k) => !how.get(k) || m[k] === how.get(k))).map((m) => ({ ...m })), more: false } };
}
