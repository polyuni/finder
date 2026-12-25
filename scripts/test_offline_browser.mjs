// Offline and bad internet in a real browser, with the real sw.js and the site as it is published (offline_help.mjs). Needs Playwright.
//   node scripts/test_offline_browser.mjs                all parts, two at a time, about a minute and a half
//   node scripts/test_offline_browser.mjs slow days      only these; SHOTS=<folder> in front of it keeps screenshots
import { spawn } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const NAMES = ["pages", "desktop", "slow", "update", "days", "send", "room"], picked = process.argv.slice(2);
if (picked.length !== 1) { // every part has a server and a browser of its own
  const left = picked.length ? [...picked] : [...NAMES]; let failed = false;
  const next = async () => { while (left.length) await new Promise((done) => spawn(process.execPath, [fileURLToPath(import.meta.url), left.shift()], { stdio: "inherit" }).on("close", (code) => { failed ||= code !== 0; done(); })); };
  await Promise.all([next(), next()]); process.exit(failed ? 1 : 0);
}
const PART = picked[0], SHOTS = process.env.SHOTS;
const { close, HOME, net, network, version, visitor } = await import("./offline_help.mjs");
const problems = []; let count = 0, where = "";
const check = (ok, what) => { count++; if (!ok) problems.push(`${PART}, ${where}: ${what}`); };
const shot = (v, name) => (SHOTS ? v.shot(join(SHOTS, `${name}.png`)) : null);
// One visit to the start page, until everything is on the device; then the browser is closed. Gives its folder
async function firstVisit(options) {
  const v = await visitor(options); await v.open(); await v.ready(40e3); check(!v.problems.length, `errors: ${v.problems}`);
  await v.ctx.close(); return v.dir;
}

/* ---- Every page after one visit to the start page, in German, light ---- */
async function pages(width, height) {
  net.site = version(); const kept = { lang: '"de"', theme: '"light"', at: '"HG"' }, dir = await firstVisit({ width, height, kept });
  network("off"); const v = await visitor({ width, height, dir }), missed = []; await v.ctx.setOffline(true);
  v.page.on("requestfailed", (r) => { if (r.url().startsWith(HOME)) missed.push(r.url().slice(HOME.length)); });
  const PAGES = { "": /Lernplätze.*Platz.*Räume.*Mensa/, "#study": /Wie voll es jetzt ist.*% voll/, "#rooms": /freie Räume/, "#mensa": /Polyterrasse/, "#trends": /ruhig/, "#predict": /Prognose/, "#saved": /gemerkt/i, "#timetable": /Stundenplan/, "#dayplan": /Stundenplan/ };
  for (const [hash, has] of Object.entries(PAGES)) {
    where = hash || "#home"; await v.open(hash); await v.wait(400); const text = await v.text("#main"); check(has.test(text), text.slice(0, 200));
    if (!/timetable/.test(hash)) check(/Gespeicherte Zahlen, Stand heute 10:59/.test(await v.text(".savedat")), `the quiet line: "${await v.text(".savedat")}"`);
    check(await v.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "wider than the screen"); await shot(v, `${PART}${hash.slice(1) || "home"}`);
  }
  where = "map"; await v.open("#map"); await v.page.waitForSelector("#mv.ready", { timeout: 25e3 }); check(/38%/.test(await v.text("#pins")), "no counts on the map"); await shot(v, `${PART}map`);
  where = "outside"; await v.press("[data-act=outside]"); await v.press("[data-v=water]"); check(await v.page.evaluate(() => document.querySelector("[data-v=water]").getAttribute("aria-checked")) === "true", "the switch doesn't work");
  await v.press("[data-v=share]"); await v.wait(300); check(/Braucht Internet/.test(await v.text("[data-ostate=share]")), `shared bikes: ${await v.text("[data-ostate=share]")}`);
  where = "search"; await v.open(); await v.page.evaluate(() => document.querySelector("#q").focus()); await v.page.keyboard.type("HG D 1"); await v.wait(500); check(/HG D 1/.test(await v.text("#hits")), "nothing found");
  where = "bell"; await v.open(); await v.press("#bellBtn"); check(/Du bist offline.*heute 10:59/.test(await v.text("#stale")), await v.text("#stale"));
  where = "settings"; await v.open(); await v.settings(); const row = () => v.page.evaluate(() => document.querySelector(".offrow").textContent.replace(/\s+/g, " "));
  await v.wait(600); check(/Bereit, gespeichert heute 1\d:\d\d · \d,?\d* ?MB/.test(await row()) || /Bereit, gespeichert heute.*\d[.,]\d MB/.test(await row()), await row());
  const all = await v.page.evaluate(() => document.querySelector("#prefs, dialog[open]").textContent); check((all.match(/Braucht Internet/g) || []).length >= 3, "Legi and sync don't say that they need internet");
  where = "privacy"; await v.open("privacy.html", { ready: "#delete" }); await v.wait(300); check(/Was diese Seite speichert/.test(await v.text("body")), "not in German"); await shot(v, `${PART}privacy`);
  where = "all pages"; check(!missed.filter((x) => !/favicon|manifest/.test(x)).length, `not on the device: ${missed}`); check(!v.problems.length, `errors: ${v.problems}`);
  where = "delete everything"; v.page.on("dialog", (d) => d.accept()); await v.press("#delete"); await v.page.waitForFunction(() => document.querySelector("#deleted").textContent, null, { timeout: 8000 }); await v.wait(500);
  check(await v.page.evaluate(async () => (await caches.keys()).length + (await navigator.serviceWorker.getRegistrations()).length) === 0, `left: ${JSON.stringify(await v.copies())}`); await v.ctx.close();
}

