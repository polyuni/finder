// What only the guided tour's welcome card has: the language at its top right, and the box about Reduce Motion. The rest of the
// card is in tour.js (modal), which also does what is pressed here. The look: tour.css.
import { ic } from "../../logic.js";
import { t as tx, texts } from "../i18n.js";
import { deviceKind } from "./motion.js";

// select: the one from Settings (app.js), "" if there is only one language
export const languageHtml = (select) => select && `<label class="t-lang"><span class="vh">${tx("look.language")}</span>${ic("globe")}${select}</label>`;

// How Reduce Motion is switched off on this device: numbered steps, or one sentence if we don't know the device
function wayHtml() {
  const kind = deviceKind(); if (kind === "unknown") return `<p>${tx("tour.motion.unknown")}</p>`;
  const steps = Object.values(texts(`tour.motion.${kind}`)).map((step) => `<li>${step}</li>`).join("");
  return `<ol>${steps}</ol>${kind === "ios" ? `<small>${tx("tour.motion.iosMore")}</small>` : ""}`;
}
// isOn: Reduce Motion is on. It was on and is off now: the same box says so. all: the switch "All animations"
export function boxHtml(isOn, all) {
  if (!isOn) return `<p>${tx("tour.motion.off")}</p>`;
  return `<h3>${tx("tour.motion.on")}</h3><p>${tx("tour.motion.text")}</p>
    <label class="t-all"><span class="st"><b>${tx("tour.motion.all")}</b><small>${tx("tour.motion.allText")}</small></span><input type="checkbox" role="switch" class="switch"${all ? " checked" : ""}></label>
    <button type="button" class="t-how" data-a="how" aria-expanded="false" aria-controls="tour-how">${tx("tour.motion.how")}${ic("down")}</button><div id="tour-how" hidden>${wayHtml()}</div>`;
}
