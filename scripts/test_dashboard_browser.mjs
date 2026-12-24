// Counting visits and the owner's page in the browser: the real site and the real Worker (sync/worker.js) behind it, with a pretend KV
// and D1. Needs Playwright, data in site/data and the SQLite of Node (22.5 or newer):
//   node scripts/test_dashboard_browser.mjs [folder for screenshots]
import { answers, check, finish, PUBLISHED, service, test, visitor } from "./browser_help.mjs";

const hits = () => Object.fromEntries(service.env.DB.rows("hits").map((r) => [`${r.what} ${r.name}`, r.n]));
const inOrder = (x) => JSON.stringify(typeof x === "object" ? Object.entries(x).sort() : x), same = (a, b, what) => check(inOrder(a) === inOrder(b), `${what}: ${JSON.stringify(a)}`);
const posts = (v) => v.asked.filter((x) => x === "POST /hits").length;
// The page is put away, as when somebody goes to another app, and comes back
const away = async (v, hidden = true) => { await v.page.evaluate((h) => { Object.defineProperty(document, "hidden", { get: () => h, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }, hidden); await v.wait(200); };

/* ---- A visit: one small request at its end ---- */
{
  test.where = "a visit"; await service.fresh(); const v = await visitor({ published: true });
  await v.open("#home", 1500); for (const page of ["study", "mensa", "study"]) { await v.page.evaluate((h) => { location.hash = h; }, page); await v.wait(300); }
  check(posts(v) === 0, "something is sent while the page is open"); await away(v); await away(v, false); await away(v);
  check(posts(v) === 1, `sent ${posts(v)} times`); same(hits(), { "first phone": 1, "view home": 1, "view study": 2, "view mensa": 1 }, "counted");
  check(await v.stored("countedOn") !== null && !(await v.page.context().cookies()).length, "the day isn't kept, or there is a cookie");
  await v.open("#map", 800); await away(v); same(hits()["first phone"], 1, "a second visit on the same day is no new visitor"); check(hits()["view map"] === 1, "the second visit isn't counted");
  // left by closing it or going to another page: Playwright doesn't see what a page sends on its way out, so it is written down here
  await v.ctx.addInitScript(() => { const real = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = (to, text) => { localStorage.setItem("sent", `${to} ${text}`); return real(to, text); }; });
  await v.page.evaluate(() => localStorage.removeItem("countedOn")); await v.open("#rooms", 800); await v.page.goto(`${PUBLISHED}privacy.html`);
  check((await v.stored("sent"))?.endsWith('/hits {"hits":[{"t":"first","device":"phone","app":false},{"t":"view","page":"rooms"}]}'), `sent when it is left: ${await v.stored("sent")}`);
  await v.ctx.close();
}

/* ---- What goes wrong ---- */
{
  test.where = "errors"; await service.fresh(); const v = await visitor({ published: true, width: 1440, height: 900 }); v.missing = /weather\.json|closures\.txt/;
  await v.open("#home", 1500);
  await v.page.evaluate(() => { for (let i = 0; i < 3; i++) setTimeout(() => { throw Object.assign(new TypeError("no place 'HG E 30' for kim@example.ch"), { stack: `at ${location.origin}/finder/map3d.js?v=1:7:1` }); }); Promise.reject(new Error("from an extension")); });
  await v.wait(300); test.problems = test.problems.filter((x) => !/no place|from an extension/.test(x)); await away(v);
  same(hits(), { "first desktop": 1, "view home": 1, "failed closures.txt": 1, "failed weather.json": 1, "error map3d.js:7 TypeError: no place … for …": 1 }, "counted");
  await v.ctx.close();
}

// app.js stops at its start, before it has asked the service for anything: the owner must hear of that above all
{
  test.where = "broken start"; await service.fresh(); const v = await visitor({ published: true }); await v.ctx.addInitScript(() => Object.defineProperty(Document.prototype, "fonts", { get: () => undefined }));
  await v.page.goto(v.home); await v.wait(4500); check(test.problems.some((x) => /broken start: .*undefined/.test(x)), "it isn't broken: this tests nothing"); test.problems = test.problems.filter((x) => !/broken start: .*undefined/.test(x)); await away(v);
  check(Object.keys(hits()).some((x) => /^error app\.js:\d+ TypeError: Cannot read properties of undefined/.test(x)), `counted: ${JSON.stringify(hits())}`); await v.ctx.close();
}

/* ---- Nothing is counted: switched off, not wanted, not a visit, or the service doesn't take it ---- */
const quiet = async (where, how, { setUp, address = "#home", also } = {}) => {
  test.where = where; await service.fresh(); const v = await visitor({ published: true, ...how }); await setUp?.(v);
  await v.open(address, 1200); await v.page.evaluate(() => { location.hash = "study"; }); await v.wait(300); await away(v); check(posts(v) === 0 && await v.stored("countedOn") === null, "something is counted"); await also?.(v); await v.ctx.close();
};
const inBrowser = (v, name, value) => v.ctx.addInitScript(([k, x]) => Object.defineProperty(Navigator.prototype, k, { get: () => x }), [name, value]);
await quiet("localhost", { published: false });
await quiet("test mode", {}, { address: "?test=1#home" });
await quiet("Do Not Track", {}, { setUp: (v) => inBrowser(v, "doNotTrack", "1") });
await quiet("Global Privacy Control", {}, { setUp: (v) => inBrowser(v, "globalPrivacyControl", true) });
await quiet("switched off", { kept: { countOff: "true" } });
await quiet("older service", { service: answers({ ratings: {}, features: { places: false, feedback: true } }) });
await quiet("service not reachable", { service: (r) => r.abort() });

/* ---- The tour shows pages by itself: they don't count, the page before it does ---- */
{
  test.where = "tour"; await service.fresh(); const v = await visitor({ published: true, width: 1440, height: 900 }); await v.open("#home", 1200);
  const step = async (a) => { await v.page.evaluate((x) => document.querySelector(`#tour [data-a="${x}"]`).click(), a); await v.wait(2500); };
  await v.page.evaluate(() => { location.hash = "tour"; }); await v.page.waitForSelector('#tour [data-a="start"]', { timeout: 20000 }); await v.wait(500);
  await step("start"); await step("next"); await step("next"); check(!/^#home/.test(new URL(v.page.url()).hash) || await v.page.evaluate(() => document.querySelector("#tabs a[aria-current]")?.dataset.tab !== "home"), "the tour stays on the start page: this tests nothing");
  await v.page.keyboard.press("Escape"); await v.wait(1500); check(!await v.there("#tour"), "the tour is still open"); await away(v);
  same(hits(), { "first desktop": 1, "view home": 1 }, "counted"); await v.ctx.close();
}

/* ---- The privacy page says whether visits are counted ---- */
for (const [where, how, counted] of [["on", "real", true], ["older service", answers({ ratings: {} }), false], ["not reachable", (r) => r.abort(), true]]) {
  test.where = `privacy page, ${where}`; await service.fresh(); const v = await visitor({ published: true, service: how }); await v.page.goto(`${v.home}privacy.html`); await v.wait(600); const text = await v.text("main");
  check(/Visits are counted: how often/.test(text) === counted && /400 days/.test(text) === counted && /Right now your visits aren’t counted/.test(text) !== counted, "says something else"); check(!posts(v), "is counted itself"); await v.ctx.close();
}

/* ---- The switch in Settings: there only while the service counts ---- */
for (const phone of [true, false]) {
  test.where = `switch, ${phone ? "phone" : "desktop"}`; await service.fresh(); const v = await visitor({ published: true, ...(phone ? {} : { width: 1440, height: 900 }) }), ROW = "#prefs [data-act=counted]";
  const about = async () => { await v.page.evaluate(() => { document.querySelector("#menuBtn").click(); document.querySelector("#dmenu [data-act=about]").click(); }); await v.wait(400); };
  const state = () => v.page.getAttribute(ROW, "aria-checked");
  await v.open("#home", 1200); await about(); check(await v.there(ROW), "no switch"); check(await state() === "true", "it isn't on");
  await v.press(ROW); check(await state() === "false" && await v.stored("countOff") === "true", "it can't be switched off"); await away(v); await away(v, false); check(posts(v) === 0, "it still sends");
  await v.open("#study", 1200); await about(); check(await state() === "false", "forgotten after a reload"); await v.page.focus(ROW); await v.page.keyboard.press("Space"); await v.wait(200); check(await state() === "true" && await v.stored("countOff") === null, "it can't be switched on with the keyboard");
  await v.page.evaluate(() => { document.querySelector("#prefs").close(); location.hash = "mensa"; }); await v.wait(300); await away(v); check(hits()["view mensa"] === 1, "doesn't count again");
  await v.ctx.close();
  test.where += ", Do Not Track"; const w = await visitor({ published: true, ...(phone ? {} : { width: 1440, height: 900 }) }); await inBrowser(w, "doNotTrack", "1"); await w.open("#home", 1200);
  await w.page.evaluate(() => { document.querySelector("#menuBtn").click(); document.querySelector("#dmenu [data-act=about]").click(); }); await w.wait(400); check(/your browser asks/.test(await w.text(ROW)), "doesn't say why it is off");
  await w.page.locator(ROW).click({ force: true }); check(await w.page.getAttribute(ROW, "aria-checked") === "false", "switched on against the browser"); w.service = answers({ ratings: {} }); await w.open("#home", 1200);
  await w.page.evaluate(() => { document.querySelector("#menuBtn").click(); document.querySelector("#dmenu [data-act=about]").click(); }); await w.wait(400); check(!await w.there(ROW), "a switch without a service that counts"); await w.ctx.close();
}
await finish("dashboard in the browser");
