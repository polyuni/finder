# Night of 23 to 24 December 2026

All 8 tasks of [the plan](NIGHT-PLAN-2.md) are built. Every pull request has passed all tests.

## 1. Merge

Tasks 1 to 7 are merged already: 65, 66, 68, 69, 70, 71, 72. One is left:

- [73](https://github.com/polyuni/finder/pull/73) **Languages:** German, French, Italian and Chinese beside English. It also has this summary, and a fix for the publishing step (files with a digit in their name got no version).

Afterwards look at the published site once: from the machine I worked on it can't be reached, so I have only seen a local copy built with the same steps.

## 2. Deploy steps, all in one place (Cloudflare)

Do them once, with the files from after the merge of 73. The site works without them too: what needs the Worker stays hidden.

1. Storage & Databases > D1 > Create database, name `polyuni` (skip it if you have made it already).
2. The database > Console: paste all of `sync/schema.sql`, Execute. It can be done again at any time, nothing is lost.
3. Workers & Pages > polyuni-sync > Settings > Bindings > Add > D1 database: variable `DB`, database `polyuni`. `FAVS` stays.
4. The same Worker > Edit code: replace everything with `sync/worker.js`, Deploy.
5. Make a key for the dashboard ([4/8](#48-owner-dashboard), step 2) and save it: Settings > Variables and Secrets > Add, type **Secret**, name `ADMIN_KEY`.
6. Settings > Trigger Events > Add > Cron Trigger: `*/10 * * * *`.
7. Settings > Observability: Workers Logs stay off.

How to see that it works: "Check that it works" in 2/8, 3/8 and 4/8 below. The login is on in the code, with Resend. It shows once the Worker is ready for it: the steps are in [5/8](#58-email-code-login).

## 3. Check yourself first

- **iPhone:** the full tour once, and the map. I had no iPhone, no Safari and no real graphics card.
- **Your timetable:** open your file, choose your exercise times, look at one normal week. Then the day plan for a day of it.
- **Your languages:** read a few pages. Two readers corrected my texts, but no native speaker has seen them.
- **The dashboard:** `admin/dashboard.html?demo=1` shows it with invented numbers, before any deploy step.
- **Login and all special cases:** `?test=1` at the end of the address, then choose in the panel.

## 4. Decisions only you can make

- **Photos from ETH in this public repo:** the English pictures of the iPhone tour contain some. Without them: `node scripts/render_tour.mjs en --no-photos`, then commit `site/img/tour`. The other languages have none.
- **Name and contact:** the site only offers the form. The Swiss data protection act may ask for a name and an address ([3/8](#38-feedback)).
- **Counting visits:** without asking first, because nothing in it points to a person. If you would rather ask, tell me.
- **Before release:** test mode, `noindex` and `robots.txt` are still as they were. I didn't touch them.

## 5. Texts I'm not sure about

The names of the buttons on iPhone and Android, some rare allergens, the kinds of lessons and the word for "quiet": the table is in [8/8](#88-languages). The privacy page in the other languages is only a translation of the English one.

## 6. Not finished, not tested

- Nothing of the plan is left out. `dashboard_layout.png` never arrived, so the tiles of the dashboard follow your text.
- Not tested anywhere: the real Worker with its database, secrets and cron trigger; real emails; Safari itself and real phones; a screen reader; a real week of the semester with menus and bookings (the data ends in the holidays).
- Your real timetable was only read on the machine I worked on. No course, lecturer or number of it is in the repo, the tests or the pictures.

Each task has its own part below, with details, limits and assumptions.


## 1/8: Tour and phone map

**New**
- The tour always shows the same Wednesday at 11:00, with a full menu, also on a holiday or at night. Afterwards everything is as it was.
- iPhone: the tour runs on pictures of the pages, made by `node scripts/render_tour.mjs en`. Run it again after a design change (README, "Guided tour").
- Desktop and Android: the real pages, but only transform and opacity move, pages fade, and the map is built while the welcome card is read.
- Map on phones: fewer pixels (1.5 instead of 2 per point), half the shadow map, at most 60 pictures a second, nothing drawn while nothing moves.

**Please check**
- On a real iPhone: the full tour once, mainly steps 4 to 6, and the start (the welcome card has to come from below).
- The map on a phone: is the slightly softer look fine?
- The tour's pictures contain photos of rooms and dishes from ETH's servers, and they are in this public repo. If you don't want that: `node scripts/render_tour.mjs en --no-photos`, then commit `site/img/tour`.

**Frame times**

Median / 95 % / worst frame in ms, measured in Chromium with a slower processor (phone 4 times, desktop 2 times). There is no graphics card here: the map's drawing is counted, not carried out.

| | Before | After | Frames over 50 ms | Layouts | Map draws |
|---|---|---|---|---|---|
| Phone, step 4 | 16.7 / 16.8 / 183 | 16.7 / 33.3 / 133 | 8 → 7 | 492 → 71 | 0 → 0 |
| Phone, step 5 (map) | 49.9 / 133 / 3566 | 16.7 / 33.4 / 200 | 46 → 6 | 268 → 32 | 213 → 3 |
| Phone, step 6 | 33.4 / 83.3 / 133 | 16.7 / 49.9 / 167 | 14 → 4 | 104 → 15 | 126 → 1 |
| Phone, whole tour | 16.7 / 50 / 3566 | 16.7 / 33.4 / 783 | 76 → 28 | 1917 → 195 | 341 → 5 |
| Desktop, step 4 | 16.7 / 33.3 / 117 | 16.7 / 16.8 / 83.4 | 1 → 2 | 616 → 70 | 0 → 0 |
| Desktop, step 5 (map) | 16.7 / 50 / 2333 | 16.7 / 33.3 / 183 | 15 → 4 | 395 → 36 | 430 → 98 |
| Desktop, step 6 | 33.3 / 33.4 / 50.1 | 16.7 / 33.4 / 50 | 2 → 0 | 187 → 23 | 226 → 50 |
| Desktop, whole tour | 16.7 / 33.4 / 2333 | 16.7 / 16.8 / 617 | 20 → 8 | 2243 → 218 | 658 → 148 |

- iPhone, pictures: 16.7 / 50 / 250 for the whole tour, the map isn't drawn at all.
- Phone map: 1.32 → 0.74 million pixels, shadow map 4096 → 2048, at most 703,000 instead of 1,549,000 triangles per picture in the tour.
- One long frame is left (620 to 780 ms here): the ground of the map is painted in one piece while the figure stands still, and somebody taps in the middle of it. A graphics card should do that much faster; not measured.
- All steps: [night2/measure-1.md](night2/measure-1.md).

**Not tested:** real phones, a real graphics card, Safari itself. The tour ran in WebKitGTK, the same engine on Linux: all steps, six phone sizes. No deploy steps.

**Left as it is** (all 17 findings of the review: [night2/review-1.md](night2/review-1.md))
- On a desktop 1024 px wide some words in the open building of the map's list are cut off ("Free se…"). It was so before.
- The limit of 60 pictures a second is uneven on a 90 Hz phone. 60 and 120 Hz are even.
- Who presses Skip on an iPhone has loaded the 1.4 MB of pictures anyway: they have to be ready before the start.

## 2/8: Place ratings and reports

New: study places can be rated with 1 to 5 stars (popup, average on the card). "Report" in the popup of study places and classrooms: closed, full, no Wi-Fi, no power, too noisy, something else, for classrooms "Room was locked". From 2 people on others see "3 people reported: closed today", until midnight. It changes nothing else on the site. All of it stays hidden until you have done these steps.

**Deploy steps** (Cloudflare dashboard; the site and the Worker may be updated in any order)
1. Storage & Databases > D1 SQL database > Create database. Name: `polyuni`. Location: Automatic. Create.
2. Open the database, tab Console. Paste everything from `sync/schema.sql`, Execute. The tab Tables must then list `day_counts`, `place_votes`, `place_totals`, `place_reports`, `place_report_totals`.
3. Workers & Pages > polyuni-sync > Settings > Bindings > Add > D1 database. Variable name: `DB` (capital letters), database: `polyuni`. Deploy. Leave `FAVS` as it is.
4. The same Worker > Edit code: replace everything with `sync/worker.js`, Deploy.
5. Settings > Observability: Workers Logs stay off.

**Check that it works**
- Open the site, then a study place: "Rate this place" is there. Give it stars, reload: "4.0 on average, 1 rating".
- Report "Too noisy" for the same place in two browsers (or one private window): "2 people reported: too noisy today" shows after a reload. "Take it back" in both.
- Nothing shows? On the site press F12, Console, and paste: `fetch("https://polyuni-sync.lolhalolha131.workers.dev/ratings").then((r) => r.json()).then((x) => console.log(x.features))`. `{places: true}`: it works, reload the site. `{places: false}`: the binding `DB` or the tables are missing. `undefined`: the old code is still deployed.
- To switch it off again: delete the binding `DB`.

**Check by hand:** the look on a real phone, one rating and one report. Test mode has a menu for every state ("Place ratings and reports").

**Not tested:** the real Worker and the real D1. Everything ran against the real `worker.js` and `schema.sql`, but with a pretend KV and D1 (the SQLite of Node). No Safari.

**Assumptions**
- The newest report of a device counts, and it can be taken back until the end of the day.
- Closed or locked is also reported and shown when the site already says "Closed".
- Average and number of ratings show from the first rating on, as with the dishes; reports from 2 on.
- Not on the map and not on the Trends page. Ratings aren't part of the sync code, so each device rates for itself.
- One person with two browsers counts as two: without accounts and without keeping addresses this can't be told.

## 3/8: Feedback

New: Settings has a form for feedback, requests and problems (10 to 2,000 characters, email only if somebody wants an answer). It takes the place of the contact address: About and the privacy page link to it, and so does `#feedback` at the end of the address. Only you can read the messages. All of it stays hidden until you have done these steps.

**Deploy steps** (Cloudflare dashboard)
- The steps of 2/8 aren't done yet: do them with the files of this branch or a later one, and you are finished. The database then has one table more, `feedback`.
- They are done: (1) Storage & Databases > D1 > `polyuni` > Console: paste all of `sync/schema.sql` again, Execute. What is there stays. The tab Tables must list `feedback`. (2) Workers & Pages > polyuni-sync > Edit code: replace everything with `sync/worker.js`, Deploy.

**Check that it works:** open the site, Settings, Feedback, write a message. It must be in the Console (next point). The line for the browser's console from 2/8 must say `places`, `feedback` and `hits`: `true` (`login: false` is right).

**Read the messages** on the [dashboard](#48-owner-dashboard), or in D1 > `polyuni` > Console, one line at a time.
- New ones, the newest first: `SELECT id, day, kind, text, email, page, device FROM feedback WHERE state = 'new' ORDER BY id DESC LIMIT 50;`
- Done with number 12: `UPDATE feedback SET state = 'done' WHERE id = 12;`
- Delete number 12: `DELETE FROM feedback WHERE id = 12;`
- Delete everything from one person: `DELETE FROM feedback WHERE email = 'kim@example.ch';`
- Somebody wants a sync code deleted: KV, namespace of `FAVS`, delete `favs:<code>` and `hist:<code>`. Then delete the message, because the code is in it.

Nobody is told when a message comes: look now and then. Treat every text and link in a message as written by a stranger.

**Your decision, before release:** the site gives no name and no address, only the form. The law may ask for more: the Swiss data protection act (Art. 19) wants to know who runs a site that collects personal data, and how to reach them. An email address in a message is personal data. I didn't invent anything. If you want to name somebody, it belongs under "Contact" in `site/privacy.html`.

**Check by hand:** the form on a real iPhone and Android phone with the keyboard open ("Send" must stay visible above it), and one message all the way into the Console.

**Not tested:** the real Worker and the real D1 (it ran against the real `worker.js` and `schema.sql` with a pretend KV and D1), a real phone's keyboard, a real screen reader, Safari itself. The form was tried once in WebKitGTK, the same engine on Linux: fine.

**Assumptions**
- The page somebody is on, and "phone" or "computer", are only sent if they switch that on.
- A message goes after 365 days, an email address after 180 days, with the first visit of a day.
- At most 200 messages a day from everybody together, 10 from one address in 10 minutes. After that the form says so and keeps the text.
- The same text twice on a day is one message. Whoever fills in the hidden field is told that all went well.

## 4/8: Owner dashboard

**New since December 2026: the key alone is no longer enough.** After the right key a code of 6 digits goes to hello@polystudy.ch, and only with it the dashboard opens. So the dashboard now needs the email login's setup too ([5/8](#58-email-code-login), steps 1 to 7).

New: `site/admin/dashboard.html`, only for you: visitors and views, pages, devices, errors, failed requests, uptime, age of the data, ratings, reports, and the messages from the form (answer, mark as done, delete). Nothing links to it. **Look at it now, without any setup:** `https://polyuni.github.io/finder/admin/dashboard.html?demo=1` once it is merged (invented numbers).

The site now counts its visits, and the privacy page says so. No cookies, no IP address, no browser, no number per person: only totals per day.

**Deploy steps** (Cloudflare dashboard)
1. The steps of 2/8 with the files of this branch or a later one. If they are done already: D1 > `polyuni` > Console: paste all of `sync/schema.sql` again, Execute (the tab Tables must list `hits` and `checks`), then Workers & Pages > polyuni-sync > Edit code: replace everything with `sync/worker.js`, Deploy. Counting starts now.
2. Make a key. In any browser: F12, Console, paste this line, and save the 40 characters in your password manager:
   `[...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, "0")).join("")`
3. polyuni-sync > Settings > Variables and Secrets > Add. Type: **Secret** (not Text). Name: `ADMIN_KEY`. Value: the key. Deploy.
4. polyuni-sync > Settings > Trigger Events > Add > Cron Triggers: `*/10 * * * *`. Without it "Uptime" and "Age of the data" say "Not set up".
5. Do steps 1 to 7 of [5/8](#58-email-code-login), if they aren't done: without `LOGIN_SECRET`, the mail service and the tables the dashboard stays closed and says what is missing.
6. Open `https://polyuni.github.io/finder/admin/dashboard.html`, type the key, then the code from the mail (it goes on by itself after the 6th digit). Leave the page open while you look at your mail: after loading it again you need a new code. Tick "Stay signed in on this device for 30 days" only on your own device.

**If the dashboard ran before the codes came:** paste the newest `sync/worker.js` (Edit code, Deploy) right after the merge. The tables stay as they are. **Until then nothing is safer:** the page says that the Worker is too old, but the old Worker itself still answers to the key alone. You have to sign in again, and a key that a browser had saved is deleted when the page opens.

**Codes:** 3 a day, one a minute, each works once, for 10 minutes, with 5 tries. No more today and you need to get in: set a new `ADMIN_KEY`, that starts the count again. **A code that you didn't ask for** means that somebody has your key: change it at once.

**Change the key:** steps 2 and 3 again with the same name. The old one stops working at once, and every login on the dashboard ends. **Switch the page off:** delete the secret. **Stop counting:** in the D1 Console `DROP TABLE hits;`

**Check that it works**
- The line for the browser's console from 2/8 says `places`, `feedback` and `hits`: `true` (`login: false` is right).
- Open the site on your phone, two pages, go to another app. Reload the dashboard: 1 visitor, 2 views.
- After 10 minutes Uptime shows 100%. Every run is listed at Cloudflare too: the Worker > Settings > Trigger Events > the trigger.
- Write a message in the form, mark it as done, delete it.
- Type the key: the mail must arrive, and not in the spam folder. Sign out, load the page again: it must ask for the key.
- Your own visits count too. Settings, About, "Count my visits" switches them off per device.

**What the free plan carries:** 100,000 rows written a day. The first visit of a day with two pages writes 4 rows, a later visit with one page 2. The counting may use 60,000, that is about 15,000 first visits with two pages a day, or 30,000 later ones. Above that the counting stops until midnight (the dashboard says so), and the site, ratings, reports, messages and sync go on. The check every 10 minutes writes about 150 rows a day. KV isn't used, except to read the dishes' ratings.

**The later server** takes the same bundles at `/api/hit`: views, first visits with the kind of device, errors, failed files (`api/stats.py`, README "Stats"). Not taken over there: uptime, ratings, reports and messages, they stay with the Worker.

**Your decision:** visits are counted without asking, because nothing in it points to a person. The site keeps the day of the last visit on the device for it. If you would rather ask first, tell me; it is off for everybody whose browser sends "Do Not Track" or "Global Privacy Control".

**Not tested:** a real mail with a code for the dashboard, the real Worker, D1, secret and cron trigger (it ran against the real `worker.js` and `schema.sql` with a pretend KV and D1). The names in Cloudflare's menus are from memory. Safari itself and real phones: on an iPhone, check that the visit from "Check that it works" arrives. The dashboard with the invented numbers was looked at once in WebKitGTK, the same engine on Linux: fine. A real screen reader.

**Assumptions**
- The picture of the layout didn't arrive, so the tiles are arranged after the text of the plan.
- Top 5: the most rated study places, because all pages have their own bars already.
- The change in % compares full days, without today, and only once the time before was counted too.
- An error or a failed file counts once per visit. Dish ratings are counted per day from now on, for the tile "Ratings".

## 5/8: Email code login

Log in with an email address and a code of 6 digits, no password, in Settings under Sync. The account only knows a sync code, so sync codes work as before. The Worker keeps no email address, only a hash that is made with a secret. **Look at it now:** `?test=1` at the end of the address, then in the panel "Email login": every state, with pretend answers.

**It is switched on in the code,** with Resend as the mail service, for https://polystudy.ch. Nobody sees anything of it until the Worker says `login: true`: that needs the steps below.

**To make the Worker ready**
1. Resend > Domains: add `polystudy.ch`, put the entries it shows into the DNS of the domain, wait until it says verified. Leave the tracking of opens and clicks off. This is the step that takes time.
2. Resend > API keys: make one that may only send, and save it in your password manager.
3. Already done in the code: the sender `mail` in `SENDERS`, `"login-code": 97`, Resend on the privacy page, `LOGIN = true`.
4. Cloudflare > D1 > `polyuni` > Console: paste all of `sync/schema.sql`, Execute. The tab Tables must list `login_codes`, `login_accounts`, `login_sessions`.
5. Make a secret. In any browser: F12, Console, paste this line, and save the 64 characters in your password manager:
   `[...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("")`
6. polyuni-sync > Settings > Variables and Secrets > Add: type **Secret**, name `LOGIN_SECRET`, the 64 characters. Type **Secret**, name `MAIL_KEY`, the key from step 2. Type **Text**, `MAIL_FROM`, value `hello@polystudy.ch`. Type **Text**, `LOGIN_SENDER`, value `mail`. **Never change `LOGIN_SECRET` later:** nobody would find their account any more.
7. The same Worker > Edit code: replace everything with your `sync/worker.js`, Deploy. Settings > Observability: Workers Logs stay off.
8. The line for the browser's console from 2/8 must now say `login: true`. (It doesn't check the key of Resend: only step 9 does.) `false`: the secret has less than 32 characters, `LOGIN_SENDER` isn't `mail`, or a table is missing.
9. Try it with two devices: log in, save a place, see it on the other one, "Log out everywhere", "Delete my account".

**To switch it off again:** `LOGIN = false` and publish. Or at once: delete the variable `LOGIN_SENDER`. Devices go on with their sync codes.

**What somebody could still do** (details in the README): have up to 5 mails a day sent to somebody else's address, or use up the 97 codes of a day, so that nobody can log in anew until midnight. More would need a captcha, and that is an outside service. A lost phone that isn't locked also gets new codes in its mail app.

**Check by hand, once the Worker is ready:** whether the mail arrives and isn't in the spam folder; whether an iPhone and an Android phone offer the code above the keyboard; the app on the home screen: go to the mail app and back, the field for the code must still be there.

**Not tested:** any real mail (Resend was only pretended), the real Worker, D1 and KV (it ran against the real `worker.js` and `schema.sql` with pretend ones), Safari itself, real phones, a real screen reader. In WebKitGTK, the same engine on Linux, it was tried once with the pretend answers of test mode: fine.

**Assumptions**
- "Log out" also stops the sync on this device; the favorites stay on it. "Log out everywhere" also changes the sync code, otherwise a lost device would go on syncing.
- A login ends after 12 months, also if it is used every day. The device then goes on with its sync code.
- The email address isn't shown after logging in, because it isn't kept anywhere.
- A sync code that was deleted this way stays blocked for 13 months. This is the only change for people who don't log in.
- The mail is in English and in `sync/worker.js` (`MAIL`), not with the site's texts.

## 6/8: Timetable (hidden under Settings)

New: Settings, Timetable, "Your timetable" (or `#timetable` at the end of the address). Open your .ics file, tick your exercise times, done. Week on a computer, one day at a time on a phone (swipe, or tap a day), or a list. Tap a lesson for its room on the map, its course page, and to change it: room, first and last day, color, hide. Courses can be added by hand. "Open a newer file" keeps your choices and says what changed.

**Nothing of it leaves your browser**: not with the sync code, not in a message, not in the counted visits (the page itself isn't counted), not in an error. On another device you open the file again. **No deploy steps.**

**Look at it now**, without your file: `?test=1`, then in the panel under "Timetable": an invented one before, in and after the semester, a newer file, a broken one, one that wants to do harm.

**Tried with your real file, only locally:** 301 lessons, 24 weekly slots, 146 lessons without a room, first on 22 February, last on 4 June 2027, the week of 29 March free, some slots only for a part of the semester. All as you wrote, and the week looks like ETH’s own.

**Check by hand**
- Your own file on your phone: "Choose a file" must offer it in the Files app, also when it came by mail. Swiping from day to day.
- Your exercise times: several are in the file twice at the same time, with and without a room. Tick the one that is yours.

**Not tested:** Safari and real phones, a real screen reader, a newer file from ETH (only an invented one). In WebKitGTK, the same engine on Linux, the page and its popups were looked at once: fine.

**Assumptions**
- Practicals that are offered at several times are asked for together with the exercises.
- "From" and "Until" can only leave out lessons of the file, not add some. A course made by hand goes on through holidays.
- A new exercise time in a newer file is shown until you say otherwise: rather one too many than one missed.
- A room that you typed goes when a newer file has a room for that lesson.
- Times are always Zurich time, "now" is the time of your device.

## 7/8: Day plan (second page under Settings)

New: Settings, Day plan, "Your day" (or `#dayplan`). It uses the lessons you kept in the [timetable](#68-timetable-hidden-under-settings). The day from top to bottom: lesson, a study place near the next or last room, lunch, the way, the next lesson, each with the time to leave. Under a suggestion are one or two others, a tap takes one of them. A tap on a name opens its popup for that time, "Show on the map" the map. Arrows go to the day before and after with lessons, "Choose a day" to any other. **No deploy steps, nothing leaves your browser.**

**Look at it now**, without your file: `?test=1`, then in the panel "Day plan": a day with time between, short breaks, two campuses, missing rooms, no menus, a closed day, a day far away.

**Tried with your real file, only locally:** all 62 days with lessons have a plan, without an error. Many of your lessons have no room yet: the plan asks for each of them once, and "I don't know" is remembered too.

**Check by hand, in the semester**
- Do the suggestions make sense on a normal day? The numbers behind them (how much a minute of walking weighs, 45 minutes for lunch, 30 at least at a table) are at the top of `site/js/dayplan/plan.js`.
- The time between the campuses: 30 minutes from Zentrum to Hönggerberg (ETH says about 15 for its shuttle, 10 for the stop and waiting, 5 to spare). For Irchel and Oerlikon I estimated, nobody confirms it: `RIDES` in the same file.

**Not tested:** Safari, real phones, a screen reader, a real week in the semester (the data here ends in the holidays: menus, bookings and levels were invented for the tests).

**Assumptions**
- Lunch is planned between 11:00 and 14:30, once a day. Before the first lesson nothing is suggested, after the last one a place to stay on.
- Two minutes late on foot is no warning. ETH's quarter of an hour isn't added: the plan counts with the times in your file.
- How full it is right now only counts for somebody who gets there now; otherwise it is the forecast, and says so.
- Which suggestion you picked is forgotten when you leave the page.

## 8/8: Languages

New: the site speaks English, German, French, Italian and simplified Chinese. The browser's language decides at first; Settings, Appearance and the ⋮ menu have a switch. Every text is in `site/i18n/`, about 1,370 per language, and 134 more for the privacy page. How to change a text: README, "Languages". **No deploy steps.**

**Not translated, on purpose:** names of places, courses, people and dishes, what food trucks and closures say in their own words ("Quiet floors P1–P3"), test mode, your dashboard, the emails of the login.

**Please check**
- Read a few pages in your own language. I wrote the texts, and two more readers (also Claude) went through every one of them and corrected about 260. No native speaker has seen them yet.
- The privacy page in the other languages: only a translation of the English one, no lawyer has seen it.
- Which word stands for what: [LANGUAGES.md](LANGUAGES.md). Change a word there and tell me, and it changes everywhere.

**Texts I'm not sure about**

| Where | German | French | Italian | Chinese |
|---|---|---|---|---|
| Names of the buttons on an iPhone ("Add app to phone"). Only the German and the Chinese name of the first could be confirmed | Zum Home-Bildschirm, Mehr anzeigen | Sur l’écran d’accueil, Afficher plus | Aggiungi alla schermata Home, Mostra altro | 添加到主屏幕, 查看更多 |
| The same in Chrome on Android; Google changes them often | Zum Startbildschirm hinzufügen | Ajouter à l’écran d’accueil | Aggiungi a schermata Home | 添加到主屏幕 |
| Study places | Lernplätze | Places de travail | Posti studio | 自习地点 |
| "Quiet" in Trends means "not full" | ruhig | calme | tranquillo | 不挤 |
| Lecture hall | Hörsaal | Auditoire | Auditorio | 阶梯教室 |
| Kinds of lessons (ETH's letters) | Repetitorium (R) | Répétitoire (R), Travail de diplôme (D) | Laboratorio (P), Colloquium (K), Lavoro di diploma (D) | 讲座课 (V), 讲座与习题 (G) |
| Lernphase | Lernphase | Révisions | Fase di studio | 复习周 |
| Rare allergens: please have somebody check them who needs them | Grünkern | Amidonnier, Engrain, Épeautre vert | Farro dicocco, Farro monococco, Spelta verde | 斯佩尔特小麦, 羽扇豆, 芥末 (also the word for wasabi) |
| E-scooter | E-Trottinett | Trottinette électrique | Monopattino elettrico | 电动滑板车 |
| Lunch and dinner in French: "midi" and "soir", because "dîner" means something else in Switzerland and in France | | Repas de midi, Repas du soir | | |
| Names of mensas in a sentence, without an article | | Seulement à Polyterrasse | Solo a Polyterrasse | |
| Only the masculine form fits the button | | Étudiants, Enseignant, Connecté | Studenti, Docente | |
| Certainty of a forecast; counter of a mensa | Sicherheit 80%; am Buffet | | | |

**Tested**
- German and Chinese: every page, popup, filter, error message and empty state, settings, the form, timetable, day plan and the whole tour, at 320 px, 390 px and on a desktop, in light and dark. A test looks for English that is left and for words that don't fit; I looked at the pictures.
- French and Italian: all pages, popups and settings on a phone and a desktop.
- All: no key missing or too much, the same values in every text, the switch works and is remembered.
- English: all texts of 1,574 states compared with before. Two things differ, both on purpose: the menu has the row "Language", and the allergens of a dish are in English ("Eggs" instead of "Ei").

- All tests of the site pass. One check of test mode ("Day plan = short: not kept") failed once and passed in the four runs after it; I didn't find out why. It concerns only the test panel.

**Loading speed**, the list of study places on a slow phone (4 Mbit/s, a processor four times slower, middle of 9 loads): before 2.03 s, now 2.15 s in English, 2.15 to 2.28 s in the other languages. The first words come after 0.73 s instead of 0.64 s; in the other languages after 1.1 to 1.2 s, because the page waits for its texts instead of showing English first. A visitor loads one language file, 18 to 20 KB.

**Not tested:** Safari with another language than English (only the tour's engine is the same), a screen reader reading them out, real phones set to these languages.

**Assumptions**
- French says "tu", as you asked later. The privacy page too.
- Somebody with a browser in traditional Chinese gets simplified Chinese, not English.
- Times stay "14:00" and percent "80%" in all languages, as in Switzerland.
- The allergens of a dish are now shown in the language of the site, in English too ("Eggs" instead of "Ei"). A name the site doesn't know stays as in the menu.
- The tour's pictures for iPhones in the four new languages are made without the photos of ETH's servers: the safer choice until you have decided about them (1/8). With photos: `node scripts/render_tour.mjs de`, then `fr`, `it` and `zh`.
- Changing the language loads the page again.
- A reader wanted Italian "Andamento", I kept "Trend" on the small tile of the map: the longer word is cut off there.

**Found on the way and fixed:** without the file of the buildings the day plan showed nonsense walking times ("146250000 min"); now it says that it doesn't know where the room is. Words left out of the mensa menus can also be separated with Chinese commas.

# Tour: walking speed, language, Reduce Motion

Branch `tour-motion-language`. "Continue" means: read this list and go on with the next step.

**1. Finished: everything.** Pull request: [74](https://github.com/polyuni/finder/pull/74), not merged.
- He walks faster in the two map steps, on desktops only.
- The language can be changed on the welcome card.
- With Reduce Motion a real tour runs, not a slideshow. The welcome card says that it is on and how to turn it off.
- Each part works in all five languages, on pictures (iPhone) and on the real pages.
- All tests pass: 3,873 checks of the tour, and languages, test mode, timetable, tour pictures and logic. `main` had nothing new.
- Open: nothing of the plan. Next step: you try it (4.), then merge.

**2. What changed, and where you can tune it**
- `site/tour.js`, at the top. `walkSpeedMap: 900` in `V` is the new walking speed. All values of the Reduce Motion tour are in `LESS`, right below it. No old value has changed.
- `site/js/tour/motion.js` decides which tour runs. `site/js/tour/welcome.js` has the language and the box.
- I compared the normal tour with the old one, movement by movement (1,299 of them). It is the same on phones and iPhones. On desktops only the walks in the map steps are different.
- The timetable now follows Animations, too, when it was set by hand.
- Scripts run the steps at once with `globalThis.tourAtOnce = true`.
- Pictures: [docs/tour-motion](tour-motion).

**3. Assumptions**
- Where he walks faster, his steps get longer, not quicker (75 px instead of 58). So it still looks like walking.
- After a change of the language the card is there at once, without coming in again.
- Step 1 with Reduce Motion: the page fades out and in at the new place. A true crossfade would need a copy of the live page.
- The high five with Reduce Motion: he comes in as big as the figure on the map, so nothing has to grow. Then he waits 0.7 s, so that you see the other one wave.
- Step 4 with Reduce Motion: he hops on the right end of "Beef", so that he can get off it in one short hop.
- The switch "All animations" also makes the map move as in the normal tour, only during the tour.
- The box says "«Bewegung reduzieren» ist eingeschaltet" also on Android and Windows, where the setting has another name.

**Settings paths**
- Checked on the official help pages of Apple, Google and Microsoft, in all five languages. For that I added these three sites to the allowed hosts of this environment, after your OK.
- In Chinese the newest iPhones and Macs say 无障碍, older ones 辅助功能. In French older iPhones say "Animation". The texts name both.
- Not checked: the older names on Macs in German ("Anzeige"), and how Android makers other than Google call their switch. The Android text says it in general words.

**4. Try this**
- iPhone, Safari: the full tour with Reduce Motion off. It should be as before.
- iPhone, Reduce Motion on: the box, "How to turn it off", do it, come back. Does the box change by itself? Then the tour with the switch on, and with it off.
- iPhone, app on the home screen: change the language on the welcome card. Does the card come back? Are the pictures in the new language?
- iPhone, airplane mode: change the language. The message must be over the card.
- iPhone SE or another small one: open "How to turn it off" and scroll the card with a finger.
- Computer: the quick tour. Is 900 right for the walk to the map and to the other figure?
- Computer: Reduce Motion on (Windows: Animation effects off), then the full tour, mainly step 5.

**5. Not tested**
- A real iPhone, iPad, Android phone, Mac or Windows computer, and Safari itself. All tests ran in Chromium; `test_tour_webkit_browser.mjs` needs WebKit, which isn't on this machine.
- A real screen reader, and the iPhone's own list of languages that opens from the select.
- No native speaker has read the new texts.

# Open points

What is left from the night of 22 to 23 December 2026 (pull requests 41 to 51, all merged). Finished parts are deleted here; they are in the pull requests.

## Your to-dos

**Soon**
1. GitHub, Settings > Actions > General > Workflow permissions: tick "Allow GitHub Actions to create and approve pull requests". Otherwise the closure form only gives you a link.
2. GitHub > Settings > Emails: turn on "Keep my email addresses private". Merges made on the website carry your private address.
3. If there is a job for the closure drafts at cron-job.org, delete it. Holidays come by themselves with the data update.
4. Try the full tour once on an iPhone and an Android phone, mainly steps 4 and 5.
5. If the map stands still for you, "Reduce motion" is on in that device: Settings, Map, Animations turns it back on.

**By a date**
- 17 January 2027: the ZB's longer hours seem to end that day. Look at its page, then at `scripts/fetch_uzh_live.py`.
- 25 January 2027: the exam session starts. Open the pages named in `scripts/exam_hours.txt` and add the hours that are confirmed by then.
- December 2027: add the 2028 periods to `scripts/periods.txt`.

**Before release**
- Who runs the site, and how to reach them: the placeholder for a contact address in `site/privacy.html` is gone, the form for messages is there instead. Decide if that is enough ([3/8: Feedback](#38-feedback)).
- Test mode, `noindex` and the robots block out: steps 14 to 16 in [MOVE.md](MOVE.md).
- Only if you want the study buddy: [the steps below](#study-buddy-switched-off).

## Not tested

- Real phones, the real Cloudflare Worker, a real server, a real screen reader.
- `closure-issue.yml` has not opened a real pull request yet, only its parts were tested.
- `docs/MOVE.md`: Caddy, certificates, the timers running, the messages to your phone. Its step 10 checks these.

## Known problems and limits

- Exam hours: only the Mathematics Library's are confirmed. The ZB, the Infozentrum and the Informatics library are comment lines with their source in `scripts/exam_hours.txt`.
- Certainty numbers are low for now, because the history only starts on 11 December 2026.
- "Only UZH" shows no free classrooms from 24 December: UZH blocks all its rooms then.
- Some UZH study centres stay open with a card from 24 December to 3 January; the site shows them as closed too.
- UZH's places have no noise information, so they come last in "Quiet first".
- Study places in building BSS stay hidden: it has no coordinates, and it seems to be ETH's building in Basel.
- The 14 hour columns in Trends, Classrooms, are 20 px wide on a phone. More would be a redesign.
- What the sync service keeps under a code can't be deleted by the user, only by you when they write a message. Else it goes about 13 months after the last change. The login of 5/8 has a button for it.
- `trends.json` is built and health-checked, but no page reads it. The Trends page uses `forecast.json` only ([UNUSED.md](UNUSED.md)).

## Decisions that may look like mistakes

- UZH, ETH and ALL don't close the Zentralbibliothek: it has its own holidays. Only a line for ZB does.
- Places an ETH card opens day and night stay open during a general closure, and so does a mensa with a published menu, unless a line names its building.
- Closed days are left out of the forecast, because the booking feeds block every room then.
- Days between two periods (Christmas week, early September) are a phase of their own for the forecast.
- Home's best place and Go now don't prefer quiet places in exam mode: that would send people across town.
- People who already use the app don't get the tour by itself, only through the menu.
- Pages are dark by default and only the map is light, whatever the system is set to.
- Fog and cloudy light on the map are switched off on purpose (`OFF` in `site/js/map/atmosphere.js`).

## Study buddy (switched off)

The only switch is `BUDDY = false` in `site/buddy.js`. While it is off, the rest isn't even loaded.

- Leaving names the library too (`?left=hg`): the circles overlap, and leaving HG after entering CAB would otherwise remove CAB.
- A pause or a new link can take about a minute to reach every friend, because Cloudflare's KV may answer with older values.

**To deploy, only when you want it**
1. Cloudflare dashboard > Workers & Pages > polyuni-sync > Edit code: replace everything with `sync/worker.js`, Deploy. The `FAVS` binding and the address stay the same.
2. In the Worker's settings, under Observability, keep Workers Logs off: the addresses contain the tokens.
3. Check that favourites still sync.
4. Set `BUDDY = true` in `site/buddy.js` and publish the site.
5. Settings > Study buddy: create a link, open it on another device, tap "I'm here now", "I left", then "Stop and erase".

**Phone steps** (create the link on the phone you carry, then Settings > Study buddy > Let my phone do it; names may differ by version)
- iPhone: Shortcuts > Automation > + > Arrive, choose the building and drag the circle to about the radius shown. Run Immediately. Action "Get Contents of URL": paste the arrive address, method POST. The same with Leave and the leave address.
- Android: in MacroDroid set up a geofence with the middle and radius shown. One macro for entering (HTTP request, POST, arrive address, no body), one for leaving. Allow location all the time. The free version has 5 macros, a library needs 2.
- To try out first: on iPhone, pasting coordinates in the place search and POST with an empty body; on Android, the HTTP request with POST and no body.
