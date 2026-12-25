// The timetable in the browser: opening a file, choosing, week, day and list, changing, a newer file, deleting; phones and desktop, light and dark,
// and that nothing of it ever leaves the browser. Only with an invented file. Needs Playwright and data in site/data:
//   node scripts/test_timetable_browser.mjs [folder for screenshots]     ONLY=way runs one part (see PARTS at the end)
import { isDeepStrictEqual } from "node:util";
import { check, finish, lowContrast, service, test, tooLow, tooWide, visitor } from "./browser_help.mjs";
import { calendar, exampleFile, harmfulText } from "../site/js/test/timetable-example.js";

const TT = "#tt", POPUP = "#ttPopup", WORDS = /kite|cheese|muster|beispiel|snowball|juggl|robot|flocke|999-0|CAB.?G.?61|HG.?E.?3|example\.org/i;
const BOXES = `${TT}, ${TT} :is(.panel, .none-yet, .ttbar, .ttgrid, .ttcol, .ttdays, .ttlist, .ttcourse, .ttopt, .scard), ${POPUP} :is(.sch, .fbin, .ttfacts, .ttpair)`;
await service.fresh();
// A visitor who writes down everything that any page of theirs asks for, also of other sites
async function person(more = {}, at = "") {
  const v = await visitor(more), { page } = v; v.sent = [];
  page.on("request", (q) => v.sent.push(`${q.method()} ${q.url()} ${q.postData() ?? ""}`)); page.on("dialog", (d) => { check(false, `a window of the browser: ${d.message()}`); d.dismiss(); });
  if (at) await page.clock.install({ time: new Date(at) });
  v.upload = async (text, name = "timetable.ics") => { await page.setInputFiles(`${TT} input[type=file]`, { name, mimeType: "text/calendar", buffer: Buffer.isBuffer(text) ? text : Buffer.from(text) }); await page.waitForSelector(`${TT} .ttsay`); await v.wait(150); };
  v.tt = async () => { await v.open("#timetable", 300); await page.waitForSelector(TT); };
  v.act = (name, more = "") => v.press(`${TT} [data-act=${name}]${more}`);
  v.done = async () => { if (await v.there(`${TT} [data-act=ttdone]`)) await v.act("ttdone"); };
  v.say = () => v.text(`${TT} .ttsay`); v.week = () => v.text("#ttweek"); v.kept = async () => JSON.parse(await v.stored("lessons"));
  v.blocks = () => page.$$eval(`${TT} .ttcol .ttb`, (L) => L.map((e) => e.getAttribute("aria-label")));
  v.day = (n) => v.press(`${TT} .ttdays button:nth-child(${n})`);
  v.looks = async (what, low = `${TT} :is(button, select, .ttopt, label.btn), ${POPUP} :is(button, input:not([type=radio]), select, .ttcolors label)`) => {
    if (at) await v.wait(700); // with a clock of its own the page has only just come in, and it is still moving
    const [thin, wide, small] = [await lowContrast(page, `${TT} *, ${POPUP} *`), await tooWide(page, BOXES), await tooLow(page, low)];
    check(!thin.length, `${what}: contrast ${JSON.stringify(thin)}`); check(!wide.length, `${what}: too wide ${wide}`); check(!small.length, `${what}: too low to tap ${small}`); await v.shot(`${test.where.replace(/\W+/g, "-")}-${what.replace(/\W+/g, "-")}`);
  };
  v.nothingSent = () => { const told = v.sent.filter((x) => WORDS.test(decodeURIComponent(x)) || /timetable/.test(x) && !/^GET \S+\/(js\/timetable\/\w+\.js|timetable\.css) $/.test(x)); check(!told.length, `sent: ${told.join(" | ").slice(0, 400)}`); };
  return v;
}

