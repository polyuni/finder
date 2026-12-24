// Starts the site once the texts of its language are there (i18n.js): app.js uses them from its first line on.
import { fillPage, wordsReady } from "./i18n.js";

wordsReady().then(() => globalThis.testStart /* test mode, js/test/begin.js */).then(() => { fillPage(); return import("../app.js"); });
