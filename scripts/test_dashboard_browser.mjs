// Counting visits and the owner's page in the browser: the real site and the real Worker (sync/worker.js) behind it, with a pretend KV
// and D1. Needs Playwright, data in site/data and the SQLite of Node (22.5 or newer):
//   node scripts/test_dashboard_browser.mjs [folder for screenshots]
import { answers, check, finish, lowContrast, PUBLISHED, service, test, tooLow, tooWide, visitor } from "./browser_help.mjs";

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

/* ==== The owner's page ==== */
const KEY = "a key made up for these tests", PAGE = "admin/dashboard.html", BAD = "#problem", HOSTILE = "<img src=x onerror=\"window.hacked = 1\"><script>window.hacked = 1</script> & <b>bold</b> </td></table>";
const owner = async (how = {}, address = PAGE) => { const v = await visitor({ published: true, width: 1440, height: 900, ...how }); v.go = async (to = address) => { await v.page.goto(`${v.home}${to}`); await v.wait(500); }; await v.go(); return v; };
// What the owner's login needs in the Worker. minuteOver: as if the last code had been sent a while ago
const forOwner = () => Object.assign(service.env, { ADMIN_KEY: KEY, LOGIN_SECRET: "0123456789abcdef".repeat(4), LOGIN_SENDER: "test", TEST_MAILS: [] });
const lastCode = () => service.env.TEST_MAILS.at(-1).text.match(/\b\d{6}\b/)[0], wrongCode = (n = 1) => String((Number(lastCode()) + n) % 1e6).padStart(6, "0");
const minuteOver = () => service.env.DB.exec("UPDATE login_codes SET sent_at = 0");
// The two steps
const giveKey = async (v, key = KEY, stay = false) => { await v.page.fill("#key", key); if (stay) await v.page.check("#stay"); await v.page.click("#enter"); await v.wait(400); };
const giveCode = async (v, code = lastCode()) => { await v.page.fill("#code", code); await v.wait(500); };
const signIn = async (v, stay = false) => { minuteOver(); await giveKey(v, KEY, stay); await giveCode(v); };
// Everything the browser keeps: what is in both storages but the site's own settings
const kept = (v) => v.page.evaluate(() => [sessionStorage, localStorage].map((s) => Object.fromEntries(Object.entries({ ...s }).filter(([k]) => /admin/i.test(k)))));
const everything = (v) => v.page.evaluate(() => JSON.stringify([{ ...sessionStorage }, { ...localStorage }, document.cookie, location.href, performance.getEntriesByType("resource").map((e) => e.name)]));
const isToken = (x) => /^[0-9a-f]{64}$/.test(x?.adminToken) && Object.keys(x).length === 1;
const send = (path, body) => service.worker.fetch(new Request(`https://sync.example${path}`, { method: "POST", headers: { Origin: "https://polyuni.github.io" }, body: JSON.stringify(body) }), service.env);
const message = (text, more) => send("/feedback", { kind: "feedback", text, open: 9000, ...more });
// Everything there is to see, in a database that the real routes have filled
const filled = async () => {
  await service.fresh(); forOwner();
  await send("/hits", { hits: [{ t: "first", device: "phone", app: true }, { t: "view", page: "study", n: 3 }, { t: "view", page: "home" }, { t: "error", at: "app.js:7", what: "TypeError: x is <not> a function" }, { t: "failed", file: "menus.json" }] });
  for (const [i, stars] of [5, 2].entries()) { await send("/places/rate", { device: `device0000000000000${i}`, place: "space:HG E 30.7", stars }); await send("/places/report", { device: `device0000000000000${i}`, place: "room:HG E 5", kind: "locked" }); }
  await message(HOSTILE, { kind: "problem", email: "kim+a&b=c?d%e@example.ch" }); await message("The second message\nwith two lines"); service.env.DB.exec("UPDATE feedback SET page = 'map', device = 'phone' WHERE id = 2"); /* as from before 2027 */ await message("The third message", { kind: "request", email: "KIM+A&b=c?d%e@example.ch" });
  const real = globalThis.fetch; globalThis.fetch = async (url) => new Response(JSON.stringify({ at: new Date(Date.now() - 8 * 60e3).toISOString() }), { status: url.includes("status") ? 200 : 200 }); await service.worker.scheduled({}, service.env, {}); globalThis.fetch = real;
};
const messages = () => service.env.DB.rows("feedback").map((m) => `${m.id} ${m.state}`).join();

