// How a phone tells the study buddy by itself where you are (buddy-setup.html): the addresses for its automations, the steps
// and a test. The write token comes from this device's storage only.
import { buddyOn } from "./buddy.js";
import { zoneOf, zoneOptions, zoneText } from "./js/buddy/places.js";
import * as service from "./js/buddy/service.js";
import { esc } from "./logic.js";
import { ZONES } from "./zones.js";

const $ = (id) => document.getElementById(id);
const mapOf = (z) => `https://www.openstreetmap.org/?mlat=${z.lat}&mlon=${z.lon}#map=17/${z.lat}/${z.lon}`;
const queries = (z) => ({ arrive: `?zone=${z.id}`, leave: `?left=${z.id}` });
const chosen = () => zoneOf($("zone").value);

// Dark unless the site is set to light, like its pages (the script in index.html)
try { if (JSON.parse(localStorage.getItem("theme")) === "light") document.documentElement.dataset.mode = "light"; } catch { /* dark */ }

/* ---- Everything that depends on the library ---- */
function fill() {
  const z = chosen(), texts = {
    middle: `${z.lat}, ${z.lon}`,
    size: `The circle: ${z.radius} m around it${z.buildings.length > 1 ? `, for ${z.buildings.join(", ")}` : ""}.`,
    arrive: service.phoneAddress(queries(z).arrive),
    leave: service.phoneAddress(queries(z).leave),
    address: service.phoneAddress(),
    arrivebody: JSON.stringify({ zone: z.id }),
    leavebody: JSON.stringify({ left: z.id }),
  };
  for (const [id, text] of Object.entries(texts)) $(id).textContent = text;
  for (const el of document.querySelectorAll(".bupsteps .r")) el.textContent = z.radius;
  $("maplink").href = mapOf(z);
  $("answer").textContent = "";
}
const listed = (z) => `<li><b>${esc(z.buildings.join(", "))}</b><small>${z.lat}, ${z.lon}, ${z.radius} m</small><a class="btn sm" href="${mapOf(z)}" target="_blank" rel="noopener" aria-label="${esc(z.name)} on a map">Map</a></li>`;

function phone(which) {
  for (const b of document.querySelectorAll("[data-phone]")) b.setAttribute("aria-pressed", b.dataset.phone === which);
  $("steps-iphone").hidden = which !== "iphone";
  $("steps-android").hidden = which !== "android";
}

/* ---- Buttons ---- */
async function copy(b) {
  const el = $(b.dataset.copy);
  try { await navigator.clipboard.writeText(el.textContent); b.textContent = "Copied"; } catch {
    getSelection().selectAllChildren(el); b.textContent = "Marked"; // no clipboard here: marked, ready to copy
  }
  setTimeout(() => { b.textContent = "Copy"; }, 1500);
}
// The very address the phone will call, also without a body
async function test(b) {
  const z = chosen(), out = $("answer");
  const say = (text, bad = false) => { out.textContent = text; out.classList.toggle("bad", bad); };
  b.disabled = true; say("Sending…");
  try {
    const res = await fetch(service.phoneAddress(queries(z)[b.dataset.test]), { method: "POST" }), seen = await res.json();
    if (!res.ok) say(res.status === 404 ? "The service doesn’t know your link. Is it brand new? Then try again in a minute, else create a new one in Settings." : `The service said no (${res.status}).`, true);
    else if (seen.pause) say("It works, but you have paused: your friends see nothing until you go on in Settings.");
    else say(seen.zone ? `It works: your friends see you at ${zoneText(zoneOf(seen.zone) ?? z)}.` : "It works: your friends don’t see you at a library.");
  } catch { say("The service doesn’t answer. Check your connection and try again.", true); }
  b.disabled = false;
}

function start() {
  if (!buddyOn()) { $("state").textContent = "This isn’t available."; return; }
  if (!service.me()) {
    $("state").textContent = "First create your link on this phone: open Room Finder, then Settings and Study buddy.";
    return;
  }
  $("state").textContent = "Your phone can tell the study buddy when you arrive at a library and when you leave. That takes two automations per library, and you set them up once.";
  $("zone").innerHTML = zoneOptions(ZONES[0].id);
  $("all").innerHTML = ZONES.map(listed).join("");
  phone(/android/i.test(navigator.userAgent) ? "android" : "iphone");
  fill();
  $("ready").hidden = false;
  $("zone").addEventListener("change", fill);
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-copy], [data-phone], [data-test]");
    if (b) (b.dataset.copy ? copy(b) : b.dataset.phone ? phone(b.dataset.phone) : test(b));
  });
}
start();
