// A flag next to each language, for the eyes only: the name always stays. Own small pictures (img/flags/), because Windows shows the
// letters "GB" instead of the emoji. In a native select there can only be text: there it is the emoji, but only where it looks like a flag.
import { LANGUAGES } from "./i18n.js";

const COUNTRY = { en: "gb", de: "de", fr: "fr", it: "it", zh: "cn" };
export const flag = (language) => `<img class="flag" src="img/flags/${COUNTRY[language]}.svg" width="21" height="14" alt="" aria-hidden="true">`;

const emoji = (language) => String.fromCodePoint(...[...COUNTRY[language]].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 97));
// Written in black: a flag has colors all the same, letters don't
let colored = null;
function showsFlags() {
  if (colored != null) return colored;
  const ctx = Object.assign(document.createElement("canvas"), { width: 24, height: 24 }).getContext("2d", { willReadFrequently: true });
  ctx.font = "18px sans-serif"; ctx.textBaseline = "top"; ctx.fillStyle = "#000"; ctx.fillText(emoji("de"), 0, 2);
  const { data } = ctx.getImageData(0, 0, 24, 24);
  return colored = data.some((red, i) => i % 4 === 0 && data[i + 3] > 200 && red - data[i + 2] > 80);
}
// A select of these languages. Where the emoji can't be used the flag stands in front of the one that is chosen
export function flagSelect(languages, chosen, arrow) {
  const all = showsFlags(), option = (k) => `<option value="${k}" aria-label="${LANGUAGES[k]}"${k === chosen ? " selected" : ""}>${all ? `${emoji(k)} ` : ""}${LANGUAGES[k]}</option>`;
  return `<span class="psel lsel">${all ? "" : flag(chosen)}<select data-set="lang" data-k="lang">${languages.map(option).join("")}</select>${arrow}</span>`;
}
