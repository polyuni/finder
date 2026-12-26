// The login by email in the browser: the real site and the real Worker (sync/worker.js) behind it, with a pretend sending service, KV and D1.
// First with LOGIN off, or a service that isn't ready: nothing of it is loaded, shown or asked. Then with both on: the whole way in Settings,
// and the account button in the top bar with its panel.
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
  v.look = () => v.page.evaluate(() => { const b = document.querySelector("#accountBtn"); return b?.checkVisibility() ? b.dataset.look : ""; }); // "word", "person", "in", "": not there
  v.panel = async () => { await v.page.waitForSelector("#accountBtn:not([hidden])"); await v.press("#accountBtn"); };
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
    if (how === away) { // who is logged in keeps the account button, and only that
      await v.open("#study"); check(await v.look() === "in", "not reachable: the logged-in button is gone"); await v.ctx.close(); continue;
    }
    check(!v.loaded.some((x) => /js\/login\/|login\.css/.test(x)), `loaded: ${v.loaded.filter((x) => /login/.test(x))}`); check(await v.look() === "", "there is an account button");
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

/* ---- The account button and its panel ---- */
const PANEL = "#account", WORDS = { en: "Log in", de: "Anmelden", fr: "Connexion", it: "Accedi", zh: "登录" };
async function panelLooks(v, what) {
  const thin = await lowContrast(v.page, "#account *, #accountBtn"), wide = await tooWide(v.page, "#account, #account *"), low = await tooLow(v.page, "#account :is(button, input)");
  check(!thin.length && !wide.length && !low.length, `panel, ${what}: ${JSON.stringify([thin, wide, low])}`);
  check(await v.page.evaluate(() => [...document.querySelectorAll("[id^=lg]")].every((e, _, all) => all.filter((x) => x.id === e.id).length === 1)), `panel, ${what}: an id is there twice`);
  await v.shot(`${test.where.replaceAll(" ", "-")}-${what}`);
}
const isShut = async (v) => !await v.there(PANEL) && await v.page.getAttribute("#accountBtn", "aria-expanded") === "false" && !await v.page.locator("#account *").count();
async function panelWay(width, height, theme) {
  test.where = `panel ${width} ${theme}`; await freshService(); const v = await device(true, { width, height, theme, kept: { favs: JSON.stringify([HG]) } }), { page } = v, field = (id) => (v.phone ? PANEL : id);
  await v.open("#study"); await page.waitForSelector("#accountBtn:not([hidden])"); check(await v.look() === "word" && await v.text("#accountBtn") === "Log in", `the button: ${await v.look()}`);
  check(await page.evaluate(() => { const b = document.querySelector("#accountBtn"); return b.previousElementSibling.id === "savedBtn" && b.nextElementSibling.className === "tdiv" && b.getBoundingClientRect().height === 38; }), "the button isn't at its place");
  // open, closed in every way, and the keyboard is back at the button
  await v.panel(); await v.says(/^Log in with your email The same saved places, .* Your email Send me a code Your address is only used to send the code\. It isn’t kept\.$/, PANEL); check(await v.focus() === field("#lgEmail"), `the keyboard is at ${await v.focus()}`); await panelLooks(v, "email");
  const at = await page.evaluate(() => { const p = document.querySelector("#account").getBoundingClientRect(), bar = document.querySelector(".nav .tools").getBoundingClientRect(); return [p.left, p.width, Math.abs(p.right - bar.right) < 1, p.top > bar.bottom]; });
  check(v.phone ? at[0] === 16 && at[1] === width - 32 && at[3] : at[1] === 360 && at[2] && at[3], `the panel is at ${at}`);
  for (const [how, shut] of [["X", () => v.press("[data-act=lgclose]")], ["Escape", () => page.keyboard.press("Escape")], ["outside", () => page.mouse.click(width / 2, height - 90)], ["button", () => v.press("#accountBtn")]]) {
    if (!await v.there(PANEL)) await v.panel(); await shut(); await v.wait(100); check(await isShut(v), `${how} doesn't close it`); if (how !== "outside") check(await v.focus() === "#accountBtn", `${how}: the keyboard is at ${await v.focus()}`);
    if (how === "outside") await v.open("#study");
  }
  await v.panel(); for (let i = 0; i < 6; i++) { await page.keyboard.press("Tab"); check(await page.evaluate(() => document.querySelector("#account").contains(document.activeElement)), "Tab leaves the panel"); }
  // a wrong address, then the code. What is typed and sent is the same in Settings
  await page.fill("#lgEmail", "kim@"); await v.press("#lgSend"); await v.says(/doesn’t look like an email address/, PANEL); check(await page.getAttribute("#lgEmail", "aria-invalid") === "true" && await v.focus() === "#lgEmail", "the mistake isn't marked"); await panelLooks(v, "mistake");
  await v.settings(); check(await isShut(v) && await page.inputValue("#lgEmail") === "kim@" && /doesn’t look like/.test(await v.text("#lgBad")), "Settings don't go on where the panel was"); await v.close();
  await v.panel(); check(await page.inputValue("#lgEmail") === "kim@" && !await v.text("#lgBad"), "the panel doesn't go on where Settings were"); await panelLooks(v, "after-settings");
  let go; const { worker } = service, slow = new Promise((ok) => { go = ok; }); service.worker = { fetch: async (q, env) => { if (/start/.test(q.url)) await slow; return worker.fetch(q, env); } };
  await page.fill("#lgEmail", KIM); await v.press("#lgSend"); await v.says(/Sending…/, PANEL); await panelLooks(v, "sending");
  await page.keyboard.press("Escape"); await v.panel(); await v.says(/Sending…/, PANEL); check(await page.evaluate(() => document.querySelector("#lgEmail").readOnly), "closed and opened: it forgot that it is sending"); go(); service.worker = worker;
  await v.says(/^Log in with your email We sent you a code\. It works for 10 minutes\. .* Code from the email, 6 digits Log in New code in (1:00|0:5\d) Use another email$/, PANEL); check(!(await v.text(PANEL)).includes("kim"), "the address is shown"); check(await v.focus() === "#lgCode", `the keyboard is at ${await v.focus()}`); await panelLooks(v, "code");
  check(await page.$eval("#lgCode", (e) => [e.inputMode, e.autocomplete].join()) === "numeric,one-time-code", "the field for the code");
  await v.type(other()); await v.says(/This code is wrong\. You can try 4 more times\./, PANEL); await panelLooks(v, "wrong");
  if (v.phone) { // its keyboard leaves less than half of the screen
    await page.setViewportSize({ width, height: 270 }); await v.wait(300); await v.shot(`${test.where.replaceAll(" ", "-")}-keyboard`);
    check(await page.evaluate(() => ["#lgCode", "#lgSend"].every((q) => { const r = document.querySelector(q).getBoundingClientRect(), p = document.querySelector("#account").getBoundingClientRect(); return r.top >= Math.max(0, p.top) && r.bottom <= Math.min(innerHeight, p.bottom); })), "over the keyboard the field or its button can't be seen"); await page.setViewportSize({ width, height });
  }
  await page.fill("#lgCode", code()); await v.says(/^Logged in Synced just now Account settings Log out$/, PANEL); check(await v.look() === "in" && await page.getAttribute("#accountBtn", "aria-label") === "Logged in", "the button doesn't change after the login"); check(await v.focus() === PANEL, `logged in: the keyboard is at ${await v.focus()}`); await panelLooks(v, "in");
  // when the last sync was, and that it didn't work
  await page.evaluate(() => localStorage.setItem("syncedAt", Date.now() - 61e3)); await page.keyboard.press("Escape"); await v.panel(); await v.says(/^Logged in Last synced · today \d\d:\d\d/, PANEL);
  v.service = (r) => r.abort(); await v.open("#study"); check(await v.look() === "in", "not reachable: the button is gone"); await v.panel(); await v.says(/^Logged in Couldn’t reach the sync service\. Account settings/, PANEL); await panelLooks(v, "unreachable"); v.service = "real";
  await v.open("#study"); await v.panel(); await v.press("[data-act=lgsettings]"); check(await isShut(v) && await v.there("#prefs #syncsec #lgIn"), "Account settings don't open Settings, Sync"); await v.close(); check(await v.focus() === "#accountBtn", `after Settings the keyboard is at ${await v.focus()}`);
  await v.panel(); await v.press("[data-act=lgout]"); await v.says(/^Log in with your email .*Send me a code/, PANEL); check(await v.look() === "word" && rows("login_sessions") === 0 && /Logged out/.test(await v.text("#toast")), "not logged out"); await v.ctx.close();
}
// Logged out elsewhere, another sync code on this device, and an account that this device couldn't be connected to
async function panelStates(width) {
  test.where = `panel states, ${width}`; await freshService(); await put("red-fox-1111", [ZB], 5); const v = await device(true, { width, kept: { favs: JSON.stringify([ZB]), syncCode: '"red-fox-1111"', favsRev: "5", likesSeeded: "true" } }), { page } = v;
  await v.open("#study"); await v.panel(); await page.fill("#lgEmail", KIM); await v.press("#lgSend"); await v.says(/We sent you a code/, PANEL); await page.fill("#lgCode", code()); await v.says(/^Logged in Synced/, PANEL);
  const mine = JSON.parse(await v.stored("login")); await put("blue-owl-2222", [HG], 6); await page.evaluate(() => { localStorage.setItem("syncCode", '"blue-owl-2222"'); }); await v.open("#study"); check(await v.look() === "in", "another sync code: the button");
  await v.panel(); await v.says(/^Switch to your account’s sync code\? .* red-fox-1111, this device uses blue-owl-2222\. .* Switch, keep all favorites Not now, log out$/, PANEL); await panelLooks(v, "question"); await v.press("[data-act=lgjoin]"); await v.says(/^Logged in Synced just now/, PANEL); check(await v.favs() === [HG, ZB].sort().join(), "not the favorites of both");
  const { worker } = service; service.worker = { fetch: async (q, env) => (/\/favs\//.test(q.url) ? new Response("{}", { status: 500, headers: { "access-control-allow-origin": "*" } }) : worker.fetch(q, env)) };
  await page.evaluate(() => localStorage.removeItem("syncCode")); await v.open("#study"); await v.panel(); await v.says(/^Logged in This device isn’t connected to your account yet\. .* Connect Log out$/, PANEL); await panelLooks(v, "apart");
  await v.press("[data-act=lgjoin]"); await v.says(/The service doesn’t answer/, PANEL); service.worker = worker; await v.press("[data-act=lgjoin]"); await v.says(/^Logged in Synced just now/, PANEL);
  // logged out everywhere on another device: the button changes by itself, as soon as the site asks for the favorites
  await page.keyboard.press("Escape"); await worker.fetch(new Request("https://x.example/login/out", { method: "POST", headers: { Origin: "http://localhost:1", Authorization: `Bearer ${mine.token}` }, body: '{"everywhere":true}' }), service.env);
  await v.open("#study"); await page.waitForFunction(() => document.querySelector("#accountBtn")?.dataset.look !== "in", null, { timeout: 8000 }).catch(() => {}); check(["word", "person"].includes(await v.look()), "the login has ended, the button doesn't know");
  await v.panel(); await v.says(/You were logged out\. Your favorites are still on this device\. Your email/, PANEL); await panelLooks(v, "ended"); await v.ctx.close();
}
// The bar: nothing of it is cut off, on every screen and in every language, now and with another time picked
async function bar(lang) {
  await freshService(); const v = await device(true, { width: 1280, kept: { lang: JSON.stringify(lang) } }), { page } = v; test.where = `bar, ${lang}`; await v.open("#study"); await page.waitForSelector("#accountBtn:not([hidden])"); const seen = {};
  for (const when of ["now", "later"]) {
    if (when === "later") { await page.evaluate(() => document.querySelector("#todayBtn").click()); await v.wait(200); await page.evaluate(() => { document.querySelectorAll("[data-act=tdday]")[2].click(); document.querySelector("[data-act=tdgo]").click(); }); await v.wait(300); }
    for (const width of [360, 390, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 }); await v.wait(150);
      const wrong = await page.evaluate(() => {
        const nav = document.querySelector("header.nav"), tools = nav.querySelector(".tools"), day = document.querySelector("#todayL"), parts = [nav.querySelector(".brand"), ...(innerWidth > 760 ? [document.querySelector("#tabs")] : []), ...tools.children].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect());
        return [tools.getBoundingClientRect().right > innerWidth - parseFloat(getComputedStyle(nav).paddingRight) + 1 && "past the edge", day.scrollWidth > day.clientWidth && "the time is cut off", parts.some((r, i) => i && r.left < parts[i - 1].right - .5) && "parts overlap"].filter(Boolean);
      });
      seen[`${when} ${width}`] = await v.look(); check(!wrong.length && seen[`${when} ${width}`], `${when}, ${width}: ${wrong}`);
    }
  }
  check(await page.getAttribute("#accountBtn", "aria-label") === WORDS[lang], "its label"); check(seen["now 390"] === "word" && seen["later 360"] === "person", `word or person: ${JSON.stringify(seen)}`);
  await page.evaluate(() => document.querySelector("#nowBtn").click()); await page.setViewportSize({ width: 390, height: 800 }); await v.wait(200); check(await v.look() === "word" && await v.text("#accountBtn") === WORDS[lang], "back to now: the word doesn't come back"); await v.ctx.close();
}

await off();
for (const size of [[390, 844, "dark"], [320, 640, "light"], [1440, 900, "light"], [1440, 900, "dark"]]) await wholeWay(...size);
for (const width of [390, 1440]) await failures(width);
for (const size of [[390, 844, "dark"], [360, 740, "light"], [1280, 800, "light"], [1440, 900, "dark"]]) await panelWay(...size);
for (const width of [390, 1280]) await panelStates(width);
for (const lang of Object.keys(WORDS)) await bar(lang);
await finish("login in the browser");