/* ---- The whole way, on each screen and in both looks ---- */
async function way(width, height, theme) {
  test.where = `${width} ${theme}`; const v = await person({ width, height, theme }), { page, phone } = v;
  await v.open("#study"); check(!v.loaded.some((x) => /timetable/.test(x)), "it is loaded before anybody opens it");
  await page.evaluate(() => { document.querySelector("#menuBtn").click(); document.querySelector("#dmenu [data-act=prefs]").click(); }); await v.wait(300); if (!phone) await v.press(".pnav [data-v=timetable]");
  check(await v.text("#ptimetable") === "Timetable Your timetable Open your .ics file. It stays in this browser", `Settings say "${await v.text("#ptimetable")}"`); check(!/timetable/i.test(await v.text("#tabs, #dmenu")), "it is in the menu bar");
  await v.press("#ptimetable [data-act=timetable]"); await page.waitForSelector(TT); await v.wait(300); check(page.url().endsWith("#timetable") && /^Bring your timetable/.test(await v.text(TT)), `it opens ${page.url()}: ${await v.text(TT)}`); await v.looks("empty");

  // files that aren't one
  for (const [name, text, says] of [["a page", "<!DOCTYPE html><p>Please log in", /isn’t a calendar file/], ["nothing", "", /is empty/], ["half", exampleFile().slice(0, 9000), /isn’t complete/], ["no lessons", calendar([]), /no lessons/], ["a picture", Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 255]), /isn’t a calendar file/], ["too big", Buffer.alloc(5.1e6, 65), /too big/]]) {
    await v.upload(text); check(says.test(await v.say()) && await page.getAttribute(".ttsay", "role") === "alert", `${name}: "${await v.say()}"`); check(await v.stored("lessons") === null && /Bring your timetable/.test(await v.text(TT)), `${name}: something was kept`);
  }
  await v.looks("a broken file"); await v.act("ttsaid"); check(await v.say() === "", "the message can't be closed");

  // the invented file, and which exercise times
  await v.upload(exampleFile()); check(await v.say() === "182 lessons found.", `it says "${await v.say()}"`); check(await v.focus() === "#ttasks" && await page.locator(".ttask").count() === 3, `the keyboard is at ${await v.focus()}, ${await page.locator(".ttask").count()} questions`); await v.looks("which times");
  const kites = ".ttask:nth-of-type(1)", on = () => page.$$eval(`${kites} input`, (L) => L.map((e) => +e.checked).join("")); check(await on() === "0000" && /Nothing chosen: all times are shown/.test(await v.text(kites)), `at first: ${await on()}`);
  const tick = async (n) => { await page.locator(`${kites} input`).nth(n).click(); await v.wait(100); }; await tick(1); check(await on() === "0100" && !/Nothing chosen/.test(await v.text(kites)), `after one: ${await on()}`); await tick(3); check(await on() === "0001", `none: ${await on()}`); await tick(3); check(await on() === "0000", `none taken back: ${await on()}`); await tick(1); await tick(2); await tick(2); check(await on() === "0100", `two, then one: ${await on()}`);
  await page.locator(".ttask:nth-of-type(2) input").first().click(); await v.wait(100); await v.looks("chosen"); await v.act("ttdone"); check(await v.week() === "22 to 26 February 2027" && /Your first lesson is on Monday 22 February/.test(await v.text(TT)), `it opens "${await v.week()}"`);

  // the week or the day
  const labels = await v.blocks(); if (phone) check(labels.length === 2 && labels[0] === "Lecture, Kite Flying II (für Anfänger und Profis), Monday 22 February, 09:15–11:00, CAB G 61, Q. Muster", `the first day has ${JSON.stringify(labels)}`);
  else check(labels.length === (width < 1000 ? 9 : 10) && /* in a narrow column one of two at the same time waits behind the arrow */ !labels.some((x) => /Exercise, Kite.*No room yet/.test(x)), `the week has ${labels.length}: ${JSON.stringify(labels)}`);
  await v.looks("the week"); await page.locator(".ttgrid").scrollIntoViewIfNeeded(); await v.shot(`${width}-${theme}-grid`);
  if (phone) { await v.day(3); check(/^Wednesday 24 February$/.test(await page.getAttribute(".ttcol", "aria-label")), "tapping a day doesn't show it"); }
  const spots = await page.$$eval(".ttcol .ttb", (L) => L.filter((e) => /13:15/.test(e.getAttribute("aria-label"))).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right, r.top, r.height]; }));
  if (width === 820) check(spots.length === 1 && await page.locator(".ttturn").count() === 1, `in a narrow column ${JSON.stringify(spots)}`);
  else check(spots.length === 2 && spots[0][1] <= spots[1][0] + 1 && spots[0][2] === spots[1][2] && Math.abs(spots[0][3] - 103) < 1, `two at the same time stand at ${JSON.stringify(spots)}`); if (phone) await v.looks("two at once");
  const start = await v.week(); await v.act("ttnext"); check(await v.week() === "1 to 5 March 2027" && await v.focus() === "ttnext", `the next week: ${await v.week()}, keyboard at ${await v.focus()}`); await v.act("ttprev"); await v.act("ttprev"); check(await v.week() === "15 to 19 February 2027" && await v.there(".ttempty"), `the week before: ${await v.week()}`); await v.act("ttnext"); check(await v.week() === start, `and back: ${await v.week()}`);
  for (let i = 0; i < 5; i++) await v.act("ttnext"); check(await v.week() === "29 March to 2 April 2027" && /No lessons (this week|on this day) Next lessons: 5 Apr/.test(await v.text(".ttempty")), `the free week: "${await v.text(".ttempty")}"`); await v.looks("the free week"); await v.act("ttgo"); check(await v.week() === "5 to 9 April 2027" && await v.focus() === "#ttweek", `then: ${await v.week()}, ${await v.focus()}`);
  await v.act("ttnow"); check(!await v.there("[data-act=ttnow]") && !/2027/.test(await v.week()) === (new Date().getFullYear() < 2027), `this week: ${await v.week()}`); await v.act("ttgo"); check(await v.week() === start, `the next lessons: ${await v.week()}`);
  await v.act("ttlook", "[data-v=list]"); check(await page.locator(".ttrow").count() === 10 && await page.locator(".ttlist h3").first().textContent() === "Monday 22 February", `the list has ${await page.locator(".ttrow").count()}`); check(/^#room-\d+$/.test(await page.getAttribute(".ttrow a", "href")), "a room in the list has no address"); await v.looks("the list", `${TT} :is(.ttbar button)`);

  // a room the site knows: its popup, and back
  await v.press(".ttrow a"); await page.waitForSelector("#sheet[open]"); check(/CAB G 61/.test(await v.text("#sheet")), `the room opens "${(await v.text("#sheet")).slice(0, 80)}"`); await v.press("#sheet [data-act=close]"); await v.wait(300); check(page.url().endsWith("#timetable") && await v.there(".ttlist"), `afterwards ${page.url()}`); await v.act("ttlook", "[data-v=week]");
  v.nothingSent(); return v;
}
async function ways() { for (const [w, h, theme] of [[390, 844, "dark"], [390, 844, "light"], [1440, 900, "dark"], [1440, 900, "light"], [320, 568, "dark"], [320, 568, "light"], [820, 1180, "dark"]]) { const v = await way(w, h, theme); await change(v); await v.ctx.close(); } }