/* ---- Bad internet ---- */
const counts = (percent) => { const file = JSON.parse(net.data["availability.json"]); for (const { attributes: a } of file.data) if (a.occupancyPercentage != null) a.occupancyPercentage = percent; return JSON.stringify(file); };
async function slow() {
  net.site = version(); const dir = await firstVisit(), v = await visitor({ dir });
  for (const [mode, name] of [["silent", "nothing ever comes"], [20e3, "very slow"], ["half", "it breaks in the middle"]]) {
    where = name; network(mode); const ms = await v.open("#study"); check(ms < 4000, `the copy came after ${ms} ms`); check(/38% full/.test(await v.text("#main")), "no numbers");
    check(/Saved numbers/.test(await v.text(".savedat")), "it isn't said that they are saved"); check((await v.page.evaluate(() => navigator.onLine)) === true, "the browser knows it");
    network(""); await v.open("#study"); await v.wait(1200); check(!await v.text(".savedat"), `${name}, then good again: still "${await v.text(".savedat")}"`);
  }
  where = "several slow answers"; network("silent", /data\//); await v.open("#study"); await v.page.reload({ waitUntil: "commit" }); const since = Date.now(); await v.page.waitForSelector("#main .view"); check(Date.now() - since < 1500, `the second time it waited ${Date.now() - since} ms again`);
  where = "late answers"; network(""); await v.open("#study"); await v.wait(1000); net.data["availability.json"] = counts(77); network(3500, /data\//);
  await v.open("#study"); check(/38% full/.test(await v.text("#main")), "not the copy at first"); await v.page.evaluate(() => scrollTo(0, 500)); const top = await v.page.evaluate(() => scrollY);
  await v.page.waitForFunction(() => /77% full/.test(document.querySelector("#main").innerText), null, { timeout: 8000 }).catch(() => check(false, "the late numbers aren't shown")); check(await v.page.evaluate(() => scrollY) === top, "the page jumped");
  network(""); await v.wait(200); net.data["availability.json"] = counts(38);
  where = "a popup is open"; network(3500, /data\//); await v.open("#study"); await v.press("#main .pc h3 a"); await v.wait(4500); check(await v.page.evaluate(() => !!document.querySelector("#sheet[open]")), "it was closed"); network("");
  where = "back online"; await v.open("#study"); await v.wait(800); network("off"); await v.ctx.setOffline(true); await v.wait(600); check(/Saved numbers/.test(await v.text(".savedat")), "offline isn't noticed"); net.data["availability.json"] = counts(66);
  network(""); await v.ctx.setOffline(false); await v.page.waitForFunction(() => /66% full/.test(document.querySelector("#main").innerText), null, { timeout: 5000 }).catch(() => check(false, "no fresh numbers without a tap"));
  check(!await v.text(".savedat"), "still saved"); check(!v.problems.length, `errors: ${v.problems}`); await v.ctx.close(); net.data["availability.json"] = counts(38);
  where = "nothing on the device"; network("silent", /app\.js|data\//); const w = await visitor(); await w.page.goto(HOME, { waitUntil: "commit" }); await w.wait(9500); check(/longer than usual.*Try again/.test(await w.text("body")), "no way to try again");
  network(""); await w.press(".slowly a"); await w.page.waitForSelector("#main .view", { timeout: 8000 }); await w.ctx.close();
}

/* ---- A new version ---- */
async function update() {
  const old = version(), next = version((site, put) => { put("i18n/en.json", '"study": "Study places"', '"study": "Study spots"'); put("sun.js", "\n", "\n// new\n"); });
  net.site = old; const dir = await firstVisit(); const title = (v) => v.text("#main .now a:first-child .t"), v = await visitor({ dir }); await v.open("#home"); check(/Study places/.test(await title(v)), await title(v));
  where = "it breaks off"; net.site = next; net.asked = []; network("half", /mensa\.js|style\.css/); await v.open(); await v.wait(6500);
  const some = await v.copies(); check(Object.keys(some).filter((x) => x.startsWith("rf-app-")).length === 2, `not begun: ${JSON.stringify(some)}`);
  await v.open(); check(/Study places/.test(await title(v)), "a version that isn't complete is used"); await v.ctx.close();
  network("off"); const off = await visitor({ dir }); await off.open(); check(/Study places/.test(await title(off)), "offline: not the old one"); await off.open("#map"); await off.page.waitForSelector("#mv.ready", { timeout: 25e3 }); check(!off.problems.length, `errors: ${off.problems}`); await off.ctx.close();
  where = "it goes on"; network(""); const before = net.asked.length, on = await visitor({ dir }); await on.open(); const asked = () => net.asked.slice(before);
  check(await on.until(async () => await on.complete() === 2), "it is never complete");
  check(asked().includes("mensa.js") && !asked().some((x) => /three\.min|model\//.test(x)), `loaded again: ${asked()}`);
  check(!net.asked.some((x) => /three\.min|model\/|img\/bd?\//.test(x)), "files that are the same were loaded again");
  await on.open(); check(/Study spots/.test(await title(on)), "the new version isn't used"); await on.wait(5000); const left = await on.copies(); check(Object.keys(left).filter((x) => x.startsWith("rf-app-")).length === 1, `the old one is still there: ${JSON.stringify(left)}`); await on.ctx.close();
  network("off"); const last = await visitor({ dir }); await last.open(); check(/Study spots/.test(await title(last)), "offline: not the new one"); await last.open("#map"); await last.page.waitForSelector("#mv.ready", { timeout: 25e3 }); await last.ctx.close();
}

/* ---- The next day, and a week later ---- */
async function days() {
  // a dish that says what is in it, and none that says nothing; and what is served on one day only
  const menus = JSON.parse(net.data["menus.json"]), named = menus.dishes.filter((d) => d.meal === "lunch" && d.m === menus.dishes[0].m); for (const d of menus.dishes) if (d.name === named[0].name) d.allerg = ["Milch"];
  menus.dishes.push({ ...named[0], date: "2027-05-26", name: "Only on Wednesday", key: "only on wednesday" }, { ...named[0], date: "2027-05-27", name: "Only on Thursday", key: "only on thursday" }); net.data["menus.json"] = JSON.stringify(menus);
  net.site = version(); const dir = await firstVisit(), LIVE = /Go now|How full it is right now|Counted live/; network("off");
  const hourLater = await visitor({ dir, days: 2 / 24 }); where = "two hours later"; await hourLater.open("#study"); let text = await hourLater.text("#main"); check(!LIVE.test(text) && /How full it usually is/.test(text) && /% full usually/.test(text), text.slice(0, 300));
  await hourLater.open("#trends"); await hourLater.wait(300); check(!/Go now|NOW ·/.test(await hourLater.text("#main")), "Trends: as if it were live"); await hourLater.open("#map"); await hourLater.page.waitForSelector("#mv.ready", { timeout: 25e3 }); check(/usually \d+%/.test(await hourLater.text("#pins")), await hourLater.text("#pins")); await shot(hourLater, "later-map");
  await hourLater.open("#study"); await hourLater.press("#main .pc h3 a"); check(/Usually today, 13:00/i.test(await hourLater.text("#sheet .big3")), await hourLater.text("#sheet .big3")); await hourLater.ctx.close();
  where = "the next day"; const v = await visitor({ dir, days: 1 }); await v.open("#mensa"); await v.wait(300); text = await v.text("#main"); check(/Only on Thursday/.test(text) && !/Only on Wednesday/.test(text), `the menu: ${text.slice(0, 300)}`); check(/Saved numbers from Wed 26 May/.test(text), "from when isn't said");
  // left out: milk. The first dish has some; the others don't say what is in them, so they are never "without"
  await v.page.evaluate(() => localStorage.setItem("mensaHide", '{"no-milk":1}')); await v.open("#mensa"); await v.wait(300); text = await v.text("#main"); check(!text.includes("Only on Thursday"), "a dish with milk is shown"); check(/not known|doesn’t say|unknown|don’t know/i.test(text), `allergens that aren't known: ${text.slice(0, 400)}`);
  await v.open("#rooms"); await v.wait(300); check(/free classrooms/.test(await v.text("#main")), "the bookings of the next day are known"); await v.ctx.close();
  where = "a week later"; const w = await visitor({ dir, days: 7 }); for (const hash of ["#mensa", "#rooms", ""]) { await w.open(hash); await w.wait(300); text = await w.text("#main"); check(/Not known without internet/.test(text) && !/Only on|free for|Serves|mensas are open now/.test(text), `${hash}: ${text.slice(0, 300)}`); await shot(w, `week-${hash.slice(1) || "home"}`); }
  await w.open("#map"); await w.page.waitForSelector("#mv.ready", { timeout: 25e3 }); for (const kind of ["rooms", "mensa"]) { await w.press(`[data-sub="mapk:${kind}"]`); await w.wait(400); text = await w.text("#mlist"); check(/Not known/.test(text) && !/\d+ (of \d+ )?free/.test(text), `map, ${kind}: ${text.slice(0, 200)}`); }
  await w.open("#study"); check(!LIVE.test(await w.text("#main")), "live after a week"); check(!w.problems.length, `errors: ${w.problems}`); await w.ctx.close();
}

/* ---- Sent later, once ---- */
async function send() {
  net.site = version(); const dir = await firstVisit(), v = await visitor({ dir }); await v.open(); await v.wait(800);
  network("off"); await v.ctx.setOffline(true); net.sent = [];
  where = "offline"; await v.open("#mensa"); await v.wait(400); await v.press("#main [data-rate]"); await v.press("[data-scstar='4']"); await v.press("[data-scope=all]"); await v.press("[data-scope=save]"); check(Object.values((await v.stored("outbox"))?.dish || {})[0] === 4, "the stars of a dish don't wait");
  await v.open("#study"); await v.press("#main .pc h3 a"); await v.wait(300); await v.press("#sheet [data-k=say3]"); check(/It is sent by itself/.test(await v.text("#sheet [data-said=box]")), await v.text("#sheet")); await v.press("#sheet [data-k=say5]");
  await v.press("#sheet [data-k=sayreport]"); await v.press('#sayPopup [data-v="full"]'); await v.press("#sayPopup [data-k=saysend]"); check(/again today/.test(await v.text("#sheet [data-said=box]")), "the report"); await shot(v, "send-later"); await v.ctx.close();
  where = "opened again, still offline"; const w = await visitor({ dir }); await w.ctx.setOffline(true); await w.open("#study"); await w.press("#main .pc h3 a"); await w.wait(300); check(/You gave it 5 stars/.test(await w.text("#sheet")), await w.text("#sheet [data-said=box]"));
  where = "online"; network(""); await w.ctx.setOffline(false); await w.until(async () => await w.stored("outbox") === null, 8000); await w.wait(500); const sent = net.sent.filter((x) => !/^\/hits/.test(x));
  check(sent.length === 3 && ["/ratings", "/places/rate", "/places/report"].every((path) => sent.filter((x) => x.startsWith(`${path} `)).length === 1) && sent.some((x) => /"stars":5/.test(x)) && sent.some((x) => /"r":4/.test(x)), `sent: ${sent.join(" ; ")}`);
  check(await w.stored("outbox") === null, "it still waits"); await w.open("#mensa"); await w.wait(1000); check(net.sent.filter((x) => !/^\/hits/.test(x)).length === 3, "sent twice"); check(!w.problems.length, `errors: ${w.problems}`);
  where = "the next day"; await w.ctx.setOffline(true); network("off"); await w.open("#study"); await w.press("#main .pc h3 a"); await w.wait(300); check(/You reported: full/.test(await w.text("#sheet")), `the report isn't known: ${await w.text("#sheet [data-said=box]")} ${JSON.stringify(await w.stored("placeReports"))}`); await w.press("#sheet [data-act=sayundo]"); await w.ctx.close(); network(""); net.sent = [];
  const z = await visitor({ dir, days: 1 }); await z.open(); await z.wait(1500); check(!net.sent.some((x) => /report/.test(x)), "yesterday's report was sent"); await z.ctx.close();
}

/* ---- The device is full ---- */
async function room() {
  const old = version(), next = version((site, put) => put("sun.js", "\n", "\n// new\n"));
  net.site = old; const v = await visitor(); await v.open(); await v.ready(40e3); await v.open("#map-study-HCI"); await v.page.waitForSelector("#mv.ready", { timeout: 25e3 }); await v.wait(800);
  const has = (path) => v.page.evaluate(async (p) => !!await caches.match(new URL(p, location.href).href), path); check(await has("img/model/hoenggerberg.js"), "another campus isn't kept when it is opened");
  await v.page.evaluate(async () => { const c = await caches.open("rf-photos-2027-05"); await c.put("https://ethz.ch/x.jpg", new Response("x".repeat(3e5))); });
  const cdp = await v.ctx.newCDPSession(v.page), used = async () => (await v.page.evaluate(() => navigator.storage.estimate())).usage;
  const origin = new URL(HOME).origin, quota = await used() + 1e6; await cdp.send("Storage.overrideQuotaForOrigin", { origin, quotaSize: quota });
  net.site = next; await v.open(); await v.wait(8000);
  where = "an update without room"; check(!(await v.copies())["rf-photos-2027-05"], "the photos are still there"); check(!await has("img/model/hoenggerberg.js"), "the other campus is still there"); check(await has("app.js") && await has("img/model/zentrum.js") && await has("data/menus.json"), "code or data is gone");
  network("off"); await v.open("#mensa"); check(/Polyterrasse/.test(await v.text("#main")), "it doesn't open offline any more"); await v.open("#map"); await v.page.waitForSelector("#mv.ready", { timeout: 25e3 });
  where = "with room again"; network(""); await cdp.send("Storage.overrideQuotaForOrigin", { origin }); await v.open(); await v.ready(20e3); check(!v.problems.length, `errors: ${v.problems}`); await v.ctx.close();
}

try { await { pages: () => pages(390, 844), desktop: () => pages(1280, 800), slow, update, days, send, room }[PART](); } catch (error) { problems.push(`${PART}, ${where}: ${error.stack.split("\n").slice(0, 3).join(" ")}`); }
close(); console.log(problems.length ? [...new Set(problems)].join("\n") : `offline, ${PART} ok: ${count} checks`); process.exit(problems.length ? 1 : 0);
