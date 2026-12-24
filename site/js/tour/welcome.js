// What only the guided tour's welcome card has: the language at its top right. The rest of the card is in tour.js (modal).
import { ic } from "../../logic.js";
import { t as tx } from "../i18n.js";

// select: the one from Settings (app.js), "" if there is only one language
export const languageHtml = (select) => select && `<label class="t-lang"><span class="vh">${tx("look.language")}</span>${ic("globe")}${select}</label>`;
