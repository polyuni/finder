// The account button in the top bar, between the location and the thin line before ⋮. Logged out it is the word "Log in", or a person where
// the word doesn't fit; logged in a person with a check. It never says who somebody is. Its look is in login.css
import { t } from "../i18n.js";
import { loginMayBeOn, loginOn } from "../service.js";
import { session } from "./data.js";

const svg = (inside) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inside}</svg>`;
const CHECK = "m14.5 17.8 2.5 2.5 4.8-5.2"; // drawn twice: first wide, in the color of the button, so that there is a gap around it
const LOOKS = {
  word: () => t("login.button"),
  person: () => svg('<circle cx="12" cy="8.2" r="3.7"/><path d="M4.8 20c.5-3.9 3.4-6.2 7.2-6.2s6.7 2.3 7.2 6.2"/>'),
  in: () => svg(`<circle cx="11" cy="7.5" r="3.7"/><path d="M3.8 20.2c0-4.2 3-6.6 7.2-6.6s7.2 2.4 7.2 6.6"/><path d="${CHECK}" stroke="var(--surface-2)" stroke-width="7"/><path d="${CHECK}" stroke="var(--accent)" stroke-width="2.6"/>`),
};

const nav = document.querySelector("header.nav") /* there is also an icon with the id "nav" */, tools = nav.querySelector(".tools"), day = document.getElementById("todayL");
export const button = Object.assign(document.createElement("button"), { type: "button", id: "accountBtn", className: "account", hidden: true });
button.dataset.act = "account";
for (const [name, value] of [["aria-haspopup", "dialog"], ["aria-expanded", "false"], ["aria-controls", "account"]]) button.setAttribute(name, value);

// Where the login is on. A login that is saved on this device also counts while the service can't be reached
export const isHere = () => loginOn() || (loginMayBeOn() && !!session());

function put(look) {
  if (button.dataset.look === look) return;
  button.dataset.look = look; button.innerHTML = LOOKS[look]();
}
// Is the whole bar on the screen, with nothing in it cut off? Measured, because it depends on the language, the time and the location
function isRoom() {
  const edge = nav.getBoundingClientRect().right - parseFloat(getComputedStyle(nav).paddingRight);
  return tools.getBoundingClientRect().right <= edge + .5 && tools.scrollWidth <= tools.clientWidth && day.scrollWidth <= day.clientWidth;
}
// From the longest to the shortest: the word, the person, then the location without its words ("tight"), then the time without its icons
// ("tighter"), both as on a phone. The last two are only needed on a tablet, or beside "Back to now" and the bell, where the bar is full
const STEPS = ["tight", "tighter"];
function fit() {
  tools.classList.remove(...STEPS); if (button.hidden) return;
  if (session()) put("in"); else { put("word"); if (!isRoom()) put("person"); }
  for (const step of STEPS) if (!isRoom()) tools.classList.add(step);
}
export function drawButton() {
  button.hidden = !isHere(); button.setAttribute("aria-label", t(session() ? "login.loggedIn" : "login.button"));
  fit();
}

export function startButton() {
  nav.querySelector(".tdiv").before(button); drawButton();
  // the screen, the font, and whatever else changes in the bar: the time, "Back to now", the location, the bell, the page that is open
  new ResizeObserver(fit).observe(nav);
  document.fonts?.ready.then(fit);
  new MutationObserver((changes) => { if (changes.some(({ target }) => target !== tools && !button.contains(target))) fit(); })
    .observe(nav, { subtree: true, childList: true, characterData: true, attributeFilter: ["hidden", "class", "aria-current"] });
  addEventListener("storage", ({ key }) => { if (key === "login" || key === null) drawButton(); }); // logged in or out in another tab
}
