// The login by email in the browser: the real site and the real Worker (sync/worker.js) behind it, with a pretend sending service, KV and D1.
// First with LOGIN off, or a service that isn't ready: nothing of it is loaded, shown or asked. Then with both on: the whole way.
// Needs Playwright, data in site/data and the SQLite of Node (22.5 or newer):  node scripts/test_login_browser.mjs [folder for screenshots]
import { readFile } from "node:fs/promises";
import { answers, check, finish, lowContrast, service, test, tooLow, tooWide, URL0, visitor } from "./browser_help.mjs";

const KIM = "kim@example.ch", BOX = "#prefs, .pbody, #login, #login *", HG = "space:HG E 30.7", ZB = "space:Zentralbibliothek";
const real = Date.now, wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); let ahead = 0; // the clock of the Worker
Date.now = () => real() + ahead;

/* ---- What the parts below use ---- */
const freshService = async (more = {}) => {
  ahead = 0; await service.fresh();
  Object.assign(service.env, { LOGIN_SECRET: "x".repeat(40), LOGIN_SENDER: "test", TEST_MAILS: [], ...more });
};
const mails = () => service.env.TEST_MAILS, code = () => mails().at(-1).text.match(/\b\d{6}\b/)[0];
const other = (n = 1) => String((Number(code()) + n) % 1e6).padStart(6, "0"); // a wrong one
const rows = (table) => service.env.DB.rows(table).length;
const put = (sync, favs, updated) => service.worker.fetch(new Request(`https://x.example/favs/${sync}`, { method: "PUT", headers: { Origin: "http://localhost:1" }, body: JSON.stringify({ favs, updated }) }), service.env);
// on: what LOGIN in js/service.js says
async function device(on, options) {
  const v = await visitor(options), source = await readFile(new URL("../site/js/service.js", import.meta.url), "utf8");
  await v.ctx.route("**/js/service.js*", (r) => r.fulfill({ contentType: "text/javascript", body: source.replace(/const LOGIN = \w+/, `const LOGIN = ${on}`) }));
  v.settings = async () => {
    await v.page.evaluate(() => { document.querySelector("#menuBtn").click(); document.querySelector("#dmenu [data-act=prefs]").click(); });
    await v.wait(400);
  };
  v.close = () => v.page.evaluate(() => document.querySelector("#prefs").close());
  v.says = async (like, where = "#login") => { // waits until it does
    const ok = await v.page.waitForFunction(([q, x]) => new RegExp(x).test(document.querySelector(q)?.innerText.replace(/\s+/g, " ")), [where, like.source], { timeout: 8000 }).then(() => true, () => false);
    check(ok, `${like} isn't there: "${await v.text(where)}"`);
  };
  v.type = async (text) => { await v.page.locator("#lgCode").click(); await v.page.keyboard.type(text); }; // key by key, as a person
  v.favs = async () => JSON.parse(await v.stored("favs") || "[]").sort().join();
  v.code = () => v.text("#syncsec .codebox code");
  v.looks = async (what) => {
    await v.page.evaluate(() => document.querySelector("#login").scrollIntoView({ block: "center", behavior: "instant" }));
    const thin = await lowContrast(v.page, "#syncsec *"), wide = await tooWide(v.page, BOX), low = await tooLow(v.page, "#login :is(button, .pks)");
    check(!thin.length, `${what}: contrast ${JSON.stringify(thin)}`); check(!wide.length, `${what}: too wide ${wide}`); check(!low.length, `${what}: too low to tap ${low}`);
    await v.shot(`${test.where.replaceAll(" ", "-")}-${what}`);
  };
  return v;
}
// From the address to "Logged in", or to the question when the device has another sync code
async function logIn(v, until = /Logged in with your email/) {
  ahead += 61e3; await v.page.fill("#lgEmail", KIM); await v.press("#lgSend"); await v.says(/We sent a code/);
  await v.type(code()); await v.says(until);
}

