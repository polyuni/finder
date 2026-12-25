// The buttons that open a calendar, in the "Date and time" popup and on the day plan: every click opens it, wherever on the button, also
// after a day was chosen or none; Enter and Space too; and what happens without showPicker(). Needs Playwright, no data.
//   node scripts/test_calendar_browser.mjs [folder for screenshots]
import { check, finish, service, test, visitor } from "./browser_help.mjs";
import { exampleFile } from "../site/js/test/timetable-example.js";

await service.fresh();
// Where on the button: the middle, the edges, in between
const SPOTS = [[.5, .5], [.06, .5], [.94, .5], [.5, .06], [.5, .94], [.3, .3], [.7, .3], [.3, .7], [.7, .7], [.5, .5]];

// The popup under the day and time, or the day plan with an invented timetable. → { v, button, field, is(): the day it shows }
async function popup(more = {}) {
  const v = await visitor(more); await v.open("#home", 500); await v.page.locator('[data-tour~="when"]:visible').first().click(); await v.wait(500);
  return { v, button: ".ical", field: "#tdcal", shows: () => v.text("#tdgo") };
}
async function dayplan(more = {}) {
  const v = await visitor(more), { page } = v; await page.clock.install({ time: new Date("2027-04-13T08:40") });
  await v.open("#timetable", 300); await page.waitForSelector("#tt"); await page.setInputFiles("#tt input[type=file]", { name: "timetable.ics", mimeType: "text/calendar", buffer: Buffer.from(exampleFile("2027-04-13")) }); await v.wait(500);
  await v.open("#dayplan", 500); await page.waitForSelector("#dpdate", { state: "attached" }); await page.clock.runFor(1000); await v.wait(300);
  return { v, button: ".dppick", field: "#dpdate", shows: () => v.text("#dpday") };
}
const PLACES = { "date and time": popup, "day plan": dayplan };

const isOpen = ({ v, field }) => v.page.evaluate((q) => document.querySelector(q).matches(":open"), field);
const valueOf = ({ v, field }) => v.page.evaluate((q) => document.querySelector(q).value, field);
async function click(p, [x, y] = [.5, .5]) { const b = await p.v.page.locator(p.button).boundingBox(); await p.v.page.mouse.click(b.x + b.width * x, b.y + b.height * y); await p.v.wait(260); }
const key = async (p, k) => { await p.v.page.keyboard.press(k); await p.v.wait(200); };

async function desktop(name) {
  test.where = name; const p = await PLACES[name]({ width: 1440, height: 900 }), { page } = p.v, first = await p.shows();
  for (const [i, spot] of SPOTS.entries()) { await click(p, spot); check(await isOpen(p), `click ${i + 1} at ${spot} doesn't open it`); await key(p, "Escape"); check(!(await isOpen(p)), `Escape ${i + 1} doesn't close it`); }
  check(await p.v.there(p.button) && (await p.shows()) === first, "closed without choosing, but something has changed");
  for (const spot of SPOTS.slice(0, 5)) { await click(p, spot); check(await isOpen(p), `a click at ${spot} while it is open closes it`); }
  await key(p, "Escape");
  // another day, the same one again, and once more
  await click(p); await key(p, "ArrowRight"); await key(p, "Enter"); const day = await valueOf(p), after = await p.shows(); check(after !== first, `the next day was chosen (${day}), it still shows "${after}"`);
  for (const what of ["a day", "the same day"]) { await click(p); check(await isOpen(p), `it doesn't open after choosing ${what}`); await key(p, "Enter"); check((await valueOf(p)) === day && (await p.shows()) === after, `the same day again: ${await p.shows()}`); if (await isOpen(p)) await key(p, "Escape"); }
  if (name === "date and time") { // a day in the popup's row, then the one that was chosen in the calendar before
    await page.locator(".tdays [data-act=tdday]").first().click(); await p.v.wait(150); check((await valueOf(p)) === (await page.locator(".tdays [data-act=tdday]").first().getAttribute("data-v")), "the calendar doesn't begin at the day that is chosen");
    await page.fill("#tdcal", day); check((await p.shows()) === after, "a day from before can't be chosen again"); check(await page.locator(".tdays [aria-pressed=true], .tdays .ical.on").count() === 1, "not one day is lit up");
  }
  // the keyboard
  for (const k of ["Enter", "Space", "Enter"]) { await page.focus(p.field); await key(p, k); check(await isOpen(p), `${k} doesn't open it`); await key(p, "Escape"); }
  const ring = await page.evaluate((q) => { const s = getComputedStyle(document.querySelector(q)); return `${s.outlineStyle} ${s.outlineWidth}`; }, p.button); check(ring === "solid 2px", `the focus ring is ${ring}`);
  await p.v.shot(`calendar-${name.replaceAll(" ", "-")}`);
  const tree = await page.locator(p.button).ariaSnapshot(); check(/textbox "(Choose|Pick)[^"]+"/.test(tree), `screen readers hear ${tree}`);
  // the browser refuses, or doesn't know it: the click goes to the field as before
  for (const how of ["refuses", "doesn't know it"]) {
    await page.evaluate((no) => { HTMLInputElement.prototype.showPicker = no ? () => { throw new DOMException("no", "NotAllowedError"); } : undefined; }, how === "refuses"); let normal = 0;
    await page.evaluate(() => { window.normal = null; document.addEventListener("click", (e) => { window.normal = !e.defaultPrevented; }, { once: true }); });
    await click(p); normal = await page.evaluate(() => window.normal); check(normal && (await isOpen(p)), `showPicker ${how}: the browser's own way is ${normal ? "free" : "blocked"}, open: ${await isOpen(p)}`); await key(p, "Escape");
  }
  await p.v.ctx.close();
}
// A phone opens its own calendar: nothing is called, nothing is stopped
async function phone(name) {
  test.where = `${name}, phone`; const p = await PLACES[name]({}), { page } = p.v;
  await page.evaluate(() => { window.calls = 0; HTMLInputElement.prototype.showPicker = () => { window.calls++; }; document.addEventListener("click", (e) => { window.at = [e.target.type, e.defaultPrevented]; }); });
  await page.locator(p.button).tap(); await p.v.wait(200); check((await page.evaluate(() => [window.calls, ...window.at].join())) === "0,date,false", `a tap: ${await page.evaluate(() => [window.calls, ...(window.at || [])].join())}`);
  await p.v.shot(`calendar-phone-${name.replaceAll(" ", "-")}`); await p.v.ctx.close();
}
for (const name of Object.keys(PLACES)) await desktop(name).catch((e) => test.problems.push(`${test.where}: ${e.message.split("\n")[0]}`));
for (const name of Object.keys(PLACES)) await phone(name).catch((e) => test.problems.push(`${test.where}: ${e.message.split("\n")[0]}`));
await finish("calendar");
