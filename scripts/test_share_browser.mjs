// Sharing in the browser: the phone's own menu (pretended), the popup without it, and that a link opens the right thing on another device
// whose lists are in another order. A normal Wednesday with invented menus. Needs Playwright and data in site/data:
//   node scripts/test_share_browser.mjs [folder for screenshots]
import { readFileSync } from "node:fs";
import { check as checkAll, finish, lowContrast, service, tooWide, visitor, URL0 } from "./browser_help.mjs";

const NOON = Date.parse("2026-12-16T11:00:00Z"), json = (name) => JSON.parse(readFileSync(new URL(`../site/data/${name}`, import.meta.url)));
const menus = json("menus.json"), spaces = json("spaces.json"), P = "eth:9:lunch";
const dish = (date, name, line = "HOME", more = {}) => ({ m: P, date, meal: "lunch", line, name, desc: "", p: [7, 12.5, 15.5], veg: 0, img: "", per: "", key: name.toLowerCase(), ...more });
const DISHES = [dish("2026-12-15", "Älplermagronen & Apfelmus"), dish("2026-12-16", "Pizza <b>Vegi</b>"), dish("2026-12-17", "Rösti"), dish("2026-12-17", "Rösti", "GARDEN", { p: [9, 13, 16] })];
for (const m of Object.values(menus.mensas)) { delete m.off; delete m.days; m.official = ["2026-12-14"]; }
const WORLD = { "menus.json": { ...menus, dishes: DISHES }, "closures.txt": "", "closures_auto.txt": "", "menu_history.json": { _v: 2 } };
await service.fresh();
// Several visitors at the same time, so each says for itself where it is (v.at)
const checker = (v) => (ok, what) => checkAll(ok, `${v.at}: ${what}`);

// how: what the phone's menu does ("ok", an error's name, or null: there is none); files: other data than usual
async function person(how, { files = {}, ...more } = {}) {
  const v = await visitor(more), { page } = v;
  await v.ctx.addInitScript(([now, does]) => {
    const Real = Date, ahead = now - Real.now(); globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + ahead); } static now() { return Real.now() + ahead; } };
    globalThis.shared = []; globalThis.copied = [];
    Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: does ? (what) => { shared.push(what); return does === "ok" ? Promise.resolve() : Promise.reject(new DOMException("no", does)); } : undefined });
    Object.defineProperty(Navigator.prototype, "clipboard", { configurable: true, value: { writeText: async (text) => { copied.push(text); } } });
  }, [NOON, how]);
  for (const [name, body] of Object.entries({ ...WORLD, ...files })) await page.route(`**/data/${name}`, (r) => r.fulfill(typeof body === "string" ? { body } : { json: body }));
  v.go = async (hash, wait = 400) => { await page.evaluate((h) => { location.hash = h; }, hash); await v.wait(wait); };
  v.title = () => page.evaluate(() => document.querySelector("#sheet[open] #st")?.textContent ?? ""); v.hash = () => page.evaluate(() => decodeURIComponent(location.hash));
  // shares right in the tap, before anything else can happen
  v.tap = (q) => page.evaluate((x) => { const n = shared.length; [...document.querySelectorAll(x)].find((e) => e.checkVisibility())?.click(); return shared.slice(n)[0] ?? null; }, q);
  return v;
}
// The card of a building is open on the map: that takes a while without a graphics card
const onMap = (v, code = "MM") => v.page.waitForFunction((c) => [...document.querySelectorAll(".xcode")].some((e) => e.textContent === c && e.checkVisibility()), code, { timeout: 40000 }).catch(() => { /* the check says so */ }).then(() => v.wait(500));
const POPUP = "#sharePopup[open]", SHARE = "#sheet [data-act=share]";