/* ---- Without the key and the code there is nothing ---- */
for (const phone of [false, true]) {
  test.where = `signing in, ${phone ? "phone" : "desktop"}`; await filled(); const v = await owner(phone ? { width: 390, height: 844 } : {}), mails = () => service.env.TEST_MAILS.length;
  const closed = async (what) => check(!await v.there("#board") && !await v.there("#inbox") && !await v.there("#controls") && await v.page.evaluate(() => !document.querySelector("#board").innerHTML && !document.querySelector("#inbox").innerHTML), `something is there: ${what}`);
  const atKey = async (what) => { check(await v.there("#signin") && !await v.there("#codein") && await v.focus() === "#key" && await v.page.inputValue("#key") === "", `not at the key: ${what}`); await closed(what); };
  const atCode = async (what) => { check(await v.there("#codein") && !await v.there("#signin") && await v.focus() === "#code", `not at the code: ${what}, ${await v.text(BAD)}`); await closed(what); same(await kept(v), [{}, {}], `kept: ${what}`); check(!(await everything(v)).includes("made"), `the key is somewhere: ${what}`); };
  // the key
  await atKey("at first"); check(!v.asked.length, `asked: ${v.asked}`); check(await v.page.getAttribute("#key", "type") === "password" && !await v.page.isChecked("#stay") && /^Stay signed in on this device for 30 days$/.test(await v.text(".dbstay")), "the key can be read, or staying signed in is on by itself");
  await giveKey(v, ""); check(/Type the admin key/.test(await v.text(BAD)), "an empty key"); await giveKey(v, "too short"); check(/at least 20/.test(await v.text(BAD)), "a short key"); await giveKey(v, "ü".repeat(25)); check(/at least 20/.test(await v.text(BAD)) && !v.asked.length, "sends what can't be a key");
  await giveKey(v, "this is not the right key at all"); check(/key is wrong/.test(await v.text(BAD)) && await v.there("#signin") && !await v.there("#codein") && !mails(), `a wrong key: ${await v.text(BAD)}`); await closed("a wrong key");
  await giveKey(v, ` ${KEY} `); await atCode("the right key"); check(mails() === 1 && !await v.there(BAD) && await v.page.inputValue("#key") === "", "no code, or the key stays in the field"); check(!/hello@/.test(await v.page.content()), "the address is shown in full");
  // the code: only digits, and only the right one
  same(await v.page.evaluate(() => { const c = document.querySelector("#code"); return [c.autocomplete, c.inputMode]; }), ["one-time-code", "numeric"], "the field"); await v.page.keyboard.type("1a2 b3"); check(await v.page.inputValue("#code") === "123", "letters in the code"); await v.press("#open"); check(/Type the 6 digits/.test(await v.text(BAD)) && v.asked.at(-1) === "POST /admin/start", "sends half a code");
  await giveCode(v, wrongCode()); check(/This code is wrong\. 4 tries are left/.test(await v.text(BAD)), `a wrong code: ${await v.text(BAD)}`); await atCode("a wrong code");
  await v.press("#resend"); check(/less than a minute ago/.test(await v.text(BAD)) && mails() === 1, `too early: ${await v.text(BAD)}`); await atCode("a new code too early"); for (const n of [2, 3]) await giveCode(v, wrongCode(n)); await giveCode(v, wrongCode(4)); check(/One try is left/.test(await v.text(BAD)), `the last try: ${await v.text(BAD)}`);
  await giveCode(v, wrongCode(5)); check(/Too many wrong codes/.test(await v.text(BAD)), `5 wrong ones: ${await v.text(BAD)}`); await giveCode(v); check(/Too many wrong codes/.test(await v.text(BAD)), "the right one after 5 wrong ones"); await atCode("too many tries");
  const old = lastCode(); minuteOver(); await v.press("#resend"); check(mails() === 2 && !await v.there(BAD) && /new code is on its way/.test(await v.page.textContent("#said")) && await v.page.inputValue("#code") === "", "no new code"); await atCode("a new code");
  if (old !== lastCode()) { await giveCode(v, old); check(/This code is wrong/.test(await v.text(BAD)), "the old code"); }
  service.env.DB.exec("UPDATE login_codes SET until = 1"); await giveCode(v); check(/older than 10 minutes/.test(await v.text(BAD)), `too old: ${await v.text(BAD)}`); await atCode("too old");
  // back: the key is forgotten. Then the right way, with a code as it is pasted; it goes on by itself
  await v.press("#back"); await atKey("back"); check(!await v.there(BAD), "back with a message"); minuteOver(); await giveKey(v); check(mails() === 3, "the third code"); const code = lastCode(); await giveCode(v, `Your code is ${code.slice(0, 3)} ${code.slice(3)}`);
  check(!await v.there("#signin") && !await v.there("#codein") && !await v.there(BAD) && await v.there("#board") && await v.there("#inbox") && await v.there("#leave"), `the right code opens nothing: ${await v.text(BAD)}`); check(await v.focus() === "#title", `the focus is ${await v.focus()}`);
  let now = await kept(v); check(isToken(now[0]) && !Object.keys(now[1]).length, `kept: ${JSON.stringify(now)}`); check(!(await everything(v)).includes("made"), "the key is kept or in an address"); check(await v.page.inputValue("#key") + await v.page.inputValue("#code") === "", "the key or the code stays in its field");
  check(v.asked.every((x) => /^((GET|POST) \/admin\/(summary|feedback)|POST \/admin\/(start|check))$/.test(x)), `asked: ${v.asked}`);
  // loading it again, signing out, a 4th code
  await v.go(); check(await v.there("#board") && !await v.there("#signin"), "signed out by loading the page again"); await v.press("#leave"); await atKey("signed out"); same(await kept(v), [{}, {}], "kept after signing out"); check(!service.env.DB.rows("login_sessions").length && v.asked.at(-1) === "POST /admin/out", "the login goes on on the server"); await v.go(); await atKey("still signed in");
  minuteOver(); await giveKey(v); check(/No more codes today/.test(await v.text(BAD)) && mails() === 3, `the 4th code: ${await v.text(BAD)}`); await closed("the 4th code");
  // with a tick; then the login ends in the Worker
  service.env.DB.exec("DELETE FROM login_codes"); await signIn(v, true); now = await kept(v); check(!Object.keys(now[0]).length && isToken(now[1]), `kept with a tick: ${JSON.stringify(now)}`); await v.go(); check(await v.there("#board"), "doesn't stay signed in");
  service.env.ADMIN_KEY = "another key made up for the tests"; await v.press("#again"); check(/Your login has ended/.test(await v.text(BAD)), `ended: ${await v.text(BAD)}`); await atKey("another key was set"); same(await kept(v), [{}, {}], "the old token is kept");
  // the key is changed between the two steps
  service.env.ADMIN_KEY = KEY; service.env.DB.exec("DELETE FROM login_codes"); await giveKey(v); service.env.ADMIN_KEY = "another key made up for the tests"; await giveCode(v); check(/key is wrong/.test(await v.text(BAD)), "the key was changed meanwhile"); await atKey("the key was changed");
  await v.ctx.close();
}

