// The study buddy's zones (zones.js) in words, and as the choices of a menu.
import { campusOf, esc } from "../../logic.js";
import { ZONES } from "../../zones.js";

export const zoneOf = (id) => ZONES.find((z) => z.id === id) ?? null;
export const campusOfZone = (z) => campusOf(z.buildings[0]);
export const zoneText = (z) => z.name.replace(/, ([^,]+)$/, " or $1"); // "HG or MM": which of them isn't known
export const timeOf = (ms) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

export function zoneOptions(chosen) {
  const option = (z) => `<option value="${z.id}"${z.id === chosen ? " selected" : ""}>${esc(z.name)}</option>`;
  const campuses = [...new Set(ZONES.map(campusOfZone))];
  return campuses.map((c) => `<optgroup label="${esc(c)}">${ZONES.filter((z) => campusOfZone(z) === c).map(option).join("")}</optgroup>`).join("");
}
