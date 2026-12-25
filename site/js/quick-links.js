// "Quick links": the pages of ETH and UZH that students open all the time, on the start page and in Settings. Only names and plain icons.
// The addresses are the ones the universities name on their own pages (looked up in December 2026):
//   ETH: ethz.ch/students (myStudies), ethz.ch/applications/teaching (Moodle, course catalogue), library.ethz.ch, the leaflet "First steps for students" (webmail)
//   UZH: students.uzh.ch (module booking), lms.uzh.ch, int.uzh.ch (course catalogue), zb.uzh.ch (library search), webmail.uzh.ch, which sends everybody to Outlook
import { lang, t } from "./i18n.js";
import { ic } from "../logic.js";

const own = lang === "de" ? "de" : "en"; // their pages are in German and English
const ASVZ = ["ASVZ", "ball", "https://www.asvz.ch/"], OUTLOOK = "https://outlook.office.com/";
export const LINKS = {
  eth: [
    ["myStudies", "book", `https://www.lehrbetrieb.ethz.ch/myStudies/loginPre.do?lang=${own}`],
    ["Moodle", "screen", "https://moodle-app2.let.ethz.ch/"],
    [t("links.catalogue"), "list", `https://www.vvz.ethz.ch/Vorlesungsverzeichnis/sucheLehrangebotPre.view?lang=${own}`],
    [t("links.library"), "find", "https://eth.swisscovery.ch/discovery/search?vid=41SLSP_ETH:ETH"],
    [t("links.webmail"), "mail", OUTLOOK],
    ASVZ,
  ],
  uzh: [
    [t("links.booking"), "book", `https://www.students.uzh.ch/${own}/booking.html`],
    ["OLAT", "screen", "https://lms.uzh.ch/"],
    [t("links.catalogue"), "list", "https://courses.uzh.ch/"],
    [t("links.library"), "find", "https://uzb.swisscovery.slsp.ch/"],
    [t("links.webmail"), "mail", OUTLOOK],
    ASVZ,
  ],
};

const tile = ([name, icon, href]) => `<li><a href="${href}" target="_blank" rel="noopener">${ic(icon)}<span>${name}</span></a></li>`;
// uni: "eth", "uzh" or "" for both, as it is chosen in Settings
export const quickLinks = (uni) => (uni ? [uni] : ["eth", "uzh"]).map((u) => `<div class="qlg">${uni ? "" : `<small class="cap">${u.toUpperCase()}</small>`}<ul class="ql" aria-label="${u.toUpperCase()}">${LINKS[u].map(tile).join("")}</ul></div>`).join("");
// On the start page, until somebody closes it
export const quickSection = (uni) => `<section class="qls" aria-label="${t("links.title")}"><div class="head sec0"><h2>${t("links.title")}</h2><button class="qlx" type="button" data-act="quickhide" aria-label="${t("links.hide")}">${ic("x")}</button></div>${quickLinks(uni)}</section>`;