/* ---- A key from before there were codes is deleted, wherever it is ---- */
for (const address of [PAGE, `${PAGE}?demo=1`]) {
  test.where = `old key, ${address}`; await filled(); const v = await visitor({ published: true, width: 1440, height: 900, kept: { adminKey: KEY } }); await v.ctx.addInitScript((key) => { if (!sessionStorage.getItem("was")) { sessionStorage.setItem("adminKey", key); sessionStorage.setItem("was", "1"); } }, KEY);
  await v.page.goto(`${v.home}${address}`); await v.wait(500); same(await kept(v), [{}, {}], "still there"); check(!v.asked.length, `asked: ${v.asked}`); await v.ctx.close();
}

/* ---- Signed in, but the service can't be reached: no new code is needed. Signing out then says what is left ---- */
{
  test.where = "away while signed in"; await filled(); const v = await owner({ width: 390, height: 844 }); await signIn(v); v.service = (r) => r.abort(); await v.go(); check(/can’t be reached/.test(await v.text(BAD)) && !await v.there("#signin") && await v.there("#again"), `says ${await v.text(BAD)}`); check(isToken((await kept(v))[0]), "the token is gone"); same(await tooWide(v.page, ".db *:not(.vh, svg *)"), [], "too wide");
  v.service = answers({ why: "often" }, 429); await v.press("#again"); check(/Wait 10 minutes/.test(await v.text(BAD)) && isToken((await kept(v))[0]), "too many tries from here"); v.service = "real"; await v.press("#again"); check(await v.there("#board") && await v.there("#inbox [data-row]") && !await v.there(BAD), "Reload doesn't help");
  v.service = (r) => r.abort(); await v.press("#leave"); check(await v.there("#signin") && /couldn’t end the login/.test(await v.text(BAD)), `signing out without the service: ${await v.text(BAD)}`); same(await kept(v), [{}, {}], "kept after signing out"); await v.ctx.close();
}