/* ---- Off: the site as it is, although the service could do it; and the other way round ---- */
async function off() {
  const old = answers({ ratings: {} }), away = (r) => r.abort();
  const ways = [["LOGIN off", false, "real", {}], ["no secret", true, "real", { LOGIN_SECRET: undefined }], ["no sender", true, "real", { LOGIN_SENDER: "none" }], ["old service", true, old, {}], ["not reachable", true, away, {}]];
  for (const [name, on, how, env] of ways) for (const width of [390, 1440]) {
    test.where = `${name}, ${width}`; await freshService(env);
    const v = await device(on, { width, service: how, kept: { login: `{"token":"${"a".repeat(64)}","sync":"blue-tiger-4821","day":""}` } }); // a login from before doesn't matter either
    await v.open("#study"); await v.settings();
    const said = await v.page.textContent("#prefs"); check(/sync code/.test(said) && !/email login|log in with your email|log out/i.test(said), "Settings speak of it");
    check(!await v.page.locator("#login").count(), "there is a place for it");
    await v.page.goto(`${URL0}privacy.html`); await v.wait(500);
    check(!await v.there("[data-login]") && await v.there("[data-nologin]"), "the privacy page speaks of it");
    check(!v.loaded.some((x) => /js\/login\/|login\.css/.test(x)), `loaded: ${v.loaded.filter((x) => /login/.test(x))}`);
    check(!v.asked.some((x) => /\/login/.test(x)), `asked: ${v.asked}`); await v.ctx.close();
  }
}

