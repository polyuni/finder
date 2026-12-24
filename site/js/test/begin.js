// Test mode on index.html: its parts use the site's texts, so they come once the file of the language is there (site/js/i18n.js). site/js/start.js
// waits for them, because the fakes have to be in place before app.js. The other pages load boot.js at once.
import { wordsReady } from "../i18n.js";

globalThis.testStart = wordsReady().then(() => import(`./boot.js${new URL(import.meta.url).search}`));