/* ---- Changing a lesson and a course, a course by hand, a newer file, deleting. After the whole way ---- */
async function change(v) {
  const { page, phone } = v, open = async (label) => { await page.locator(`.ttb[aria-label*="${label}"]`).first().click(); await page.waitForSelector(`${POPUP}[open]`); await v.wait(150); }, isOpen = () => page.evaluate(() => !!document.querySelector("#ttPopup")?.open);
  const save = async () => { await v.press(`${POPUP} [type=submit]`); await v.wait(100); }, fill = (name, value) => page.fill(`${POPUP} [name=${name}]`, value), color = (label) => page.locator(`.ttb[aria-label*="${label}"]`).first().getAttribute("class");
  const where = test.where;
  test.where = `${where}, change`;
  if (phone) await v.day(4); // Thursday: a practical without a room
  await open("Robot Gardening Lab"); check(/^Robot Gardening Lab Practical, Thu 12:15–16:00 Day Thursday 25 February Room No room yet Lecturer R\. Rost Number 999-0505-10L Dates 25 Feb to 3 Jun Change/.test(await v.text(POPUP)), `the popup says "${(await v.text(POPUP)).slice(0, 220)}"`); check(await v.focus() === "#ttPopTitle", `the keyboard starts at ${await v.focus()}`); await v.looks("a lesson");
  check(await page.locator("#ttRooms option").count() > 100, "no rooms are suggested"); await fill("room", "hg e 7"); await page.locator(`${POPUP} .ttcolors label`).nth(7).click(); await save(); check(!await isOpen() && /hg e 7/.test((await v.blocks()).join()) && /ttc8/.test(await color("Robot")), `afterwards ${JSON.stringify((await v.blocks()).filter((x) => /Robot/.test(x)))}`);
  check((await page.evaluate(() => document.activeElement?.dataset.k ?? "")).includes("999-0505-10L"), `after saving the keyboard is at ${await v.focus()}`);
  await open("Robot Gardening Lab"); check(/^#room-\d+$/.test(await page.getAttribute(`${POPUP} .ttlinks a`, "href")) && await page.getAttribute(`${POPUP} .ttlinks a:last-child`, "href") === "#map-rooms-HG", "a room that was typed isn't known"); check(await page.inputValue(`${POPUP} [name=room]`) === "hg e 7", "the room isn't there the next time");
  await fill("from", "2027-04-01"); await fill("to", "2027-03-01"); await save(); check(await isOpen() && /last day must be after/.test(await v.text(`${POPUP} [data-f=to]`)) && await v.focus() === "#tt-to", `the wrong way round: "${await v.text(`${POPUP} [data-f=to]`)}", keyboard at ${await v.focus()}`); await v.looks("a mistake"); await fill("to", "2027-05-10"); await save(); check(!(await v.blocks()).some((x) => /Robot/.test(x)), "it is still there before its first day");
  const lab = (await v.kept()).picks["no:999-0505-10L|P|3|735-960|"]; check(isDeepStrictEqual(lab, { from: "2027-04-01", to: "2027-05-10", color: 8, room: "hg e 7" }), `kept: ${JSON.stringify(lab)}`);
  // the whole course, from its card; hiding and showing
  const card = (name) => page.locator(".ttcourse", { hasText: name }); await card("Snowball").locator("[data-act=ttcourse]").click(); await v.wait(200); check(await page.locator(`${POPUP} [name=room]`).count() === 0 && await page.getAttribute(`${POPUP} [data-v=course]`, "aria-pressed") === "true", "the whole course isn't chosen"); await page.locator(`${POPUP} .ttcolors label`).nth(3).click(); await save();
  check(/ttc4/.test(await card("Snowball").getAttribute("class")), "the course keeps its color"); await card("Snowball").locator("[data-act=ttcourse]").click(); await v.wait(150); await v.press(`${POPUP} [data-act=tthide]`); check(!(await v.blocks()).some((x) => /Snowball/.test(x)) && /Snowball Dynamics.*Show$/.test(await card("Snowball").innerText().then((t) => t.replace(/\s+/g, " "))), "it isn't hidden"); await v.looks("a hidden course"); await card("Snowball").locator("[data-act=ttshow]").click(); await v.wait(150);
  // one time from the card: hidden, and shown again
  const row = card("History").locator(".ttslot", { hasText: "Lecture" }); await row.click(); await v.wait(150); await v.press(`${POPUP} [data-act=tthide]`); check(/Hidden/.test(await row.innerText()), "one time isn't hidden"); await row.click(); await v.wait(150); await v.press(`${POPUP} [data-act=ttunhide]`); check(!/Hidden/.test(await row.innerText()), "it stays hidden");

  // by hand: mistakes, then a course every second week, changed, deleted
  test.where = `${where}, by hand`; await v.act("ttadd"); await page.waitForSelector(`${POPUP}[open]`); await v.wait(150); check(await v.text(`${POPUP} h2`) === "Add a course" && await page.inputValue("#tt-from") === "2027-02-22" && await page.inputValue("#tt-to") === "2027-06-04", `it starts with ${await page.inputValue("#tt-from")}`); await v.looks("by hand"); await fill("end", "09:00"); await save();
  check(await isOpen() && /give it a name/.test(await v.text(`${POPUP} [data-f=name]`)) && /after the start/.test(await v.text(`${POPUP} [data-f=end]`)) && await v.focus() === "#tt-name", `mistakes: "${await v.text(`${POPUP} .fbbad`)}", keyboard at ${await v.focus()}`); await v.looks("two mistakes"); await fill("name", "Choir <b>"); check(await v.text(`${POPUP} [data-f=name] .fbbad`) === "", "a mistake stays after it was mended");
  await fill("start", "18:15"); await fill("end", "20:00"); await page.selectOption(`${POPUP} [name=wd]`, "0"); await page.selectOption(`${POPUP} [name=type]`, ""); await page.selectOption(`${POPUP} [name=every]`, "2"); await fill("room", "Town hall"); await save(); check(!await isOpen() && await v.text("#toast") === "Saved", "it isn't saved"); if (phone) await v.day(1);
  check((await v.blocks()).includes("Choir <b>, Monday 22 February, 18:15–20:00, Town hall"), `there is ${JSON.stringify(await v.blocks())}`); check(await v.text(".ttgrid .tthours span:last-child") === "19:00", "the evening has no hours"); await v.act("ttnext"); check(!(await v.blocks()).some((x) => /Choir/.test(x)), "every week instead of every second"); await v.act("ttprev"); if (phone) await v.day(1);
  await open("Choir"); await fill("start", "18:45"); await save(); check((await v.blocks()).some((x) => /Choir.*18:45–20:00/.test(x)), "it can't be changed"); await open("Choir"); await v.press(`${POPUP} [data-act=ttgone]`); check(!(await v.blocks()).some((x) => /Choir/.test(x)) && (await v.kept()).own.length === 0, "it can't be deleted");

  // a newer file: what changed, the choices stay, back to the older one
  test.where = `${where}, newer`; const before = await v.stored("lessons"); await v.upload(exampleFile().slice(0, 4000)); check(/isn’t complete.*Nothing was changed/.test(await v.say()) && await v.stored("lessons") === before, `a broken one: "${await v.say()}"`); await v.upload(exampleFile({ later: true })); await v.done();
  const news = await v.text(".ttnews"); for (const part of ["Other dates: Lecture, Snowball Dynamics, Mon 14:15–16:00: 1 lesson less", "Other room: Exercise, Kite Flying II (für Anfänger und Profis), Thu 09:15–11:00, now CAB H 56", "Other time: Lecture, History of Cheese, Tue 16:15–18:00 instead of Tue 12:15–14:00", "New: Lecture, Paper Planes I, Fri 11:15–13:00", "Gone: Lecture, Tea, Biscuits and Logic, Fri 11:15–13:00", "Your choices are still there."]) check(news.includes(part), `not said: ${part} (${news})`);
  await v.looks("what is new"); const after = await v.kept(); check(JSON.stringify(after.picks["no:999-0505-10L|P|3|735-960|"]) === JSON.stringify(lab) && after.courses["no:999-0303-00L"].color === 4 && after.picks["no:999-0101-10L|U|3|555-660|cab h 56"].hide === true, "choices are lost"); await v.act("ttback"); check(await v.stored("lessons") === before && !await v.there(".ttnews"), "Take it back doesn't");
  await v.upload(exampleFile({ later: true })); await v.done(); await v.tt(); check(await v.there(".ttnews") && !await v.there("[data-act=ttback]"), "what is new is gone after a reload"); await v.act("ttnewsok"); check(!await v.there(".ttnews") && await v.focus() === "#ttweek", `after OK the keyboard is at ${await v.focus()}`); await v.upload(exampleFile({ later: true })); check(/Nothing has changed since the last file/.test(await v.say()), `the same file: "${await v.say()}"`);

  // deleted, after a question
  test.where = `${where}, delete`; await v.act("ttdelete"); await v.wait(200); check(/^Delete your timetable\? The file, your choices and the courses you added/.test(await v.text(POPUP)), `the question: "${await v.text(POPUP)}"`); await v.looks("delete"); await v.press(`${POPUP} .scft [data-act=ttclose]`); check(await v.stored("lessons") !== null, "Cancel deletes"); await v.act("ttdelete"); await v.press(`${POPUP} [data-act=ttdeleteyes]`); check(await v.stored("lessons") === null && /Bring your timetable/.test(await v.text(TT)), "it isn't deleted"); v.nothingSent(); test.where = where;
}

/* ---- By keyboard alone ---- */
async function keyboard() {
  test.where = "keyboard"; const v = await person({ width: 1440, height: 900 }), { page } = v, key = async (...keys) => { for (const k of keys) await page.keyboard.press(k); await v.wait(150); }, at = () => page.evaluate(() => { const e = document.activeElement; return e.getAttribute("aria-label") || e.textContent.trim().replace(/\s+/g, " ") || e.name; });
  await v.tt(); await page.locator(`${TT} input[type=file]`).focus(); check(await page.evaluate(() => getComputedStyle(document.querySelector(".ttfile")).outlineStyle) !== "none", "the button for the file doesn't show that it has the keyboard"); await v.upload(exampleFile()); await key("Tab"); check(await page.evaluate(() => document.activeElement.matches(".ttopt input")), `first comes "${await at()}"`); await key("Space", "Tab", "Tab", "Tab", "Tab"); check(await page.locator(".ttask input:checked").count() === 1, "Space doesn't choose");
  await page.locator("[data-act=ttdone]").focus(); await key("Enter"); check(await v.focus() === "#ttweek", `after Done: ${await v.focus()}`); await key("Tab"); check(await at() === "Next week", `then "${await at()}"`); await key("Enter", "Enter"); check(await v.week() === "8 to 12 March 2027" && await at() === "Next week", `twice Enter: ${await v.week()}, "${await at()}"`);
  await key("Tab"); check(await at() === "This week", `then "${await at()}"`); await key("Tab", "Tab", "Tab"); const first = await at(); check(/^Lecture, Kite Flying II/.test(first), `the first lesson: "${first}"`); await key("Enter"); check(await v.focus() === "#ttPopTitle", `in the popup: ${await v.focus()}`);
  for (let i = 0; i < 40; i++) await key("Tab"); check(await page.evaluate(() => !!document.activeElement.closest("#ttPopup") || document.activeElement === document.body), "Tab leaves the popup"); await key("Escape"); check(!await page.evaluate(() => document.querySelector("#ttPopup").open) && await at() === first, `after Escape: "${await at()}"`);
  await key("Enter"); await page.locator(`${POPUP} [name=color]`).first().focus(); await key("ArrowRight", "ArrowRight"); check(await page.locator(`${POPUP} [name=color]:checked`).inputValue() === "3", "the arrows don't choose a color"); await key("Enter"); check(await at() === first && /ttc3/.test(await page.evaluate(() => document.activeElement.className)), `Enter saves: "${await at()}"`);
  // the browser's Back while a popup is open
  await page.evaluate(() => { location.hash = "#mensa"; }); await v.wait(300); await page.evaluate(() => { location.hash = "#timetable"; }); await page.waitForSelector(`${TT} .ttb`); await page.locator(".ttb").first().click(); await v.wait(150); await page.goBack(); await v.wait(300); check(page.url().endsWith("#mensa") && !await page.evaluate(() => document.querySelector("#ttPopup").open), "the popup stays open over another page"); await v.ctx.close();
}

/* ---- With a finger: from day to day, over the weekend, not while scrolling; several at the same time ---- */
async function finger() {
  test.where = "finger"; const v = await person({ width: 390, height: 844 }), { page } = v, cdp = await v.ctx.newCDPSession(page); await v.tt(); await v.upload(exampleFile()); await v.done(); await page.locator(".ttgrid").scrollIntoViewIfNeeded();
  const drag = async (dx, dy = 0) => { const y = 500, x = 200, touch = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points }); await touch("touchStart", [{ x, y }]); for (let i = 1; i <= 8; i++) await touch("touchMove", [{ x: x + dx * i / 8, y: y + dy * i / 8 }]); const mid = await page.evaluate(() => document.querySelector("#ttswipe").style.transform); await touch("touchEnd", []); await v.wait(350); return mid; };
  const day = () => page.getAttribute(".ttcol", "aria-label"); check(await day() === "Monday 22 February", `it starts with ${await day()}`); const mid = await drag(-150); check(/translateX\(-\d+px\)/.test(mid), `the day doesn't follow the finger: "${mid}"`); check(await day() === "Tuesday 23 February", `to the left: ${await day()}`); await drag(150); check(await day() === "Monday 22 February", `to the right: ${await day()}`); await drag(-30); check(await day() === "Monday 22 February" && await page.evaluate(() => !document.querySelector("#ttswipe").style.transform), "a small move turns the page"); await drag(-90, -200); check(await day() === "Monday 22 February", "scrolling turns the page");
  await page.locator(".ttgrid").scrollIntoViewIfNeeded(); await v.day(5); await drag(-150); check(await day() === "Monday 1 March" && await v.week() === "1 to 5 March 2027", `after Friday: ${await day()}`); await drag(150); check(await day() === "Friday 26 February", `and back: ${await day()}`); check(await page.textContent("#say") === "Friday 26 February", "the day isn't read out");
  // four at the same time: two or three have room, an arrow shows the others
  const four = [1, 2, 3, 4].flatMap((n) => ["BEGIN:VEVENT", "DTSTART:20270223T091500", "DTEND:20270223T110000", `SUMMARY:Group ${n}`, "END:VEVENT"]); await v.act("ttdelete"); await v.press(`${POPUP} [data-act=ttdeleteyes]`); await v.upload(calendar(four)); await v.day(2); const seen = async () => (await v.blocks()).map((x) => x.slice(6, 7)).join("");
  const all = [await seen()]; for (let i = 0; i < 2; i++) { await v.act("ttturn"); all.push(await seen()); } check(all.join() === "123,234,123", `the arrow shows ${all}`); await v.looks("four at once"); check(/1 more at the same time/.test(await page.getAttribute(".ttturn", "aria-label")), "the arrow doesn't say what it does"); await v.ctx.close();
  // nothing moves with "reduce motion"
  test.where = "finger, reduced motion"; const w = await person({ width: 390, height: 844, kept: { still: "true" } }); await w.tt(); await w.upload(exampleFile()); await w.done(); check(await w.page.evaluate(() => document.querySelector("#ttswipe").getAnimations().length) === 0, "something moves"); await w.ctx.close();
  // the device asks for less motion, but Animations was switched on by hand: the choice by hand counts. And without one the device
  for (const still of ["false", null]) {
    test.where = `finger, reduced motion on the device, still: ${still}`; const u = await person({ width: 390, height: 844, kept: still ? { still } : {} }), touches = await u.ctx.newCDPSession(u.page); await u.page.emulateMedia({ reducedMotion: "reduce" }); await u.tt(); await u.upload(exampleFile()); await u.done(); await u.page.locator(".ttgrid").scrollIntoViewIfNeeded();
    for (const [type, x] of [["touchStart", 200], ["touchMove", 170], ["touchMove", 120]]) await touches.send("Input.dispatchTouchEvent", { type, touchPoints: [{ x, y: 500 }] });
    const mid = await u.page.evaluate(() => document.querySelector("#ttswipe").style.transform); check(still ? /translateX/.test(mid) : !mid, `the day follows the finger: "${mid}"`); await touches.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await u.ctx.close();
  }
}