/* ---- The whole way, on each screen and in both looks ---- */
async function wholeWay(width, height, theme) {
  test.where = `${width} ${theme}`; await freshService(); const v = await device(true, { width, height, theme, kept: { favs: JSON.stringify([HG]) } }), { page } = v;
  await v.open("#study"); check(!v.asked.some((x) => /\/login/.test(x)), "asked before anybody logs in"); await v.settings();
  await v.says(/^The same without remembering a code: .*Your email Send me a code Your address is only used to send the code\. It isn’t kept\. Privacy$/); await v.looks("email");
  const box = (id) => page.$eval(id, (e) => [e.type, e.inputMode, e.autocomplete, e.labels[0]?.textContent, e.getAttribute("aria-describedby")].join());
  check(await box("#lgEmail") === "email,email,email,Your email,lgBad", `the field: ${await box("#lgEmail")}`);
  // not an address: said at once, nothing is asked, and it goes as soon as it is mended
  await page.fill("#lgEmail", "kim@"); await v.press("#lgSend"); await v.says(/doesn’t look like an email address/); check(await v.focus() === "#lgEmail" && await page.getAttribute("#lgEmail", "aria-invalid") === "true", "the keyboard isn't at the mistake"); await v.looks("mistake");
  await page.keyboard.type("example.ch"); check(!await v.text("#lgBad") && await page.getAttribute("#lgEmail", "aria-invalid") === null, "a mended mistake is still said"); check(!v.asked.includes("POST /login/start"), "asked with a mistake");
  // the code, with the keyboard alone
  await page.keyboard.press("Enter"); await v.says(/^We sent a code to kim@example\.ch\. .* New code in (1:00|0:5\d) Use another email$/); check(mails().length === 1 && mails()[0].to === KIM, `sent: ${JSON.stringify(mails())}`);
  check(await v.focus() === "#lgCode", `the keyboard is at ${await v.focus()}`); check(await box("#lgCode") === "text,numeric,one-time-code,Code from the email, 6 digits,lgBad", `the field: ${await box("#lgCode")}`); await v.looks("code");
  await page.keyboard.press("Enter"); await v.says(/The code has 6 digits/); await v.type("12a3"); check(await page.inputValue("#lgCode") === "123", "something else than digits stays"); await page.fill("#lgCode", "");
  await page.evaluate(() => document.querySelector("[data-act=lgagain]").click()); await v.wait(200); check(mails().length === 1, "a second code within a minute");
  await v.type(other()); await v.says(/This code is wrong\. You can try 4 more times\./); check(await v.focus() === "#lgCode" && await page.evaluate(() => getSelection().toString().length === 6 || document.querySelector("#lgCode").selectionEnd - document.querySelector("#lgCode").selectionStart === 6), "the wrong code isn't marked"); await v.looks("wrong");
  // a phone may throw the page away while somebody looks into the mail app: the field for the code is still there
  await v.open("#study"); await v.settings(); await v.says(/We sent a code to kim@example\.ch/); await page.fill("#lgCode", `Your code is ${code().slice(0, 3)} ${code().slice(3)}.`); // pasted, it goes on by itself
  await v.says(/^Logged in with your email On another device, log in with the same email Log out Log out everywhere Delete my account$/); check(await v.focus() === "#lgIn", `it isn't read out, the keyboard is at ${await v.focus()}`); check(await v.text("#toast") === "Logged in", `the message: ${await v.text("#toast")}`); await v.looks("in");
  const first = await v.code(); check(/^[a-z]+-[a-z]+-\d{4}$/.test(first), `the sync code: ${first}`); check(!/Stop syncing/.test(await v.text("#syncsec")), "two ways to stop"); check(!(await page.evaluate(() => JSON.stringify(localStorage))).includes("kim"), "the address is still on the device");
  check(service.env.FAVS.all.has(`favs:${first}`), "the favorites aren't online");
  // questions: what they say, and that Cancel changes nothing
  for (const [act, like] of [["lgall", /^Log out everywhere\? .* your sync code changes/], ["lgremove", /^Delete your account\? .* Delete the account, keep syncing Delete the account and the online copy Cancel$/]]) {
    await v.press(`#login [data-act=${act}]`); await v.says(like); check(await v.focus() === "#lgAsk", `${act}: the question isn't read out`); await v.looks(act); await v.press("[data-act=lgcancel]"); await v.says(/^Logged in/); check(await v.focus() === act, `${act}: after Cancel the keyboard is at ${await v.focus()}`);
  }
  await page.goto(`${URL0}privacy.html`); await page.waitForSelector("[data-login]", { state: "visible" }); check(await page.evaluate(() => [...document.querySelectorAll("[data-login]")].every((e) => e.checkVisibility() || e.closest("details"))) && !await v.there("[data-nologin]"), "the privacy page doesn't have all of it");
  const thin = await lowContrast(page, ".prv *"), wide = await tooWide(page, ".prv, .panel"); check(!thin.length && !wide.length, `privacy page: ${JSON.stringify(thin)} ${wide}`);
  await secondDevice(v, first, { width, height, theme }); await v.ctx.close();
}
// Another device with favorites and a sync code of its own; then a device is lost, and at the end the account goes
async function secondDevice(v, account, options) {
  await put("red-fox-1111", [ZB], 5);
  const w = await device(true, { ...options, kept: { favs: JSON.stringify([ZB]), syncCode: '"red-fox-1111"', favsRev: "5", likesSeeded: "true" } }), both = [HG, ZB].sort().join();
  await w.open("#study"); await w.settings(); await logIn(w, /^Switch to your account’s sync code\? Your account uses the code .* this device uses red-fox-1111\./); check(await w.focus() === "#lgAsk", "the question isn't read out"); check(await w.code() === "red-fox-1111" && await w.favs() === ZB, "it was switched without asking"); await w.looks("question");
  await w.press("[data-act=lgout]"); await w.says(/Send me a code/); check(await w.code() === "red-fox-1111", "Not now: its own sync code is gone"); await logIn(w, /^Switch to/);
  await w.open("#study"); await w.settings(); await w.says(/^Switch to/); await w.press("[data-act=lgjoin]"); await w.says(/^Logged in/); check(await w.code() === account && await w.favs() === both, `after switching: ${await w.code()} ${await w.favs()}`);
  // the first one is "lost": logged out everywhere with the second one
  await w.press("[data-act=lgall]"); await w.press("[data-act=lgalldo]"); await w.says(/^The same without/); check(await w.favs() === both && !await w.stored("syncCode") && rows("login_sessions") === 0, "not logged out everywhere"); check(/Logged out/.test(await w.text("#toast")), "nothing is said");
  await v.open("#study"); await v.settings(); await v.says(/^The same without .*You were logged out/); check(!await v.stored("syncCode") && await v.stored("login") === null, "the lost device goes on"); check(/This sync code was changed or deleted on another device/.test(await v.text("#syncsec > .err")), `the lost device says "${await v.text("#syncsec > .err")}"`); check(await v.favs() === HG, "its favorites are gone");
  // in again, and the account is deleted, once with and once without what is online
  await logIn(w); const next = await w.code(); check(next !== account && await w.favs() === both, `the new sync code: ${next}`);
  await w.press("[data-act=lgremove]"); await w.press("[data-act=lgremovekeep]"); await w.says(/^The same without/); check(await w.code() === next && rows("login_accounts") === 0, "without the account the sync code should go on"); check(/Stop syncing/.test(await w.text("#syncsec")), "no way to stop syncing");
  await logIn(w); check(await w.code() === next, "its sync code isn't the new account's"); await w.press("[data-act=lgremove]"); await w.press("[data-act=lgremoveall]"); await w.says(/^The same without/); check(/Your account is deleted/.test(await w.text("#toast")), "nothing is said");
  check(!await w.stored("syncCode") && await w.favs() === both && !JSON.stringify([...service.env.FAVS.all]).includes("HG E 30.7"), "something is still online, or gone from the device"); await w.wait(300); check(!v.asked.concat(w.asked).some((x) => /kim|%40/.test(x)), "the address is in a request's address"); await w.ctx.close();
}

