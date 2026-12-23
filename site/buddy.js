// Study buddy: friends with your link see which library you are at (README, "Study buddy").
// BUDDY is the only switch. While it is off, this file only takes the token out of a friend's link and nothing shows; the
// rest (js/buddy/) isn't even loaded. Before it goes on: deploy sync/worker.js.
export const BUDDY = false;

export const buddyOn = () => globalThis.testMode?.buddy() ?? BUDDY; // test mode can switch it

// A friend's link is "#buddy=<token>". The token goes out of the address at once, so that it isn't passed on by accident
let token = null, tell = null;
function takeLink() {
  const m = location.hash.match(/^#buddy=(.*)$/);
  if (!m) return;
  token = m[1].match(/^[0-9a-f]{32}\b/)?.[0] ?? ""; // "": only a part of a link
  history.replaceState(history.state, "", "#home");
  tell?.();
}
takeLink();
addEventListener("hashchange", takeLink); // before app.js reads the address

// What app.js shows of it (js/buddy/main.js), null while it is off
export async function startBuddy(ui) {
  if (!buddyOn()) return null;
  const { start } = await import("./js/buddy/main.js"), buddy = await start(ui);
  tell = () => { if (token !== null) buddy.linked(token); token = null; };
  tell();
  return buddy;
}
