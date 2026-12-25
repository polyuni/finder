// The day plan in the browser: the way there, a day from top to bottom, other days, missing rooms, other suggestions, popups, the clock; phones and
// desktop, light and dark, and that nothing of it leaves the browser. Only with an invented timetable. Needs Playwright and data in site/data:
//   node scripts/test_dayplan_browser.mjs [folder for screenshots]     ONLY=keys: without the whole way on each screen
import { check, finish, lowContrast, service, test, tooLow, tooWide, visitor } from "./browser_help.mjs";
import { exampleFile } from "../site/js/test/timetable-example.js";

const DP = "#dp", WORDS = /kite|cheese|muster|beispiel|snowball|juggl|robot|planes|flocke|999-0|CAB.?G.?61|HG.?E.?[37]\b|HCI.?G.?7/i;
const BOXES = `${DP}, ${DP} :is(.ttbar, .dpnotes, .dplist, .dpstep, .dpbody, .dples, .dpcard, .dpline, .dpask, .dpor, .none-yet)`, BUTTONS = `${DP} :is(.btn, .ttic, .dpor button, .dpmap, .dpask input)`;
await service.fresh();
async function person(more, at) {
  const v = await visitor(more), { page } = v; v.sent = []; page.on("request", (q) => v.sent.push(`${q.method()} ${q.url()} ${q.postData() ?? ""}`)); await page.clock.install({ time: new Date(at) });
  v.act = (name, rest = "") => v.press(`${DP} [data-act=${name}]${rest}`); v.day = () => v.text("#dpday"); v.steps = () => page.$$eval(`${DP} .dpstep`, (L) => L.map((e) => e.innerText.replace(/\s+/g, " ").trim()));
  v.kinds = () => page.$$eval(`${DP} .dpstep`, (L) => L.map((e) => e.className.match(/dp-(\w+)/)[1]).join(" ")); v.plan = async () => { await v.open("#dayplan", 300); await page.waitForSelector(DP); await v.wait(700); };
  v.looks = async (what) => {
    await v.wait(400); const [thin, wide, low] = [await lowContrast(page, `${DP} *`), await tooWide(page, BOXES), await tooLow(page, BUTTONS)];
    check(!thin.length, `${what}: contrast ${JSON.stringify(thin)}`); check(!wide.length, `${what}: too wide ${wide}`); check(!low.length, `${what}: too low to tap ${low}`); await v.shot(`${test.where.replace(/\W+/g, "-")}-${what.replace(/\W+/g, "-")}`);
  };
  v.nothingSent = () => { const told = v.sent.filter((x) => WORDS.test(decodeURIComponent(x)) || !x.startsWith("GET ") || (/dayplan|timetable/.test(x) && !/\/(js\/(timetable|dayplan|test)\/[\w-]+\.js|(timetable|dayplan)\.css) $/.test(x))); check(!told.length, `sent: ${told.join(" | ").slice(0, 400)}`); };
  return v;
}
const has = (text, like, what) => check(like.test(text), `${what}: "${text.slice(0, 260)}"`);