/* ---- 1. The phone's own menu, for everything that has a button ---- */
const links = { spot: {} }, truck = Object.keys(json("foodtrucks.json").trucks)[0];
async function phoneMenu(size) {
  const v = await person("ok", size), check = checker(v), { page } = v, where = v.at = `menu ${size.width}`; await v.open("#study");
  const dishNo = async (name) => page.evaluate((n) => [...document.querySelectorAll('#main a[href^="#dish-"]')].find((a) => a.textContent.includes(n))?.getAttribute("href"), name);
  await v.go("#mensa"); const pizza = await dishNo("Pizza");
  for (const [kind, hash] of Object.entries({ place: "#place-12", room: "#room-7", dish: pizza, truck: `#truck-${truck}`, bld: "#bld-HG" })) {
    await v.go(hash); v.at = `${where} ${kind}`; const title = await v.title(), what = await v.tap(SHARE); if (what) links[kind] = [what.url, title];
    check(title && what?.title === title && what.text.includes(title), `what is shared: ${JSON.stringify(what)}`); check(what?.url.startsWith(`${URL0}#`) && !what.url.includes("test"), what?.url);
    check(!/%|full|free|sync|walk/i.test(what?.text), `old soon, or about who shares: ${what?.text}`); check(kind === "truck" || /\([A-Z0-9]+\)|Building/.test(what?.text), `the building: ${what?.text}`);
    check(!await v.there(POPUP), "a popup too");
    const spot = await page.evaluate(() => ["#sheet .shr", "#sheet .close:not(.shr)"].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }));
    check(spot.flat().slice(2, 4).every((n) => n >= 44) && spot[0][1] === spot[1][1] && spot[1][0] - spot[0][0] === 44, `next to the X: ${JSON.stringify(spot)}`); links.spot[size.width] ??= spot[0].slice(0, 1).join(); check(links.spot[size.width] === spot[0].slice(0, 1).join(), "the same spot everywhere");
    const over = await tooWide(page, "#sheet .pdh, #sheet .pfoot"); check(!over.length, over.join()); check(await v.hash() === what?.url.slice(what.url.indexOf("#")), `the address in the browser: ${await v.hash()}`);
  }
  v.at = where; await v.go(pizza); const said = await v.tap(SHARE); check(/^Pizza <b>Vegi<\/b>, Polyterrasse \(MM\), Wed,? 16 Dec, CHF 7\.00 for students$/.test(said?.text), `${said?.text}, at ${await v.hash()}, ${pizza}`); await v.shot(`${size.width}-dish`);
  // the map's card, and the site itself
  await v.go("#mensa=eth-9"); await onMap(v); const mensa = await v.tap("[data-act=share]"); if (mensa) links.mensa = [mensa.url, "Polyterrasse"]; check(/#mensa=eth-9$/.test(mensa?.url), `the card on the map: ${mensa?.url}`); await v.shot(`${size.width}-map`);
  await v.go("#map-study-HG"); await onMap(v, "HG"); const many = await v.tap("[data-act=share]"); check(/#map-study-HG$/.test(many?.url) && /\(HG\)$/.test(many?.text), JSON.stringify(many));
  if (v.phone) await v.press("#bsheet .mpx");
  await v.go("#study"); await page.evaluate(() => document.querySelector("#menuBtn").click()); let app = await v.tap("#dmenu [data-act=shareapp]"); check(app?.url === URL0 && app.text.length > 20, `the menu: ${JSON.stringify(app)}`); await v.wait(200);
  await v.press("#menuBtn"); await v.press("#dmenu [data-act=prefs]"); if (!v.phone) await v.press("[data-act=ppage][data-v=share]"); app = await v.tap("#prefs [data-act=shareapp]"); check(app?.url === URL0, "Settings");
  await v.press("#prefs [data-act=copylink]"); check((await page.evaluate(() => copied))[0] === URL0 && /Link copied/.test(await v.text("#prefs [data-act=copylink]")), "Copy link");
  await v.press("#prefs [data-act=qr]"); check(await v.there("#qrbox svg"), "the QR code"); check(!(await lowContrast(page, "#pshare *")).length, "contrast"); await v.shot(`${size.width}-settings`); await v.press("#prefs [data-act=qr]"); check(!await v.there("#qrbox svg"), "the QR code goes again");
  await v.ctx.close();
}

/* ---- 2. No such menu, closed by the person, refused ---- */
async function without(size) {
  for (const [how, opens] of [[null, true], ["NotAllowedError", true], ["AbortError", false], ["InvalidStateError", false]]) {
    const v = await person(how, size), check = checker(v), { page } = v; v.at = `${size.width} ${how ?? "no menu"}`; await v.open("#study"); await v.go("#place-12"); const title = await v.title();
    await v.press(SHARE); check(await v.there(POPUP) === opens, "the popup"); if (!opens) { await v.ctx.close(); continue; }
    const hrefs = await page.locator(`${POPUP} a`).evaluateAll((L) => L.map((a) => [a.href, a.target, a.rel])), url = (await v.text(".shlink")).trim();
    check(hrefs.length === 3 && hrefs.every(([, target, rel]) => target === "_blank" && rel === "noopener"), "plain links in a new tab"); check(hrefs.every(([href]) => decodeURIComponent(href).includes(url) && decodeURIComponent(href).includes(title)), `the text and the link: ${hrefs.map(([h]) => h)}`);
    await v.press(`${POPUP} [data-act=copylink]`); check((await page.evaluate(() => copied))[0] === url && /Link copied/.test(await v.text(POPUP)), "copied");
    const low = await lowContrast(page, `${POPUP} *`), wide = await tooWide(page, `${POPUP} .scin *`); check(!low.length && !wide.length, `${JSON.stringify(low)} ${wide}`); await v.shot(`${size.width}-popup`);
    await page.keyboard.press("Escape"); await v.wait(200); check(!await v.there(POPUP) && await v.title() === title, "Escape closes only this one"); check(await v.focus() === "share", `the focus: ${await v.focus()}`);
    await v.ctx.close();
  }
}

/* ---- 3. Another device: the lists turned round, a new place in front, one deleted ---- */
const turned = { ...spaces, data: [{ ...spaces.data[0], attributes: { ...spaces.data[0].attributes, title: "HG Z 99", description: "A new one", roomGlobalIdentifier: "HGZ99" } }, ...[...spaces.data].reverse()] };
const NOTE = ".lostnote";
async function otherDevice() {
  const rooms = json("rooms.json"); rooms.rooms.reverse();
  const files = { "spaces.json": turned, "rooms.json": rooms }, v = await person("ok", { files, kept: { uni: '"uzh"' } }), check = checker(v);
  for (const [kind, [url, title]] of Object.entries(links).filter(([k]) => k !== "spot")) {
    v.at = `arrives: ${kind}`; await v.open(new URL(url).hash); if (kind === "mensa") await onMap(v);
    if (kind === "mensa") check((await v.text("#bsheet .xh")).includes(title), `not ${title}: ${await v.text("#bsheet")}`); else check(await v.title() === title, `${await v.title()}, not ${title}`);
    check(!await v.there(NOTE), "no line");
  }
  check(await v.stored("uni") === '"uzh"', "what was chosen in Settings stays");
  v.at = "deleted"; const gone = new URL(links.place[0]).hash, name = links.place[1]; await v.page.unroute("**/data/spaces.json");
  await v.page.route("**/data/spaces.json", (r) => r.fulfill({ json: { ...spaces, data: spaces.data.filter((x) => (x.attributes.description || x.attributes.title) !== name) } })); await v.open(gone);
  check(await v.title() === "" && /isn’t on the list any more/.test(await v.text(NOTE)) && await v.page.locator("#res .card").count() > 5 && await v.hash() === "#study", `${await v.title()} ${await v.text(NOTE)}`); await v.shot("390-gone");
  v.at = "no data"; for (const f of ["spaces", "uzh_spaces"]) { await v.page.unroute(`**/data/${f}.json`); await v.page.route(`**/data/${f}.json`, (r) => r.fulfill({ status: 500, body: "" })); } await v.open(gone); check(!await v.there(NOTE) && await v.hash() === gone, "it says that the place is gone, but only the data is missing");
  await v.ctx.close();
}

/* ---- 4. Dishes of other days, old links, nonsense ---- */
async function days() {
  const v = await person("ok"), check = checker(v), { page } = v, menu = "#dish=eth-9-lunch/"; const note = async (hash, words, tab = "#mensa") => { v.at = hash; await v.open(hash); const text = await v.text(NOTE); check(words.test(text) && !await v.title() && await v.hash() === tab, `${text} ${await v.title()} ${await v.hash()}`); };
  await note(`${menu}2026-12-15/alplermagronen-apfelmus`, /“Älplermagronen & Apfelmus” was on the menu on Tue,? 15 Dec \(Polyterrasse\)/); await v.shot("390-yesterday");
  await note(`${menu}2026-11-02/alplermagronen-apfelmus`, /“Alplermagronen apfelmus” was on the menu on Mon,? 2 Nov/); await note(`${menu}2026-12-16/spaghetti`, /isn’t on the menu of Wed/); await note(`${menu}2026-12-15/<img src=x onerror=alert(1)>`, /“Img src x onerror alert 1” was/);
  await note("#dish=eth-99-lunch/2026-12-16/pizza-b-vegi-b", /isn’t on the menu any more/); await note("#dish=", /isn’t on the menu any more/); await note("#mensa=nowhere", /This mensa isn’t/); await note("#truck-nobody", /This food truck isn’t/); await note("#room=%E0%A4%A", /This classroom isn’t/, "#rooms"); await note("#place-99999", /This study place isn’t/, "#study"); await note("#bld-XYZ", /This building isn’t/, "#rooms"); await note("#map-study-XYZ", /This building isn’t/, "#rooms");
  v.at = "tomorrow"; await v.open(`${menu}2026-12-17/rosti/garden`); check(await v.title() === "Rösti" && /9\.00/.test(await v.text("#sheet .prc")) && /Thursday/.test(await v.text("#sheet")), await v.text("#sheet .pd"));
  await v.tap(SHARE).then((what) => check(what.url.endsWith("/2026-12-17/rosti/garden"), what.url));
  v.at = "old links"; await v.open("#study"); const want = await page.evaluate(() => fetch("data/spaces.json").then((r) => r.json()).then((x) => x.data.map(({ attributes: a }) => a.description || a.title))), left = want.filter((n, i) => spaces.data[i].attributes.building !== "BSS");
  await v.open("#place-12"); check(await v.title() === left[12], `${await v.title()}, not ${left[12]}`); await v.press("#sheet [data-act=close]:not(.shr)"); await v.wait(300); check(await v.hash() === "#study" && !await v.there("#sheet[open]"), "closed: the address of the page");
  await v.open("#nothing-here"); check(await v.hash() === "#nothing-here" && await v.there("#main .now"), "any other address: the start page"); await v.ctx.close();
}

const PHONE = { width: 390, height: 844 }, DESK = { width: 1440, height: 900 }, SMALL = { width: 320, height: 568 };
await Promise.all([PHONE, DESK, SMALL].map(phoneMenu));
await Promise.all([without(PHONE), without(DESK), otherDevice(), days()]);
await finish("share in the browser");
