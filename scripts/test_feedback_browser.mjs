// The form for messages in the browser: the real site and the real Worker (sync/worker.js) behind it, with a pretend KV and D1.
// Needs Playwright, data in site/data and the SQLite of Node (22.5 or newer):  node scripts/test_feedback_browser.mjs [folder for screenshots]
import { answers, check, finish, lowContrast, service, test, tooLow, tooWide, URL0, visitor } from "./browser_help.mjs";

const FORM = "#fbPopup", SEND = "#fbPopup [type=submit]", ROW = "#pfeedback [data-act=feedback]", TEXT = "The map stays white on my old phone.";
const BOXES = "#prefs, .pbody, #fbPopup :is(.sch, .chips, .fbin, .fbthanks)"; // the X stands out of the popup, as everywhere
const rows = () => service.env.DB.rows("feedback").map(({ id, day, state, ...row }) => row);
const isOpen = (v, q = FORM) => v.page.evaluate((x) => !!document.querySelector(x)?.open, q);
const settings = async (v) => { await v.page.evaluate(() => { document.querySelector("#menuBtn").click(); document.querySelector("#dmenu [data-act=prefs]").click(); }); await v.wait(300); if (!v.phone && await v.there(".pnav [data-v=feedback]")) await v.press(".pnav [data-v=feedback]"); };
const openForm = async (v) => { await settings(v); await v.press(ROW); await v.page.waitForSelector(`${FORM}[open]`); await v.wait(300); };
const write = async (v, text, email = "") => { await v.page.fill("#fbText", text); await v.page.fill("#fbEmail", email); };
// Sends it and waits for what the form says then. It waits 3 seconds from opening by itself
const send = async (v) => { await v.press(SEND); await v.page.waitForFunction(() => !/Sending…/.test(document.querySelector("#fbPopup").innerText), null, { timeout: 15000 }); await v.wait(150); };

/* ---- Nothing of it is there: an older service, one that can't be reached, one without its database, one that answers nonsense ---- */
const OFF = [["old service", answers({ ratings: {} })], ["service of the reports", answers({ ratings: {}, features: { places: true }, places: { day: "2026-12-24", ratings: {}, reports: {} } })], ["not reachable", (r) => r.abort()], ["no database", "real", false],
  ["an error", answers({ error: "x" }, 500)], ["nonsense", (r) => r.fulfill({ status: 200, body: "<html>", headers: { "access-control-allow-origin": "*" } })]];