/* ---- What can go wrong ---- */
async function failures(width) {
  test.where = `failures, ${width}`; await freshService(); const v = await device(true, { width }), { page } = v; await v.open("#study"); await v.settings();
  // no connection: when asking for the code, when typing it, and when logging out everywhere
  const away = async (job) => { v.service = (r) => r.abort(); await job(); await v.says(/The service doesn’t answer\. Check your connection/); v.service = "real"; };
  await page.fill("#lgEmail", KIM); await away(() => v.press("#lgSend")); check(await page.inputValue("#lgEmail") === KIM && await v.focus() === "#lgEmail", "the address is gone"); await v.press("#lgSend"); await v.says(/We sent a code/);
  await away(() => v.type(code())); await v.press("#lgSend"); await v.says(/^Logged in/);
  await v.press("[data-act=lgall]"); await away(() => v.press("[data-act=lgalldo]")); await v.press("[data-act=lgcancel]"); check(await v.stored("login") !== null, "logged out without the service"); await v.press("[data-act=lgout]"); await v.says(/^The same/); check(rows("login_sessions") === 0, "the session is still there");
  // too old, too many, a new code makes the old one void. The service says that the next one can be sent after 2 seconds, so that nobody has to wait here
  const { worker } = service; service.worker = { fetch: async (q, env) => { const r = await worker.fetch(q, env); return new URL(q.url).pathname === "/login/start" && r.status === 200 ? new Response(JSON.stringify({ ...await r.json(), again: 2 }), r) : r; } };
  const again = async () => { await page.waitForFunction(() => document.querySelector("[data-act=lgagain]")?.textContent === "Send a new code", null, { timeout: 5000 }); await v.press("[data-act=lgagain]"); };
  ahead += 61e3; await page.fill("#lgEmail", KIM); await v.press("#lgSend"); await v.says(/New code in 0:0\d/); ahead += 10 * 60e3; await v.type(code()); await v.says(/This code doesn’t work any more\. Send a new one\./); await v.looks("expired");
  await again(); await v.says(/We sent a code/); await wait(200); check(await v.text("#toast") === "A new code is on its way" && !await v.text("#lgBad"), `after a new code: "${await v.text("#lgBad")}"`); check(await page.inputValue("#lgCode") === "", "the old digits are still there");
  for (let i = 1; i <= 5; i++) { await page.fill("#lgCode", other(i)); await v.says(i === 4 ? /You can try once more/ : i < 5 ? new RegExp(`You can try ${5 - i} more times`) : /Too many wrong codes\. Send a new one\./); } await v.looks("tries");
  await again(); await v.says(/A code was sent less than a minute ago/); ahead += 61e3; const old = code(); await v.press("[data-act=lgagain]"); await wait(300); if (old !== code()) { await page.fill("#lgCode", old); await v.says(/This code is wrong/); }
  // another address: back to the first field, with the old one in it
  await v.press("[data-act=lgchange]"); await v.says(/^The same/); check(await page.inputValue("#lgEmail") === KIM && await v.focus() === "#lgEmail" && await v.stored("loginAsk") === null, "the address can't be changed");
  await v.wait(300); service.env.DB.exec("UPDATE day_counts SET n = 97 WHERE what = 'login-code'"); await page.fill("#lgEmail", "lea@example.ch"); await v.press("#lgSend"); await v.says(/No more codes can be sent today/); await v.looks("today");
  // what is typed survives when Settings are drawn again (they are once the earlier lists have come), and goes on where it was
  await put("red-fox-1111", [HG], 5); await put("red-fox-1111", [ZB], 6); let late = null;
  const inner = service.worker; service.worker = { fetch: async (q, env) => { const r = await inner.fetch(q, env); if (/history/.test(q.url)) await late; return r; } };
  const slowly = async (job) => { let go; late = new Promise((ok) => { go = ok; }); await v.open("#study"); await v.settings(); await job(); check(!await v.there("[data-act=undo]"), "Settings were drawn too early for this test"); go(); await page.waitForSelector("[data-act=undo]", { timeout: 8000 }); };
  await page.evaluate(() => { localStorage.setItem("syncCode", '"red-fox-1111"'); localStorage.setItem("favsRev", "6"); localStorage.setItem("likesSeeded", "true"); });
  await slowly(async () => { await v.says(/Your email/); await page.locator("#lgEmail").click(); await page.keyboard.type("lea@exam"); }); await page.keyboard.type("ple.ch"); check(await page.inputValue("#lgEmail") === "lea@example.ch", `the address became ${await page.inputValue("#lgEmail")}`);
  service.env.DB.exec("UPDATE day_counts SET n = 5 WHERE what = 'login-code'"); await v.press("#lgSend"); await v.says(/We sent a code/);
  await slowly(async () => { await v.says(/We sent a code/); await v.type(code().slice(0, 3)); }); await page.keyboard.type(code().slice(3)); await v.says(/^Logged in with your email/); await v.press("[data-act=lgout]"); await v.says(/^The same/);
  await v.press("[data-act=syncnew]"); await page.waitForSelector("#syncsec .codebox"); check(!await v.there("[data-act=undo]"), "Undo would bring back the list of another sync code"); await v.press("[data-act=syncoff]");
  // and when the site brings itself up to date
  await page.fill("#lgEmail", "half@exam"); await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await v.wait(600); check(await page.inputValue("#lgEmail") === "half@exam" && await v.focus() === "#lgEmail", "what was typed is gone"); await v.ctx.close();
}

await off();
for (const size of [[390, 844, "dark"], [320, 640, "light"], [1440, 900, "light"], [1440, 900, "dark"]]) await wholeWay(...size);
for (const width of [390, 1440]) await failures(width);
await finish("login in the browser");
