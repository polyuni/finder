# Task 8, languages: how it is done, and how to go on

State: only prepared, no text has been moved yet. Task 7 comes first (the owner's order), then `night2-7-dayplan` is merged into `night2-8-languages`, and this goes on.
Order: all texts into the English file, then German, Chinese, French, Italian. A language that isn't complete stays hidden in the switch. One agent at a time.

## Decided
- `site/js/i18n.js`: `t("section.key", { name: value })`, texts with one and many (`{"one": "{n} place", "other": "{n} places"}`, chosen with Intl.PluralRules by `n`), numbers, dates and times in the language (`en-GB`, `de-CH`, `fr-CH`, `it-CH`, `zh-CN`). A missing text falls back to English, one by one.
- `site/i18n/<lang>.json`: sections with texts in them. English too: the code has no texts left. Only one file is loaded, English as well only for a language that isn't complete.
- The file has to be there before the first line of `app.js` runs, because many tables of texts are made when a module starts. No top-level `await` (Safari has bugs with it): a small script in the head of `index.html` picks the language and asks for the file at once, `site/js/start.js` waits for it and then loads `app.js`.
- The language: what was chosen in Settings (localStorage `lang`), else the first of the browser's languages that is complete, else English. Changing it loads the page again.
- Fixed texts in `index.html` get `data-t="section.key"`. Until the file is there, the page of another language is hidden, so that no English flashes up. The privacy page has a file of its own per language, loaded only there.
- Not translated: names of places, courses, people and dishes, the free text of closures, test mode, the owner's pages (`site/admin/`).
- Node tests that import modules with texts need the English file first: a small `scripts/words.mjs`, imported at the top.
- `update.yml` stamps the address of the language file, `sw.js` keeps only the one in use (`cacheFirst` already does that).

## Tools (docs/night2/tools/, only for this task: delete them at the end)
- `lex.mjs`: finds strings, templates and comments in our JavaScript.
- `list.mjs FILE [from] [to]`: every text somebody could read in a file, with its lines. About 870 in `app.js`, 140 in `mensa.js`, 120 in `trends.js`, 80 in `logic.js`, 70 in `tour.js`, 60 in `trucks.js`.
- `snap.mjs SITEFOLDER OUT.json [lang] [only]`: opens every page, popup, sheet and menu, on a phone and a desktop, at four fixed times, and writes down every text. Run it on the site of `night2-7-dayplan` and on this branch: the English texts must be the same. Later with a made-up language, to find texts that are still in the code. (Written, not run to its end yet.)
