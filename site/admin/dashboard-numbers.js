// From the answer of the service (GET /admin/summary) to what the owner's page shows. Only numbers and words, no page
// (scripts/test_dashboard.mjs). Whatever is missing in the answer, because its table isn't there, becomes null: "Not set up".

const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0), sum = (list) => list.reduce((a, b) => a + b, 0);
export const dayBefore = (day, n) => new Date(Date.parse(day) - n * 24 * 3600e3).toISOString().slice(0, 10);
// The last n days, the oldest first
export const daysUntil = (day, n) => Array.from({ length: n }, (_, i) => dayBefore(day, n - 1 - i));

// { "2026-12-24": 5 } of one kind of thing
const byDay = (rows, what) => new Map(rows.filter((r) => what.includes(r.what)).map((r) => [r.day, r])), at = (map, days) => days.map((d) => num(map.get(d)?.n));
function addUp(rows, what) {
  const all = new Map();
  for (const r of rows) if (what.includes(r.what)) all.set(r.day, { n: num(all.get(r.day)?.n) + num(r.n) });
  return all;
}

// In % against the same number of days before. Today isn't over, so it is left out on both sides. null: there is nothing to compare with
export function changeOf(now, before) {
  if (!before) return null;
  return Math.round((now - before) / before * 100);
}
const twoSpans = (today, n) => [daysUntil(dayBefore(today, 1), n), daysUntil(dayBefore(today, n + 1), n)];

/* ---- One thing that is counted: { total, list: per day, change } ---- */
function counted(s, rows, what, since) {
  if (!rows) return null;
  const map = addUp(rows, what), list = at(map, daysUntil(s.today, s.days)), [now, before] = twoSpans(s.today, s.days);
  const comparable = !!since && since <= before[0];
  return { total: sum(list), list, change: comparable ? changeOf(sum(at(map, now)), sum(at(map, before))) : null };
}

/* ---- The check of every 10 minutes ---- */
const share = (rows) => { const all = sum(rows.map((c) => num(c.good) + num(c.slow) + num(c.failed))); return all ? (all - sum(rows.map((c) => num(c.failed)))) / all * 100 : null; };
const ageOf = (rows) => { const n = sum(rows.map((c) => num(c.aged))); return n ? sum(rows.map((c) => num(c.age_sum))) / n : null; };
function checked(s) {
  if (!s.checks?.length) return null;
  const map = new Map(s.checks.map((c) => [c.day, c])), rows = (days) => days.map((d) => map.get(d)).filter(Boolean), days = daysUntil(s.today, s.days), [now, before] = twoSpans(s.today, s.days), here = rows(days);
  const comparable = !!s.since?.checks && s.since.checks <= before[0], shares = [share(rows(now)), share(rows(before))], ages = [ageOf(rows(now)), ageOf(rows(before))];
  return {
    share: share(here), slow: sum(here.map((c) => num(c.slow))), failed: sum(here.map((c) => num(c.failed))),
    days: days.map((d) => { const c = map.get(d); return c ? { failed: num(c.failed), all: num(c.good) + num(c.slow) + num(c.failed) } : null; }),
    points: comparable && !shares.includes(null) ? Math.round((shares[0] - shares[1]) * 100) / 100 : null, // percentage points
    age: { average: ageOf(here), most: here.length ? Math.max(...here.map((c) => num(c.age_most))) : null, list: days.map((d) => (map.get(d) ? ageOf([map.get(d)]) : null)),
      change: comparable && !ages.includes(null) ? changeOf(ages[0], ages[1]) : null },
    last: s.last && { at: num(s.last.last_at), state: String(s.last.last_state), age: s.last.last_age === null ? null : num(s.last.last_age) },
  };
}

/* ---- Names with a number, the biggest first ---- */
const named = (rows, what) => rows?.filter((r) => r.what === what).map((r) => [String(r.name), num(r.n)]).sort((a, b) => b[1] - a[1]) ?? null;
// "phone app" and "phone" are one kind of device: { kinds: [["phone", 12], …], all, app: how many of them opened the app on the home screen }
export const KINDS = ["phone", "desktop", "tablet"];
function devicesOf(rows) {
  if (!rows) return null;
  const list = named(rows, "first"), kinds = KINDS.map((kind) => [kind, sum(list.filter(([name]) => name.split(" ")[0] === kind).map(([, n]) => n))]);
  return { kinds, all: sum(kinds.map(([, n]) => n)), app: sum(list.filter(([name]) => name.endsWith(" app")).map(([, n]) => n)) };
}
const average = (x) => (x && num(x.votes) ? { stars: num(x.stars) / num(x.votes), votes: num(x.votes) } : null);

export function numbersOf(s) {
  const hits = s.perDay, counts = s.counts, sinceHits = s.since?.hits, sinceCounts = s.since?.counts;
  return {
    days: daysUntil(s.today, s.days), today: s.today, span: s.days,
    visitors: counted(s, hits, ["first"], sinceHits), views: counted(s, hits, ["view"], sinceHits),
    errors: counted(s, hits, ["error"], sinceHits), failed: counted(s, hits, ["failed"], sinceHits),
    ratings: counted(s, counts, ["dish-rate", "place-rate"], sinceCounts), reports: counted(s, counts, ["place-report"], sinceCounts),
    check: checked(s),
    pages: named(s.names, "view"), files: named(s.names, "failed"), devices: devicesOf(s.names),
    newest: s.errors?.map((e) => ({ name: String(e.name), n: num(e.n), last: String(e.last) })) ?? null,
    places: average(s.places), dishes: average(s.dishes),
    top: s.top?.map((p) => ({ place: String(p.place), ...average(p) })) ?? null,
    today_reports: s.reports?.map((r) => ({ place: String(r.place), kind: String(r.kind), people: num(r.people) })) ?? null,
    messages: s.messages && Object.fromEntries(["new", "done"].map((state) => [state, num(s.messages.find((m) => m.state === state)?.n)])),
    isFull: num(byDay(counts ?? [], ["hits"]).get(s.today)?.n) >= num(s.hitsMost) && num(s.hitsMost) > 0, // the counting stopped for today
  };
}