for (const [name, how, db] of OFF) for (const width of [390, 1440]) {
  test.where = `${name}, ${width}`; await service.fresh({ db: db !== false }); const v = await visitor({ width, service: how });
  await v.open("#study"); await settings(v); const said = await v.page.textContent("#prefs"); check(/About/.test(said) && !/feedback|message/i.test(said), "Settings speak of it"); await v.page.evaluate(() => document.querySelector("#prefs").close());
  await v.page.evaluate(() => { location.hash = "#feedback"; }); await v.wait(300); check(!await isOpen(v) && /can’t be sent right now/.test(await v.page.textContent("#toast")), `the link says "${await v.page.textContent("#toast")}"`); check(v.page.url().endsWith("#study"), `the address is ${v.page.url()}`);
  await v.open("#feedback"); check(/can’t be sent right now/.test(await v.page.textContent("#toast")) && v.page.url().endsWith("#home"), `the link at the start says "${await v.page.textContent("#toast")}" at ${v.page.url()}`);
  check(!v.loaded.some((x) => /js\/feedback\//.test(x)), "js/feedback is loaded for nothing"); check(!v.asked.some((x) => /feedback/.test(x)), `asked: ${v.asked}`);
  await v.page.goto(`${URL0}privacy.html`); await v.wait(400); check(!await v.there("[data-feedback], a[href*=feedback]"), "the privacy page points to a form that isn't there"); check(/Contact Messages can’t be sent from this site right now\./.test(await v.text("#contact")), `Contact says "${await v.text("#contact")}"`);
  await v.ctx.close();
}

/* ---- The whole way, on each screen and in both looks ---- */
async function wholeWay(width, height, theme) {
  test.where = `${width} ${theme}`; await service.fresh(); const v = await visitor({ width, height, theme }), { page } = v, name = `${width}-${theme}`;
  const looks = async (what) => { const [thin, wide] = [await lowContrast(page, `${FORM} *`), await tooWide(page, BOXES)]; check(!thin.length, `${what}: contrast ${JSON.stringify(thin)}`); check(!wide.length, `${what}: too wide ${wide}`); await v.shot(`${name}-${what}`); };
  await v.open("#study"); await settings(v); check(await v.text("#pfeedback") === "Feedback Write a message Feedback, a request or a problem", `Settings say "${await v.text("#pfeedback")}"`); check(!(await tooWide(page, BOXES)).length, `Settings too wide: ${await tooWide(page, BOXES)}`);
  check(!v.loaded.some((x) => /js\/feedback\//.test(x)), "it is loaded before anybody opens it"); await v.press(ROW); await page.waitForSelector(`${FORM}[open]`); await v.wait(300);
  check(/^Write a message Only the person who runs this site can read it\. Feedback Request Problem Your message 0 of 2,000 Your email Only if you want an answer It is used for the answer and nothing else, and deleted after 6 months at the latest\. Also send: “Study places”, on a (phone|computer) The page you are on\. It helps to find a problem\. Leave this empty Only what you see here is kept\. You don’t have to say who you are\. Privacy Send$/.test(await v.text(FORM)), `the form says "${await v.text(FORM)}"`);
  check(await v.text(`${FORM} .chip[aria-pressed=true]`) === "Feedback" && !await page.isChecked("#fbWhere"), "something is chosen that nobody chose"); check(await v.focus() === (v.phone ? "#fbTitle" : "#fbText"), `the keyboard starts at ${await v.focus()}`);
  const low = await tooLow(page, `${FORM} :is(button, #fbText, #fbEmail, .fbwhere)`); check(!low.length, `too low to tap: ${low}`); await looks("form");
  const inside = () => page.evaluate(() => { const a = document.querySelector("#fbPopup .scin").getBoundingClientRect(), b = document.querySelector("#fbPopup .schx").getBoundingClientRect(), c = document.querySelector("#fbPopup [type=submit]").getBoundingClientRect(); return a.top >= 0 && a.bottom <= innerHeight && b.top >= 0 && b.right <= innerWidth && c.bottom <= innerHeight; }); check(await inside(), "it doesn't fit on the screen");
  // mistakes: said at their fields, both at once, and gone when they are mended
  await write(v, "", "kim@"); await v.press(SEND); check(await v.text("#fbTextBad") === "Please write something first." && /doesn’t look like an email address/.test(await v.text("#fbEmailBad")), `empty: "${await v.text("#fbTextBad")}", "${await v.text("#fbEmailBad")}"`);
  check(await v.focus() === "#fbText" && await page.getAttribute("#fbText", "aria-invalid") === "true" && (await page.getAttribute("#fbText", "aria-describedby")).includes("fbTextBad"), `the keyboard isn't at the mistake: ${await v.focus()}`); await looks("mistakes");
  await page.keyboard.type("Hello"); check(await v.text("#fbTextBad") === "Please write something first.", "gone before it is mended"); await page.keyboard.type(", it is white"); check(await v.text("#fbTextBad") === "" && await page.getAttribute("#fbText", "aria-invalid") === null, "a mended mistake is still said");
  await page.fill("#fbEmail", ""); check(await v.text("#fbEmailBad") === "", "an empty address is a mistake"); await page.fill("#fbText", "short"); await v.press(SEND); check(/at least 10 characters/.test(await v.text("#fbTextBad")), "too short isn't said");
  await page.fill("#fbText", "🙂".repeat(2003)); check(await v.text("#fbCount") === "3 characters too many", `the counter says "${await v.text("#fbCount")}"`); await v.press(SEND); check(/That’s too long/.test(await v.text("#fbTextBad")), "too long isn't said"); check(!(await lowContrast(page, `${FORM} *`)).length, "contrast of too long");
  await page.fill("#fbText", "a".repeat(1950)); await v.wait(1000); check(await v.text("#fbCount") === "1,950 of 2,000" && await page.textContent("#fbLeft") === "50 characters left", `near the end it says "${await v.text("#fbCount")}", read out "${await page.textContent("#fbLeft")}"`);
  await page.fill("#fbText", "https://a.ch https://b.ch https://c.ch https://d.ch"); await v.press(SEND); check(/at most 3 links/.test(await v.text("#fbTextBad")), "too many links isn't said"); check(!v.asked.includes("POST /feedback"), "sent with a mistake");
  // and sent
  await v.press(`${FORM} [data-v=problem]`); check(await v.text(`${FORM} .chip[aria-pressed=true]`) === "Problem", "the kind isn't chosen"); check(await page.getAttribute("#fbText", "placeholder") === "What went wrong, and where?", "the hint stays"); check(await v.focus() === "fbkind", `the keyboard is at ${await v.focus()}`);
  await write(v, `${TEXT}\nIt is old.`, "a&b@example.ch"); check(JSON.parse(await v.stored("feedback")).text === `${TEXT}\nIt is old.`, "not kept while typing"); await page.locator(".fbwhere").click(); await looks("filled"); await send(v);
  check(await v.text(FORM) === "Thank you! Your message has arrived. If it needs an answer, that comes to a&b@example.ch. Write another Done", `afterwards: "${await v.text(FORM)}"`); check(await v.focus() === "fbthanks", `it isn't read out, the keyboard is at ${await v.focus()}`); await looks("thanks");
  check(JSON.stringify(rows()) === JSON.stringify([{ kind: "problem", text: `${TEXT}\nIt is old.`, email: "a&b@example.ch", page: "study", device: v.phone ? "phone" : "desktop" }]), `the service has ${JSON.stringify(rows())}`); check(await v.stored("feedback") === null, "it is still on the device"); check(v.asked.filter((x) => x === "POST /feedback").length === 1, `asked: ${v.asked}`);
  // another one, without anything extra
  await v.press("[data-act=fbagain]"); check(await page.inputValue("#fbText") === "" && !await page.isChecked("#fbWhere") && await v.focus() === "#fbText", "the next one doesn't start empty"); await write(v, "Another message"); await send(v); check(await v.text("#fbDone") === "Your message has arrived.", `without an address: "${await v.text("#fbDone")}"`);
  check(JSON.stringify(rows()[1]) === JSON.stringify({ kind: "feedback", text: "Another message", email: null, page: null, device: null }), `the second one: ${JSON.stringify(rows()[1])}`);
  await v.press(`${FORM} .scft [data-act=close]`); check(!await isOpen(v) && await isOpen(v, "#prefs") && await v.focus() === "feedback", `after Done the keyboard is at ${await v.focus()}`);
  // About and the privacy page lead to it
  if (!v.phone) await v.press(".pnav [data-v=about]"); await v.press("#pabout a[href='#feedback']"); await v.wait(300); check(await isOpen(v) && page.url().endsWith("#study"), `from About: ${page.url()}`); await page.keyboard.press("Escape"); await v.wait(200); check(!await isOpen(v) && await isOpen(v, "#prefs"), "Escape closes Settings too");
  await page.goto(`${URL0}privacy.html`); await page.waitForSelector("#contact a", { state: "visible" }); check(await page.evaluate(() => [...document.querySelectorAll("[data-feedback]")].every((e) => e.checkVisibility())) && !await v.there("[data-nofeedback]"), "the privacy page doesn't have all of it");
  const thin = await lowContrast(page, ".prv *"), wide = await tooWide(page, ".prv, .panel"); check(!thin.length, `privacy page: contrast ${JSON.stringify(thin)}`); check(!wide.length, `privacy page too wide: ${wide}`); await page.locator("#contact").scrollIntoViewIfNeeded(); await v.shot(`${name}-privacy`);
  await page.click("#contact a"); await page.waitForSelector(`${FORM}[open]`, { timeout: 15000 }); check(page.url().endsWith("/#home"), `from the privacy page: ${page.url()}`); check(/Also send: “Home”/.test(await v.text(FORM)), "the page isn't named"); await v.ctx.close();
}
for (const [w, h, theme] of [[390, 844, "dark"], [390, 844, "light"], [1440, 900, "dark"], [1440, 900, "light"], [320, 568, "dark"], [320, 568, "light"]]) await wholeWay(w, h, theme);

/* ---- By keyboard alone ---- */
{
  test.where = "keyboard"; await service.fresh(); const v = await visitor({ width: 1440, height: 900 }), { page } = v, key = async (...keys) => { for (const k of keys) await page.keyboard.press(k); await v.wait(150); };
  await v.open("#study"); await settings(v); await page.locator(ROW).focus(); await key("Enter"); await page.waitForSelector(`${FORM}[open]`); await v.wait(300); check(await v.focus() === "#fbText", `it starts at ${await v.focus()}`);
  await key("Shift+Tab", "Space"); check(await v.text(`${FORM} .chip[aria-pressed=true]`) === "Problem", `Space chooses "${await v.text(`${FORM} .chip[aria-pressed=true]`)}"`); await key("Tab"); await page.keyboard.type(TEXT); await key("Tab"); check(await v.focus() === "#fbEmail", `after the text comes ${await v.focus()}`);
  await key("Tab"); check(await v.focus() === "#fbWhere", `after the address comes ${await v.focus()}`); await key("Space"); check(await page.isChecked("#fbWhere"), "Space doesn't switch"); await key("Tab", "Tab"); check(await v.focus() === "scok", `after Privacy comes ${await v.focus()}, so the hidden field can be reached`);
  await key("Escape"); check(!await isOpen(v) && await isOpen(v, "#prefs") && await v.focus() === "feedback", `after Escape the keyboard is at ${await v.focus()}`);
  await key("Enter"); await v.wait(300); check(await page.inputValue("#fbText") === TEXT, "the text is lost by Escape"); await page.locator("#fbEmail").focus(); await page.keyboard.type("kim@example.ch"); await key("Enter"); await page.waitForSelector(".fbthanks", { timeout: 15000 }); check(rows()[0]?.email === "kim@example.ch", "Enter in the address doesn't send it");
  await key("Tab", "Tab", "Enter"); check(!await isOpen(v), "Done doesn't close it"); await v.ctx.close();
}

/* ---- The text isn't lost: a failure, a popup closed by accident, a reload ---- */
for (const width of [390, 1440]) {
  test.where = `not sent, ${width}`; await service.fresh(); const v = await visitor({ width, height: 844 }), { page } = v, SAYS = "#fbSay"; await v.open("#study"); await openForm(v); await v.press(`${FORM} [data-v=request]`); await write(v, TEXT, "kim@example.ch");
  const there = async (after) => { const now = [await v.text(`${FORM} .chip[aria-pressed=true]`), await page.inputValue("#fbText"), await page.inputValue("#fbEmail")].join("|"); check(now === `Request|${TEXT}|kim@example.ch`, `${after}: "${now}"`); };
  for (const [how, says] of [[(r) => r.abort(), /couldn’t be sent\. Check your connection and try again\. Your text stays here\./], [answers({}, 500), /couldn’t be sent/], [answers({ why: "today" }, 429), /too many messages today\. Please try again tomorrow/], [answers({ why: "often" }, 429), /try again in 10 minutes/]]) {
    v.service = how; await send(v); check(says.test(await v.text(SAYS)), `it says "${await v.text(SAYS)}"`); await there("after a failure");
  }
  check(!(await lowContrast(page, `${FORM} *`)).length, "contrast of a failure"); check(await v.focus() === "scok", `the keyboard is at ${await v.focus()}`); await v.shot(`${width}-failed`); v.service = answers({ why: "links" }, 400); await send(v); check(/at most 3 links/.test(await v.text("#fbTextBad")) && await v.text(SAYS) === "", "what the service finds isn't said at the field");
  v.service = "real"; await v.ctx.setOffline(true); await send(v); check(/couldn’t be sent/.test(await v.text(SAYS)), "offline isn't said"); await v.ctx.setOffline(false);
  await v.press(`${FORM} .schx`); check(!await isOpen(v), "the X doesn't close it"); check(/You have one that isn’t sent yet/.test(await v.text("#pfeedback")), `Settings say "${await v.text("#pfeedback")}"`); await v.press(ROW); await there("after the X");
  await page.mouse.click(5, 5); await v.wait(200); check(!await isOpen(v) && await isOpen(v, "#prefs"), "a tap beside it doesn't close it, or closes more"); await v.press(ROW); await there("after a tap beside it");
  await v.open("#feedback", 900); check(await isOpen(v), "the link doesn't open it"); await there("after a reload"); await send(v); check(/^Thank you!/.test(await v.text(FORM)), `the next try: "${await v.text(FORM)}"`); check(rows().length === 1 && await v.stored("feedback") === null, "not sent, or still kept"); await v.ctx.close();
}

/* ---- A slow service: closed and opened again meanwhile. Pressed twice: sent once ---- */
{
  test.where = "slow"; await service.fresh(); const v = await visitor(), { page } = v; await v.open("#study"); await openForm(v); await write(v, TEXT); let answer = null; const held = () => new Promise((ok) => { v.service = (r) => { answer = () => { v.service = "real"; r.fulfill({ status: 200, json: { sent: true }, headers: { "access-control-allow-origin": "*" } }); }; ok(); }; });
  let waits = held(); await v.press(SEND); await page.locator(SEND).click({ force: true }); check(await v.text(SEND) === "Sending…" && !(await lowContrast(page, `${FORM} *`)).length, `it says "${await v.text(SEND)}"`); check(await v.focus() === "scok", `the keyboard is at ${await v.focus()}`); await v.shot("sending"); await waits;
  await page.keyboard.press("Escape"); await v.wait(200); await v.press(ROW); check(await isOpen(v) && await v.text(SEND) === "Sending…" && await page.inputValue("#fbText") === TEXT, "opened again it doesn't say that it is on its way"); answer(); await page.waitForSelector(".fbthanks"); check(v.asked.filter((x) => x === "POST /feedback").length === 1, `sent twice: ${v.asked}`);
  await v.press("[data-act=fbagain]"); await write(v, "Closed for good"); waits = held(); await v.press(SEND); await page.keyboard.press("Escape"); await v.wait(200); check(/isn’t sent yet/.test(await v.text("#pfeedback")), "not in Settings while it is on its way"); await waits; answer(); await v.wait(500);
  check(/Your message has arrived/.test(await page.textContent("#toast")) && await v.stored("feedback") === null && /a request or a problem/.test(await v.text("#pfeedback")), `afterwards: "${await page.textContent("#toast")}", Settings say "${await v.text("#pfeedback")}"`); await v.press(ROW); check(await page.inputValue("#fbText") === "", "it doesn't start empty");
  await write(v, "It fails while closed"); v.service = (r) => r.abort(); await v.press(SEND); await page.keyboard.press("Escape"); await v.wait(4000); check(/couldn’t be sent\. It is still in the form/.test(await page.textContent("#toast")), `a failure while it is closed: "${await page.textContent("#toast")}"`); await v.press(ROW); check(await page.inputValue("#fbText") === "It fails while closed" && await v.text(SEND) === "Send", "the text of it is lost"); await v.ctx.close();
}

/* ---- HTML in a text is only text, also in what is left on the device ---- */
{
  test.where = "HTML"; await service.fresh(); const evil = `</textarea><script>window.hacked = 1</script><img src=x onerror="window.hacked = 2">"' onfocus=window.hacked=3 autofocus x="`; const v = await visitor({ width: 1440, height: 900, kept: { feedback: JSON.stringify({ kind: "\"><img src=x onerror=window.hacked=4>", text: evil, email: `"><img src=x onerror=window.hacked=5>` }) } }), { page } = v;
  await v.open("#feedback", 900); check(await page.inputValue("#fbText") === evil && await page.locator(`${FORM} :is(img, script)`).count() === 0, "it is more than text"); await page.fill("#fbEmail", "o'neil&b@example.ch"); await send(v); check(rows()[0]?.text === evil.trim(), `the service has ${rows()[0]?.text}`);
  check(/comes to o'neil&b@example\.ch\./.test(await v.text(FORM)), `it says "${await v.text(FORM)}"`); check(await page.evaluate(() => window.hacked) === undefined, `it was carried out: ${await page.evaluate(() => window.hacked)}`); await v.ctx.close();
}

/* ---- The link opens the form for a new visitor too, and the tour doesn't come before it. A program fills in what nobody sees ---- */
{
  test.where = "new visitor"; await service.fresh(); const v = await visitor({ width: 1440, height: 900, isNew: true }), { page } = v; const slow = service.worker.fetch; service.worker = { fetch: async (...a) => { await new Promise((ok) => setTimeout(ok, 1500)); return slow(...a); } };
  await v.open("#feedback", 1000); check(!await isOpen(v) && !await page.locator("#tour").count(), "something comes before the service has answered"); await page.waitForSelector(`${FORM}[open]`, { timeout: 15000 }); await v.wait(1500); check(!await page.locator("#tour").count(), "the tour comes over the form");
  await write(v, "Cheap watches for everybody"); await page.evaluate(() => { document.querySelector("#fbPopup [name=subject]").value = "Watches"; }); await send(v); check(/^Thank you!/.test(await v.text(FORM)) && rows().length === 0, `a program is told "${await v.text(FORM)}", kept are ${rows().length}`);
  check(await page.evaluate(() => { const e = document.createElement("div"); e.innerHTML = '<div class="fbtrap"><input></div>'; document.body.append(e); const r = e.querySelector("input").getBoundingClientRect(); e.remove(); return r.right < 0; }), "the hidden field can be seen"); await v.ctx.close();
}

/* ---- A phone with its keyboard open: what is typed in and "Send" stay in the part that can be seen. The browser here has no such keyboard,
   so what a phone says about it (visualViewport) is made up ---- */
for (const [width, height, left] of [[390, 844, 460], [320, 568, 300], [844, 390, 190]]) { // the last one held sideways
  test.where = `keyboard of a phone, ${width}`; await service.fresh(); const v = await visitor({ width, height }), { page } = v; await v.open("#study"); await openForm(v);
  const keys = (seen, from) => page.evaluate(([h, top]) => { Object.defineProperty(visualViewport, "height", { configurable: true, get: () => h }); Object.defineProperty(visualViewport, "offsetTop", { configurable: true, get: () => top }); visualViewport.dispatchEvent(new Event("resize")); }, [seen, from]);
  for (const from of [0, 90]) for (const field of ["#fbText", "#fbEmail"]) {
    await page.locator(field).focus(); await keys(left, from); await v.wait(200);
    const always = left > 200 ? [SEND, `${FORM} .schx`] : []; // held sideways there is only room for what is typed in
    const boxes = await page.evaluate((L) => L.map((x) => { const r = document.querySelector(x).getBoundingClientRect(); return [x, Math.round(r.top), Math.round(r.bottom)]; }), [field, ...always]), out = boxes.filter(([q, top, bottom]) => (q === "#fbText" ? top + 50 : bottom) > from + left || top < from);
    check(!out.length, `${field}, seen from ${from} to ${from + left}: ${JSON.stringify(out)}`); if (!from) await v.shot(`${width}-keyboard-${field.slice(1)}`);
  }
  await keys(height, 0); await v.wait(100); if (width <= 760) check(await page.evaluate(() => document.querySelector("#fbPopup .scin").getBoundingClientRect().top) === 28, "it doesn't go back when the keyboard closes"); await v.ctx.close();
}

/* ---- Marking the text with the mouse and letting go beside the form doesn't close it ---- */
{
  test.where = "marking"; await service.fresh(); const v = await visitor({ width: 1440, height: 900 }), { page } = v; await v.open("#study"); await openForm(v); await write(v, TEXT); const box = await page.locator("#fbText").boundingBox();
  await page.mouse.move(box.x + 200, box.y + 25); await page.mouse.down(); await page.mouse.move(box.x - 300, box.y + 25, { steps: 5 }); await page.mouse.up(); await v.wait(200); check(await isOpen(v), "it is closed"); await v.ctx.close();
}

await finish("feedback in the browser");