/* ---- The clock: the line for now, what is over, the weekend, Saturday, after the semester ---- */
async function clock() {
  const at = async (time, width = 1440) => { test.where = `clock ${time}, ${width}`; const v = await person({ width, height: 900 }, time); await v.open("#timetable", 0); await v.page.clock.runFor(1500); await v.page.waitForSelector(TT); await v.page.setInputFiles(`${TT} input[type=file]`, { name: "x.ics", mimeType: "text/calendar", buffer: Buffer.from(exampleFile()) }); await v.page.clock.runFor(500); await v.page.waitForSelector(".ttsay"); await v.page.locator("[data-act=ttdone]").click(); await v.page.clock.runFor(500); return v; };
  for (const width of [1440, 390]) {
    const v = await at("2027-04-14T14:05:20", width), { page } = v, top = () => page.evaluate(() => parseFloat(document.querySelector("#ttnowline")?.style.top)); check(await v.week() === "12 to 16 April 2027" && !await v.there("[data-act=ttnow]"), `it opens ${await v.week()}`); check(Math.abs(await top() - 365) < 1, `the line is at ${await top()}`); check(await page.locator(".ttcol.tttoday").count() === 1 && await page.locator(".tttoday .ttb.over").count() === 1, `${await page.locator(".tttoday .ttb.over").count()} are over`);
    await page.clock.runFor(120e3); check(Math.abs(await top() - 367) < 1.1, `two minutes later it is at ${await top()}`); await page.clock.runFor(55 * 60e3); check(await page.locator(".tttoday .ttb.over").count() === 3, `after 15:00 ${await page.locator(".tttoday .ttb.over").count()} are over`); await v.looks("a day that is half over"); await v.ctx.close();
  }
  for (const [time, week, day] of [["2027-03-06T11:00", "8 to 12 March 2027", "Monday 8 March"], ["2027-04-24T11:00", "19 to 24 April 2027", "Saturday 24 April"], ["2027-04-25T11:00", "26 to 30 April 2027", "Monday 26 April"], ["2027-06-22T10:00", "21 to 25 June 2027", "Tuesday 22 June"]]) {
    const v = await at(time, 390); check(await v.week() === week && (await v.page.getAttribute(".ttcol", "aria-label")).startsWith(day), `it opens ${await v.week()}, ${await v.page.getAttribute(".ttcol", "aria-label")}`); check(await v.page.locator(".ttdays button").count() === (/24 April/.test(week) ? 6 : 5), "the wrong days"); if (/June/.test(week)) check(/Your last lesson was on Friday 4 June.*Last lessons: 4 Jun/.test(await v.text(TT)), "it doesn't say that it is over"); await v.ctx.close();
  }
  // at midnight the next day, while the page stays open
  { const v = await at("2027-04-14T23:59:30", 390); check(/^Wednesday 14 April/.test(await v.page.getAttribute(".ttcol", "aria-label")), "not today"); await v.page.clock.runFor(60e3); check(/^Thursday 15 April/.test(await v.page.getAttribute(".ttcol", "aria-label")), `after midnight ${await v.page.getAttribute(".ttcol", "aria-label")}`); await v.ctx.close(); }
}

