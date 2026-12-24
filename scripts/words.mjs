// The English texts for tests in node: import this before anything of the site that has texts (site/js/i18n.js reads it when it starts).
import { readFileSync } from "node:fs";

globalThis.siteWords = JSON.parse(readFileSync(new URL("../site/i18n/en.json", import.meta.url), "utf8"));