/* ---- The whole way ---- */
async function way(width, height, theme) {
  test.where = `${width} ${theme}`; const v = await person({ width, height, theme }, "2027-04-13T08:40"), { page, phone } = v;
  await v.open("#study"); check(!v.loaded.some((x) => /dayplan|js\/timetable/.test(x)), "it is loaded before anybody opens it");
  await page.evaluate(() => { document.querySelector("#menuBtn").click(); document.querySelector("#dmenu [data-act=prefs]").click(); }); await v.wait(300); if (!phone) await v.press(".pnav [data-v=dayplan]");
  has(await v.text("#pdayplan"), /^Day plan Your day Study places, lunch/, "Settings say"); check(!/day plan/i.test(await v.text("#tabs, #dmenu")), "it is in the menu bar");
  await v.press("#pdayplan [data-act=dayplan]"); await page.waitForSelector(DP); await v.wait(400); check(page.url().endsWith("#dayplan"), page.url()); has(await v.text(DP), /^Bring your timetable first/, "without a timetable"); await v.looks("no timetable");
  await v.act("timetable"); await page.waitForSelector("#tt"); await v.wait(300); check(page.url().endsWith("#timetable"), "the button leads somewhere else");
  await page.setInputFiles("#tt input[type=file]", { name: "t.ics", mimeType: "text/calendar", buffer: Buffer.from(exampleFile({ days: true })) }); await page.waitForSelector("#tt .ttsay"); await v.wait(200);
  await page.evaluate(() => { location.hash = "#dayplan"; }); await page.waitForSelector(`${DP} .dplist`); await v.wait(300);

  // the day: today opens, with what isn't known yet said once at the top (the real data ends in December 2026)
  check(await v.day() === "Tuesday 13 April 2027", `it opens ${await v.day()}`); const notes = await v.text(".dpnotes"); has(notes, /How full the study places get on this day isn’t known yet/, "the notes"); has(notes, /room bookings of this day aren’t out yet/, "the notes"); has(notes, /menus of this day aren’t out yet/, "the notes");
  check(await v.kinds() === "lesson study lunch study lesson study", `the steps are ${await v.kinds()}`); let steps = await v.steps(); has(steps[0], /^08:15 ?Now Lecture · 08:15–10:00 Kite Flying II .* CAB G 61$/, "the first lesson"); has(steps[1], /^10:00 .*STUDY HERE .* walk|same building/i, "after it");
  has(steps[2], /^12:00 12:45 LUNCH .*Menu not out yet.*Serves until/i, "lunch"); has(steps[4], /^14:15 .*HG E 3$/, "the next lesson"); has(steps[5], /^16:00 IF YOU WANT TO STAY ON/i, "after the last one"); check(!/Forecast|% full|Free classroom/.test(steps.join(" ")), "it says something nobody knows"); await v.looks("a day");

  // another suggestion: the first one now, the keyboard stays there, and the ways are worked out again
  const other = await v.text(".dp-study .dpor li:first-child b"), first = await v.text(".dp-study h3"); await v.press(".dp-study .dpor button"); await v.wait(100); const now = await page.$eval(".dp-study h3", (e) => e.innerText);
  check(other.startsWith(now) && !first.startsWith(now), `chosen "${other}", shown "${now}"`); has(await page.$eval(".dp-study .dpor", (e) => e.innerText), new RegExp(first.split(" | ")[0].slice(0, 6).replace(/\W/g, ".")), "the one from before is still there");

  // its popup shows that time, and afterwards the site is at now again
  await page.locator(".dp-study h3 button").first().click(); await page.waitForSelector("#sheet[open]"); await v.wait(300); check(/#place=[a-z0-9-]+$/.test(page.url()), `the popup is at ${page.url()}`); has(await v.text("#sheet h2"), new RegExp(now.slice(0, 5).replace(/\W/g, ".")), "the popup is of");
  await v.press("#sheet [data-act=close]"); await v.wait(500); check(page.url().endsWith("#dayplan") && await page.evaluate(() => document.querySelector("#todayL").textContent) === "Today", `afterwards ${page.url()}, "${await page.evaluate(() => document.querySelector("#todayL").textContent)}"`);

  // short breaks; two campuses
  await v.act("dpgo", "[data-k=dpright]"); check(await v.day() === "Wednesday 14 April 2027" && await v.focus() !== "main", `the next day: ${await v.day()}`); check(await v.kinds() === "lesson stay lesson way lesson way lesson lunch study", `Wednesday: ${await v.kinds()}`); steps = await v.steps();
  has(steps[1], /Stay here 15 min are too short/, "a short break"); has(steps[3], /Walk to CAB G 61 \d min on foot from HG/, "a short way"); check(!/doesn’t fit/.test(steps.join(" ")), "a minute late is a warning"); await v.looks("short breaks");
  await v.act("dpgo", "[data-k=dpleft]"); await v.act("dpgo", "[data-k=dpleft]"); check(await v.day() === "Monday 12 April 2027", `the day before: ${await v.day()}`); has(await v.text(".dpnotes"), /This day is over/, "a past day"); has(await v.text(".dp-way"), /Go to Hönggerberg.*This doesn’t fit: you need about 30 min, but there are only 15/, "two campuses"); check(!/study|lunch/.test(await v.kinds()), `a past day has ${await v.kinds()}`); await v.looks("two campuses");

  // rooms: asked for once, on the day itself
  await v.act("dptoday"); check(await v.day() === "Tuesday 13 April 2027", "Today"); await v.act("dpgo", "[data-k=dpright]"); await v.act("dpgo", "[data-k=dpright]"); check(await page.locator(".dpask").count() === 2, "two rooms are missing"); has(await v.text(".dp-study"), /The room before this isn’t known. Planned from CAB, your last known place/, "planned from"); await v.looks("rooms missing");
  await v.press(".dpask [type=submit]"); check(await page.locator(".dpask").count() === 2, "nothing typed, and it is gone"); await page.locator(".dpask input").first().fill("ML F 36"); await page.keyboard.press("Enter"); await v.wait(200);
  check(await page.locator(".dpask").count() === 1 && await v.focus() === "#dpday", `after a room: ${await page.locator(".dpask").count()} questions, keyboard at ${await v.focus()}`); has((await v.steps()).join(" "), /Robot Gardening Lab ML F 36/, "the room"); check(!/isn’t known. Planned/.test((await v.steps())[3]), "it still plans from another place");
  await v.act("dpnoroom"); check(!await page.locator(".dpask").count(), "“I don’t know” asks again"); has(await v.text(".dples"), /Room not known Add the room/, "it says"); await v.plan(); await v.act("dpgo", "[data-k=dpright]"); await v.act("dpgo", "[data-k=dpright]"); check(!await page.locator(".dpask").count() && /ML F 36/.test(await v.text(".dples")), "after a new start it asks again");
  await v.act("dpaskroom"); check(await page.locator(".dpask").count() === 1 && /^#?dp-/.test(await v.focus()), `the question again, keyboard at ${await v.focus()}`); await page.locator(".dpask input").fill("<b>Tent 5"); await page.keyboard.press("Enter"); await v.wait(200); has(await v.text(".dples"), /<b>Tent 5 The site doesn’t know where this room is. Change the room/, "a room that nobody knows"); check(!await page.locator(".dples b b").count(), "the room is HTML");

  // any day: one without lessons, and one far away
  await page.fill("#dpdate", "2027-04-17"); await v.wait(200); has(await v.text(DP), /Saturday 17 April 2027.*No lessons on this day Next lessons: Monday 19 April/, "a day without lessons"); await v.looks("no lessons"); await v.act("dpgo", ".main"); check(await v.day() === "Monday 19 April 2027", `the next lessons: ${await v.day()}`); has(await v.text(".dplist"), /13:00|13:05/, "Monday"); check(/way/.test(await v.kinds()) && /lunch/.test(await v.kinds()), `Monday has ${await v.kinds()}`); await v.looks("two campuses with lunch");
  await page.fill("#dpdate", "2027-12-01"); await v.wait(200); has(await v.text(DP), /No lessons on this day Last lessons: /, "after the semester"); check(await page.$eval("[data-k=dpright]", (e) => e.disabled), "there is a day after the last one");

  // the clock: the page follows it by itself
  await v.act("dptoday"); await page.clock.fastForward("03:30:00"); await v.wait(400); steps = await v.steps(); has(steps.find((s) => /Now/.test(s)) ?? "", /^12:00 12:45 ?Now LUNCH/i, "at 12:10 it is"); check(await page.locator(".dpstep.isover").count() === 2, `${await page.locator(".dpstep.isover").count()} steps are over`);
  // the map keeps that time, "Back to now" leads back
  await page.locator(".dp-lunch .dpmap").first().click(); await page.waitForSelector("#main .mapv"); check(/#map-mensa-\w+$/.test(page.url()), `the map is at ${page.url()}`);
  check((await v.stored("lessons")).includes("ML F 36"), "the room isn't kept"); v.nothingSent(); await v.ctx.close();
}

/* ---- Lessons somebody doesn't go to: marked in the timetable's popup on top of the plan, or in another tab ---- */
async function skip() {
  for (const [width, theme] of [[390, "light"], [1440, "dark"], [320, "dark"]]) {
    test.where = `not going, ${width}`; const v = await person({ width, height: 844, theme }, "2027-04-12T07:40"), { page } = v, GO = "#ttGo"; await v.open("#timetable", 300); await page.waitForSelector("#tt");
    await page.setInputFiles("#tt input[type=file]", { name: "t.ics", mimeType: "text/calendar", buffer: Buffer.from(exampleFile({ days: true })) }); await page.waitForSelector("#tt .ttsay"); await v.wait(200);
    // Monday: HG, then HCI on the other campus, then HG. The second tab does the marking
    const tab = await v.ctx.newPage(), mark = (key, values) => tab.evaluate(([k, x]) => { const all = JSON.parse(localStorage.getItem("lessons")), name = all.slots.find((s) => s.course.includes(k) && s.wd === 0).key; if (x) all.picks[name] = x; else delete all.picks[name]; localStorage.setItem("lessons", JSON.stringify(all)); }, [key, values]).then(() => v.wait(300));
    await tab.goto(`${v.home}privacy.html`); await v.plan(); check(await v.day() === "Monday 12 April 2027" && /way/.test(await v.kinds()) && !await v.there(".dpskip"), `before: ${await v.day()}, ${await v.kinds()}`);
    await mark("0303", { skipOn: ["2027-04-12"] }); let text = await v.text(".dplist"); check(!/way/.test(await v.kinds()) && !/HCI|Snowball|Hönggerberg/.test(text) && /^lesson study lunch/.test(await v.kinds()), `in the middle: ${await v.kinds()}`); has(await v.text(".dpskip"), /^Left out, because you aren’t going: Snowball Dynamics, 11:15–13:00$/, "the line"); await v.looks("one left out");
    // the line opens the lesson on top of the plan; going again, and the plan is right behind it
    await v.press(".dpskip button"); check(await v.text(GO) === "Not going on Monday 12 April I’m going" && page.url().endsWith("#dayplan"), `the popup says "${await v.text(GO)}" at ${page.url()}`); await v.press(`${GO} .main`); check(/way/.test(await v.kinds()) && !await v.there(".dpskip"), "the plan didn't follow"); await v.press("#ttPopup [data-act=ttclose]"); check(await v.focus() === "#dpday", `afterwards the keyboard is at ${await v.focus()}`);
    await mark("0606", { skip: true }); check(/^lesson/.test(await v.kinds()) && !/09:15/.test(await v.text(".dplist")), `at the start: ${await v.steps()}`); await v.press(".dpskip button"); await v.press("#ttPopup [data-act=ttclose]"); check(await v.focus() === "dplesson", `closed without a change: ${await v.focus()}`);
    await mark("0404", { skip: true }); check((await v.steps()).filter((s) => /Juggling/.test(s)).length === 0 && await page.locator(".dp-lesson").count() === 1, `at the end: ${await v.kinds()}`); check(await page.locator(".dpskip button").count() === 2, "two are left out, but not in the line");
    // all of them: a friendly word, no plan, and on to the next day somebody goes to
    await mark("0303", { skip: true }); text = await v.text(DP); has(text, /You aren’t going to any lessons on this day So the whole day is yours\. Next lessons: Tuesday 13 April Left out, because you aren’t going: Tea, Biscuits and Logic, 09:15–11:00 Snowball Dynamics, 11:15–13:00 Juggling for Engineers, 15:15–17:00$/, "the whole day"); check(!await v.there(".dplist") && !await v.there(".dpnotes"), "there is a plan for it"); await v.looks("all left out"); await v.act("dpgo", ".main"); check(await v.day() === "Tuesday 13 April 2027", `on to ${await v.day()}`);
    // a room that is missing isn't asked for, when nobody goes there
    await page.fill("#dpdate", "2027-04-15"); await v.wait(200); check(await page.locator(".dpask").count() === 2, "Thursday asks for two rooms"); await tab.evaluate(() => { const all = JSON.parse(localStorage.getItem("lessons")); all.picks[all.slots.find((s) => s.course.includes("0505")).key] = { skipOn: ["2027-04-15"] }; localStorage.setItem("lessons", JSON.stringify(all)); }); await v.wait(300); check(await page.locator(".dpask").count() === 1, `it asks for ${await page.locator(".dpask").count()}`);
    v.nothingSent(); await v.ctx.close();
  }
}

/* ---- With the keyboard alone; when its files can't be loaded ---- */
async function keyboard() {
  test.where = "keyboard"; const v = await person({ width: 1440, height: 900 }, "2027-04-13T08:40"), { page } = v; await v.open("#timetable", 300); await page.waitForSelector("#tt");
  await page.setInputFiles("#tt input[type=file]", { name: "t.ics", mimeType: "text/calendar", buffer: Buffer.from(exampleFile({ days: true })) }); await page.waitForSelector("#tt .ttsay"); await v.plan();
  await page.focus("[data-k=dpright]"); await page.keyboard.press("Enter"); await v.wait(200); check(await v.day() === "Wednesday 14 April 2027" && await page.evaluate(() => document.activeElement.dataset.k) === "dpright", `Enter on the arrow: ${await v.day()}, then at ${await page.evaluate(() => document.activeElement.dataset.k)}`);
  await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Space"); await v.wait(200); check(await v.day() === "Tuesday 13 April 2027", "back with the space bar"); await page.focus(".dp-study .dpor button"); await page.keyboard.press("Enter"); await v.wait(200); check(await page.evaluate(() => !!document.activeElement.closest(".dp-study h3")), "the keyboard is lost after a choice");
  const names = await page.$$eval(`${DP} :is(button, input, a)`, (L) => L.filter((e) => e.checkVisibility() && !(e.getAttribute("aria-label") || e.innerText.trim() || e.labels?.length)).length); check(!names, `${names} buttons without a name`); check(await page.locator('[aria-current="step"]').count() === 1, "what is now isn't marked for screen readers"); await v.ctx.close();
}
async function trouble() {
  test.where = "trouble"; const v = await person({ width: 390, height: 844 }, "2027-04-13T08:40"), { page } = v; let isDown = true; await page.route(/js\/dayplan\/plan\.js/, (r) => (isDown ? r.abort() : r.continue())); await v.open("#dayplan", 800);
  has(await v.text("#main"), /The day plan couldn’t be loaded. Check your connection. Try again/, "when it can't be loaded"); isDown = false; await v.ctx.close();
}

const part = (run) => run.catch((e) => test.problems.push(`${test.where}: stopped, ${e.message.split("\n").slice(0, 3).join(" ")}`));
if (process.env.ONLY !== "keys") for (const [w, h, theme] of [[390, 844, "dark"], [390, 844, "light"], [1440, 900, "dark"], [1440, 900, "light"], [320, 568, "dark"], [320, 568, "light"], [820, 1180, "dark"]]) await part(way(w, h, theme));
await part(skip()); await part(keyboard()); await part(trouble());
await finish("day plan in the browser");