/* ---- A file that wants to do harm: it is only text ---- */
async function harm() {
  for (const [width, theme] of [[1440, "dark"], [390, "light"], [320, "dark"]]) {
    test.where = `harm, ${width}`; const v = await person({ width, height: 844, theme }), { page } = v; await v.tt(); await v.upload(harmfulText()); await v.done();
    const bad = () => page.evaluate(() => ({ tags: document.querySelectorAll("#tt :is(img, script, iframe, b b), #ttPopup :is(img, script, iframe, b b)").length, ons: [...document.querySelectorAll("#tt *, #ttPopup *")].filter((e) => [...e.attributes].some((a) => a.name.startsWith("on"))).length, links: [...document.querySelectorAll("#tt a, #ttPopup a")].map((a) => `${a.getAttribute("href")} ${a.rel}`).filter((x) => !/^#(room|bld|map)-\S+ $|^https?:\/\/\S+ noopener noreferrer$/.test(x)) }));
    const fine = async (what) => { const x = await bad(); check(!x.tags && !x.ons && !x.links.length, `${what}: ${JSON.stringify(x)}`); };
    await fine("the week"); await v.looks("week"); if (width > 760) check((await v.blocks()).some((x) => x.includes("<img src=x onerror=alert(1)>")), "the text isn't shown as it is"); check(!/[\u202a-\u202e\u2066-\u2069\u0000-\u0008]/.test(await page.textContent(TT)), "marks that turn the text are still there");
    await v.act("ttlook", "[data-v=list]"); await fine("the list"); await v.looks("list", `${TT} .ttbar button`); for (let i = 0; i < await page.locator(".ttslot").count(); i++) { await page.locator(".ttslot").nth(i).click(); await v.wait(120); await fine(`popup ${i}`); const wide = await tooWide(page, BOXES); check(!wide.length, `popup ${i}: too wide ${wide}`); if (!i) await v.shot(`harm-popup-${width}`); await v.press(`${POPUP} [data-act=ttclose]`); }
    await v.upload(harmfulText(1)); await fine("what is new"); await v.looks("news", `${TT} .ttbar button`); await v.ctx.close();
  }
}

/* ---- Nothing of it is sent or counted: at the site's real address, where visits are counted, also not when something breaks ---- */
async function secret() {
  test.where = "secret"; await service.fresh(); const v = await person({ width: 390, height: 844, published: true, kept: { syncCode: '"blue-tiger-4821"' } }), { page } = v; await v.open("#timetable", 800); await page.waitForSelector(TT); await v.upload(exampleFile()); await v.done(); await v.act("ttnext");
  // an error out of the timetable's code that has a course in it, and one from elsewhere: only the second one is said with its words
  await page.evaluate((base) => { const say = (at, text) => { const e = new Error(text); e.stack = `Error: ${text}\n    at f (${at}:12:3)\n    at g (${base}app.js:20:1)`; dispatchEvent(new ErrorEvent("error", { error: e, message: text, filename: at, lineno: 12 })); }; say(`${base}js/timetable/view.js`, "Kite Flying is not a function"); say(`${base}logic.js`, "x is not a function"); }, v.home);
  await page.evaluate(() => { location.hash = "#mensa"; }); await v.wait(500); await page.evaluate(() => { location.hash = "#timetable"; }); await v.wait(300); await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide"))); await v.wait(400);
  const hits = v.sent.filter((x) => /\/hits/.test(x)).join(" "); check(/"page":"mensa"/.test(hits) && /x is not a function/.test(hits), `the visit isn't counted at all: ${hits}`); check(!/timetable"|"page":"timetable|Kite/.test(hits) && /"what":"Error: \?"/.test(hits), `counted: ${hits}`);
  // the message form offers the page's name, nothing else; syncing sends hearts only
  await page.evaluate(() => { location.hash = "#feedback"; }); await page.waitForSelector("#fbPopup[open]", { timeout: 15000 }); check(!WORDS.test(await v.text("#fbPopup")), "the message has something of the timetable in it"); await page.keyboard.press("Escape");
  const all = v.sent.filter((x) => !/^GET \S+\/(js\/timetable\/\w+\.js|timetable\.css) $/.test(x)); check(!all.some((x) => WORDS.test(decodeURIComponent(x))), `sent: ${all.filter((x) => WORDS.test(decodeURIComponent(x))).join(" | ").slice(0, 400)}`); check(!v.sent.some((x) => /^(POST|PUT)/.test(x) && /lessons/.test(x)), "what is kept is sent"); await v.ctx.close();
}

/* ---- When something is in the way: a full storage, no connection, another tab, dropping a file, a normal calendar ---- */
async function trouble() {
  test.where = "full storage"; { const v = await person({ width: 390, height: 844 }), { page } = v; await v.tt(); await page.evaluate(() => { const real = Storage.prototype.setItem; window.full = true; Storage.prototype.setItem = function (k, x) { if (window.full && k === "lessons") throw new DOMException("full", "QuotaExceededError"); real.call(this, k, x); }; });
    await v.upload(exampleFile()); check(/no room for it in this browser/.test(await v.say()) && /Bring your timetable/.test(await v.text(TT)), `it says "${await v.say()}"`); await page.evaluate(() => { window.full = false; }); await v.upload(exampleFile()); await v.done(); await page.evaluate(() => { window.full = true; }); await page.locator(".ttb").first().click(); await v.press(`${POPUP} [data-act=tthide]`); check(/couldn’t be saved/.test(await v.text(`${POPUP} #ttPopSay`)), "it doesn't say that it isn't saved"); await v.looks("full"); await v.ctx.close(); }
  test.where = "no connection"; { const v = await visitor({ width: 390, height: 844 }), { page } = v; await page.route("**/js/timetable/main.js*", (r) => r.abort()); await v.open("#timetable", 600); check(/couldn’t be loaded/.test(await v.text("#main")), `it says "${await v.text("#main")}"`); await page.unroute("**/js/timetable/main.js*"); await v.open("#timetable", 600); check(/Bring your timetable/.test(await v.text("#main")), "and it stays away"); await v.ctx.close(); }
  test.where = "another tab"; { const v = await person({ width: 1440, height: 900 }), { page } = v, other = await v.ctx.newPage(); await v.tt(); await other.goto(`${v.home}#timetable`); await other.waitForSelector(TT); await v.upload(exampleFile()); await v.done(); await other.waitForSelector(".ttgrid"); check(await other.locator(".ttb").count() > 5, "the other tab doesn't follow"); await other.locator("[data-act=ttdelete]").click(); await other.locator("[data-act=ttdeleteyes]").click(); await page.waitForSelector(".ttstart"); await v.ctx.close(); }
  test.where = "dropped"; { const v = await person({ width: 1440, height: 900 }), { page } = v; await v.tt(); await page.evaluate((text) => { const all = new DataTransfer(); all.items.add(new File([text], "x.ics")); const fire = (name) => document.querySelector("#main").dispatchEvent(new DragEvent(name, { bubbles: true, cancelable: true, dataTransfer: all })); window.over = fire("dragover"); window.lit = document.querySelector("#tt").classList.contains("drop"); fire("drop"); }, exampleFile()); await page.waitForSelector(".ttsay"); check(await v.say() === "182 lessons found." && await page.evaluate(() => window.lit && window.over === false), `it says "${await v.say()}"`); await v.ctx.close(); }
  // a normal calendar: a rule, whole days, no types; the night; and more courses than are shown at once
  test.where = "normal calendar"; { const v = await person({ width: 1440, height: 900 }, "2027-03-03T10:00"), { page } = v; await v.open("#timetable", 0); await page.clock.runFor(1000); await page.waitForSelector(TT);
    const text = calendar([...["BEGIN:VEVENT", "DTSTART;TZID=Europe/Zurich:20270301T060000", "DURATION:PT1H30M", "RRULE:FREQ=DAILY;COUNT=7", "SUMMARY:Swimming", "LOCATION:Lake", "END:VEVENT"], ...["BEGIN:VEVENT", "DTSTART;VALUE=DATE:20270302", "DTEND;VALUE=DATE:20270304", "SUMMARY:Visit from Bern", "END:VEVENT"], ...["BEGIN:VEVENT", "DTSTART:20270304T213000Z", "DTEND:20270305T010000Z", "SUMMARY:Party", "END:VEVENT"], ...Array.from({ length: 14 }, (_, i) => ["BEGIN:VEVENT", `DTSTART:202703${String(10 + i)}T120000`, "DURATION:PT30M", `SUMMARY:Lunch ${i + 1}`, "END:VEVENT"]).flat(), "BEGIN:VEVENT", "SUMMARY:No date", "END:VEVENT"]);
    await page.setInputFiles(`${TT} input[type=file]`, { name: "x.ics", mimeType: "text/calendar", buffer: Buffer.from(text) }); await page.clock.runFor(500); await page.waitForSelector(".ttsay"); check(/24 lessons found\. 1 entry has no date/.test(await v.say()), `it says "${await v.say()}"`); check(await v.week() === "1 to 7 March 2027" && !await v.there(".ttask"), `${await v.week()}`); const L = await v.blocks(); check(L.length === 8 && L.includes("Party, Thursday 4 March, 22:30–02:00, No room yet") && await page.locator(".ttwhole .ttb").count() === 2, `${L.length} lessons, ${await page.locator(".ttwhole .ttb").count()} whole days`); check(await v.text(".ttgrid .tthours span:first-child") === "06:00" && await v.text(".ttgrid .tthours span:last-child") === "23:00", "the hours don't fit"); await v.looks("normal calendar");
    check(await page.locator(".ttcourse").count() === 12, `${await page.locator(".ttcourse").count()} courses`); await page.locator("[data-act=ttall]").click(); check(await page.locator(".ttcourse").count() === 17, `then ${await page.locator(".ttcourse").count()}`); await v.ctx.close(); }
}

const PARTS = { way: ways, keyboard, finger, clock, harm, secret, trouble };
for (const [name, run] of Object.entries(PARTS)) if (!process.env.ONLY || process.env.ONLY.split(",").includes(name)) { const t = Date.now(); await run(); if (process.env.VERBOSE) console.log(name, Math.round((Date.now() - t) / 1000), "s"); }
await finish("timetable in the browser");