/* ---- Possible spam: among the new messages, with a mark that stays when it is done ---- */
{
  test.where = "possible spam"; await filled(); await message("Something was in the hidden field", { trap: true }); const v = await owner({ width: 390, height: 844, theme: "light" }), marked = () => v.page.evaluate(() => [...document.querySelectorAll("#inbox [data-row]")].filter((r) => r.querySelector(".k-spam")).map((r) => r.dataset.row).join()); await signIn(v);
  check(await marked() === "4", `marked as possible spam: ${await marked()}`); check(/4 new/i.test(await v.text("#inboxnew")), `the count says ${await v.text("#inboxnew")}`); same(await tooWide(v.page, "#inbox :is(td, .k-spam, .dbhint)"), [], "too wide"); same(await lowContrast(v.page, "#inbox .k-spam"), [], "contrast"); await v.page.locator("[data-row='4']").scrollIntoViewIfNeeded(); await v.shot("spam");
  await v.press("[data-row='4'] [data-do=done]"); check(!await marked(), "it is still new"); await v.press("#inbox [data-state=done]"); check(await marked() === "4", "the mark is lost when it is done"); await v.ctx.close();
}

/* ---- What is wrong, in words ---- */
for (const [where, how, text, setUp] of [
  ["no secret", "real", /isn’t set up yet/, () => { delete service.env.ADMIN_KEY; }], ["secret too short", "real", /shorter than 20/, () => { service.env.ADMIN_KEY = "short"; }], ["no database", "real", /no database/, () => { delete service.env.DB; }],
  ["no LOGIN_SECRET", "real", /stays closed.*LOGIN_SECRET/, () => { delete service.env.LOGIN_SECRET; }], ["no mail service", "real", /stays closed.*LOGIN_SENDER/, () => { delete service.env.LOGIN_SENDER; }], ["the mail isn't sent", "real", /email couldn’t be sent/, () => { service.env.TEST_MAILS.push = () => { throw new Error("made to fail"); }; }],
  ["service without codes", (r) => { const old = r.request().url().endsWith("/admin/summary"); return answers(old ? { why: "key" } : { error: "unknown path or invalid code" }, old ? 401 : 404)(r); }, /Worker is too old/],
  ["older service", (r) => (/\/admin\//.test(r.request().url()) ? r.abort() : answers({ ratings: {} })(r)), /newest sync\/worker\.js/], ["not reachable", (r) => r.abort(), /can’t be reached/], ["nonsense", answers("<html>", 500), /couldn’t answer/], ["no JSON", (r) => r.fulfill({ status: 200, body: "<html>", headers: { "access-control-allow-origin": "*" } }), /couldn’t answer/],
  ["too many keys", answers({ why: "often" }, 429), /Wait 10 minutes/],
]) {
  test.where = where; await filled(); setUp?.(); const v = await owner({ service: how, width: 390, height: 844 }); await giveKey(v); const said = await v.text(BAD);
  check(text.test(said), `says ${said}`); same(await lowContrast(v.page, ".db *:not(svg)"), [], "contrast"); check(await v.there("#signin") && !await v.there("#codein") && !await v.there("#board") && !await v.page.isDisabled("#enter"), "no way to try again"); same(await tooWide(v.page, ".db *:not(.vh, svg *)"), [], "too wide"); await v.ctx.close();
}

/* ---- The numbers, and the messages as text ---- */
for (const [width, height, theme] of [[1440, 900, "dark"], [1440, 900, "light"], [390, 844, "dark"], [390, 844, "light"], [320, 640, "light"]]) {
  test.where = `page ${width} ${theme}`; await filled(); const v = await owner({ width, height, theme }); check(await v.page.evaluate(() => document.documentElement.dataset.mode) === theme, "the wrong mode");
  const looksRight = async (part) => { same(await lowContrast(v.page, ".db *:not(svg)"), [], `${part}: contrast`); same(await tooWide(v.page, ".db *:not(.vh, svg *, thead, thead *)"), [], `${part}: too wide`); same(await tooLow(v.page, ".db :is(button, a.btn, select, summary, .dbstay)"), [], `${part}: too low`); await v.shot(`${width}-${theme}-${part}`); };
  await looksRight("key"); await giveKey(v); await looksRight("code"); await giveCode(v, wrongCode()); await looksRight("wrong code"); await giveCode(v); await looksRight("board");
  const board = await v.text("#board"); for (const want of [/Visitors 1 /, /Page views 4 /, /Uptime 100% /, /Up, checked just now/, /Age of the data 8 min /, /Errors 1 /, /Failed requests 1 /, /Ratings 2 /, /3\.5 study places \(2\)/, /Reports 2 /, /No comparison yet/, /Study places 3/, /Phone 100%/, /100% used the app/, /HG E 30\.7/, /HG E 5 Room was locked 2 people/, /app\.js:7 TypeError: x is <not> a function/, /menus\.json 1/]) check(want.test(board), `${want} isn't in: ${board}`);
  check(await v.page.evaluate(() => [...document.querySelectorAll("#board svg[role=img]")].every((s) => s.getAttribute("aria-label").length > 15)), "a chart without words"); check((await v.page.evaluate(() => getComputedStyle(document.querySelector(".bars i")).width)) !== "2px", "the bars have no width");
  check(await v.text("#inboxnew") === "3 NEW" || await v.text("#inboxnew") === "3 new", `new: ${await v.text("#inboxnew")}`);
  // hostile text is only text: letter for letter, no element of it, and nothing ran
  same(await v.page.evaluate(() => [window.hacked ?? null, document.querySelectorAll("#inbox .text :is(img, b, script)").length, [...document.querySelectorAll("#inbox .text p")].at(-1).textContent]), [null, 0, HOSTILE], "hostile text");
  // the arrow keys on the chart, and its table
  await v.page.focus("#lines"); await v.page.keyboard.press("ArrowLeft"); check(/: Visitors 1, Views 4$/.test(await v.page.textContent("#said")) && await v.there(".tip"), `the arrow keys say ${await v.page.textContent("#said")}`); await v.page.keyboard.press("ArrowLeft"); check(/: Visitors 0, Views 0$/.test(await v.page.textContent("#said")), "the day before"); await looksRight("chart"); await v.page.keyboard.press("Escape"); check(!await v.there(".tip"), "Escape doesn't close the tooltip");
  await v.press("#lines ~ details summary"); check(/1 4/.test(await v.text(".scroll tbody tr:first-child")), "the table"); await looksRight("table");
  // other days
  await v.press("[data-days='7']"); check(await v.page.getAttribute("[data-days='7']", "aria-pressed") === "true" && v.asked.at(-1) === "GET /admin/summary" && (await v.page.evaluate(() => document.querySelectorAll(".scroll tbody tr").length)) === 7, "7 days"); await v.press("[data-days='90']"); await looksRight("90 days");
  await v.ctx.close();
}

/* ---- What can be done with a message ---- */
for (const width of [1440, 390]) {
  test.where = `messages ${width}`; await filled(); const v = await owner({ width, height: 844 }); await signIn(v); const texts = () => v.page.evaluate(() => [...document.querySelectorAll("#inbox .text p")].map((p) => p.textContent.slice(0, 10)).join("|")), act = (id, what) => `[data-row="${id}"] [data-do=${what}]`;
  check(await texts() === "The third |The second|<img src=x", await texts());
  const link = await v.page.getAttribute('[data-row="1"] a', "href"); check(link.startsWith("mailto:kim%2Ba%26b%3Dc%3Fd%25e@example.ch?subject=") && !/[<>" ]/.test(link) && new URL(link).searchParams.get("body").includes(`> ${HOSTILE}`) && [...new URL(link).searchParams.keys()].join() === "subject,body", `the link: ${link}`); check(!await v.page.$('[data-row="2"] a'), "an answer without an address");
  // done, and back
  await v.press(act(2, "done")); check(messages() === "1 new,2 done,3 new" && await texts() === "The third |<img src=x", `done: ${messages()}`); await v.wait(200); check(/^2 new$/i.test(await v.text("#inboxnew")), "the number of new ones"); check(await v.page.evaluate(() => !!document.activeElement.closest("[data-row='1']")), `the focus is ${await v.focus()}`);
  await v.press("[data-state=done]"); check(await texts() === "The second", "the filter Done"); await v.press(act(2, "new")); check(messages() === "1 new,2 new,3 new" && /No messages are marked/.test(await v.text(".msgs")), "not done"); await v.press("[data-state='']"); check((await texts()).split("|").length === 3, "the filter All");
  await v.page.selectOption("#inboxkind", "problem"); await v.wait(250); check(await texts() === "<img src=x", "the filter by kind"); await v.page.selectOption("#inboxkind", ""); await v.wait(250);
  // deleting asks first; with the keyboard alone
  await v.page.focus(act(2, "ask")); await v.page.keyboard.press("Enter"); await v.wait(100); check(/Delete for good/.test(await v.text('[data-row="2"]')) && await v.page.evaluate(() => document.activeElement.dataset.do) === "keep", "doesn't ask, or the focus isn't on Keep"); same(await lowContrast(v.page, ".db *:not(svg)"), [], "contrast of the question"); same(await tooWide(v.page, ".db *:not(.vh, svg *, thead, thead *)"), [], "too wide"); await v.shot(`${width}-delete`);
  await v.page.keyboard.press("Escape"); check(!/Delete for good/.test(await v.text(".msgs")) && messages() === "1 new,2 new,3 new" && await v.page.evaluate(() => document.activeElement.dataset.do) === "ask", "Escape doesn't keep it");
  await v.press(act(2, "ask")); check(!await v.there(act(2, "deleteFrom")), "all from no address"); await v.press(act(2, "delete")); check(messages() === "1 new,3 new" && !(await texts()).includes("The second"), `deleted: ${messages()}`);
  await v.press(act(3, "ask")); await v.press(act(3, "deleteFrom")); check(messages() === "" && /No messages yet/.test(await v.text(".msgs")), `all from one address: ${messages()}`); check(/this address: 2/.test(await v.page.textContent("#said")), "doesn't say how many");
  // it can't be reached: nothing is lost on the page
  await message("One more message"); await v.press("#again"); v.service = (r) => r.abort(); await v.press(act(4, "done")); check(/didn’t work/.test(await v.text(BAD)) && await texts() === "One more m" && messages() === "4 new", "a change that didn't work"); check(!await v.page.isDisabled(act(4, "done")), "it can't be tried again");
  v.service = "real"; await v.press(act(4, "done")); check(messages() === "4 done" && !await v.there(BAD), "trying again"); await v.ctx.close();
}
{
  test.where = "many messages"; await filled(); for (let i = 0; i < 60; i++) service.env.DB.exec(`INSERT INTO feedback (day, kind, text, state) VALUES ('2026-12-24', 'request', 'Number ${i}', 'new')`);
  const v = await owner(); await signIn(v); const n = () => v.page.evaluate(() => document.querySelectorAll("#inbox [data-row]").length); check(await n() === 50, `${await n()} at first`); await v.press("[data-do=older]"); check(await n() === 63 && !await v.there("[data-do=older]"), `${await n()} with the older ones`); await v.ctx.close();
}

/* ---- Nothing counted yet, or an older database ---- */
{
  test.where = "empty"; await service.fresh(); forOwner(); let v = await owner({ width: 390, height: 844 }); await signIn(v); let text = await v.text(".db"); check(/No numbers yet/.test(text) && /Uptime – Not set up: the Worker needs the cron trigger/.test(text) && /No new messages/.test(text) && /Nobody has reported/.test(text) && !/NaN|undefined|null|Infinity/.test(text), text); same(await lowContrast(v.page, ".db *:not(svg)"), [], "contrast"); await v.shot("empty"); await v.ctx.close();
  test.where = "older database"; service.env.DB.exec("DROP TABLE hits; DROP TABLE checks;"); v = await owner(); await signIn(v); text = await v.text(".db"); check(/run sync\/schema\.sql again/.test(text) && /No new messages/.test(text) && !/NaN|undefined|null|Infinity/.test(text), text); await v.ctx.close();
}

/* ---- The demo: invented numbers, and nobody is asked ---- */
for (const [width, theme] of [[1440, "dark"], [1440, "light"], [390, "dark"], [320, "light"]]) {
  test.where = `demo ${width} ${theme}`; await service.fresh(); const v = await owner({ width, height: 844, theme }, `${PAGE}?demo=1`);
  check(/is invented/.test(await v.text("#demo")) && /Invented numbers/.test(await v.text("#when")), "doesn't say that it is invented"); check(await v.there("#board") && !await v.there("#leave") && !await v.there("#signin"), "no board"); check(!v.asked.length, `asked: ${v.asked}`); same(await kept(v), [{}, {}], "kept");
  for (const days of [7, 90]) { await v.press(`[data-days="${days}"]`); const text = (await v.text("#board")).replace(/properties of null|undefined is not/g, ""); check(!/NaN|undefined|null|Infinity|No comparison/.test(text), text.match(/.{0,40}(NaN|undefined|null|Infinity|No comparison).{0,40}/)?.[0]); same(await lowContrast(v.page, ".db *:not(svg)"), [], `contrast, ${days} days`); same(await tooWide(v.page, ".db *:not(.vh, svg *, thead, thead *)"), [], `too wide, ${days} days`); }
  await v.press("[data-do=ask]"); await v.press("[data-do=delete]"); check(await v.page.evaluate(() => document.querySelectorAll("[data-row]").length) === 4 && !v.asked.length, "deleting in the demo"); await v.ctx.close();
}

/* ---- The page itself: not for search engines, no link to it, and its security policy holds ---- */
{
  test.where = "page"; await service.fresh(); const v = await owner(); check(/noindex/.test(await v.page.getAttribute("meta[name=robots]", "content")), "no noindex"); const was = test.problems.length;
  same(await v.page.evaluate(async () => { document.body.insertAdjacentHTML("beforeend", '<img src=x onerror="window.ran = 1"><p id="styled" style="color:red">x</p>'); const s = document.createElement("script"); s.textContent = "window.ran = 2"; document.body.append(s); const other = await fetch("https://ethz.ch/").then(() => "answered", () => "refused"); await new Promise((ok) => setTimeout(ok, 200)); return [window.ran ?? null, other, document.querySelector("#styled").style.color]; }), [null, "refused", ""], "what the policy lets through");
  check(test.problems.slice(was).some((x) => /Content Security Policy/.test(x)), "no policy at work"); test.problems.splice(was); await v.ctx.close();
}
await finish("dashboard in the browser");
