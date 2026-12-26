# Test mode

Temporary: it triggers everything on the site that normally depends on the time, the date, the data, the device or your history. **Remove it before release** ([how](#removing-it)).

- **On:** open the site with `?test=1`, e.g. https://polyuni.github.io/finder/?test=1. It stays on in that browser until **Exit test mode**.
- **The panel:** the TEST button at the right edge opens it, the X minimizes it. The number on the button is how many fakes are on; "Active fakes" lists them, each with an X.
- **Reset everything:** all fakes off, and what you changed while testing is forgotten.
- **Languages:** pick one in Settings, as always; in test mode the choice is kept for test mode only. The panel stays English.
- **Safe to use:** the app reads your real settings, but what you change in test mode (hearts, ratings, filters, settings) goes to separate `test:…` keys. Nothing is sent to the sync service or to everyone's ratings.

## What can be tested

"Clock", "Data files" and so on are the names in the panel.

### Time and date

| Feature | Trigger | Test control |
|---|---|---|
| "Weekend: next week's bookings / menus", Monday shown, weekend texts on Home and Prediction | Saturday, Sunday | Clock: Sunday |
| Lunch or dinner, "Dinner nearby" | from 15:00 | Clock: Weekday evening |
| Classrooms closed at night, "Buildings are closing" | before 7:00, from 22:00 | Clock: Outside opening hours |
| Place closed by its opening hours | outside its hours | Clock: Outside opening hours |
| "Closes in 25 min", for a mensa "Serves for 25 more min", in the last 15 minutes in red: cards, lists, popups with the time, map, search, Saved. Counts down by itself; not with another day or time picked, nor where an ETH card opens a place day and night | an hour before a study place, mensa or food truck closes, by the hours of that day | Clock: Weekday noon, then Closing: In 50 min, In 10 min, Just closed (and Food trucks: Here now) |
| Suggestions ("Best place right now", "Go now", lunch nearby, "Study places with room" in the search on a phone, "Close to it"): places that close before you get there are left out, those with less than 30 minutes left then come last | the same, and the walk from where you are | the same, and Location: At a building further away |
| A day on which both universities are closed: "Closed until 3 Jan · Christmas" on study places, libraries, classrooms, mensas and food trucks, grey labels with the date on the map; closed ones last in every list and in no suggestion | public holidays and calendars (`auto_closures.py`), `closures.txt`, `special_days.txt` | Clock: Closure day |
| No predicted menu on a closed day, or where a mensa doesn't serve that meal: "Closed until …" under "Without a menu …" | a day whose menus aren't out yet | Clock: Closure day, then Another day: In 3 weeks; or pick 26 Mar 2027 (Good Friday) and 6 Apr 2027 (a normal day) by hand |
| "No menu today": a mensa that is open, but has published no menu | `menus.json` | Mensas: Open, no menus; Meal: Dinner in the filters |
| "Holiday: opening hours may differ" on what stays open; "Many places are closed today …" in its popup | a holiday | Clock: Closure day; or Closures: Public holiday today |
| "Holiday: ETH and UZH are closed until …" in the date window | a closed day picked there | Clock: 23 Dec 2026, then Date and time: 24 Dec |
| Exam mode: "Exam session: quiet places first" under the title of Study places, sorted by "Quiet first" (on the map too), "Exam session" at the week on the Trends page | the day shown is in an exam session of `periods.txt`, with "Automatic" in Settings | Clock: Exam session day; or You and your device, Exam mode: On |
| The same while planning: an exam day picked, seen from today | an exam day picked | Another day: An exam day (planning ahead) |
| "Exam hours 09:00 to 17:00" on a card, more hours in the popup of a place | `exam_hours.txt` | Clock: Exam session, Saturday (ETH Mathematics Library); or Data, Exam hours: Some places open longer |
| "Lernphase" at the week on the Trends page | a Lernphase week shown | Clock: 13 Jan 2027 |
| The same on another day, while today is open | a closure day picked | Clock: 23 Dec 2026, then Another day: Next weekday |
| "Go now", "Full now", "usually room again from …" | time of day and forecast | Clock; Forecast: Usually full |
| Measured, forecast and "Now" in the charts | time of day | Clock |
| Light on the map: high sun, low warm sun, dusk, night | the sun over Zurich at the shown time (`site/sun.js`) | 3D map, Sun; or the Clock |
| Street lights, lit windows, lights on trams, trains, buses and boats, floodlight | from sunset (sun below 0°) | 3D map, Street lights and lit windows; or 3D map, Sun: Night |
| "Back to now", "Reset to now", "predicted" | another day or time picked | Another day: Next weekday |
| "Measured" on a past day | a past day picked | Another day: A past day |
| Predicted bookings and menus | no data for that week yet | Another day: In 3 weeks |
| "No lectures or menus at the weekend" | weekend picked on Classrooms or Mensa | Notifications: Weekend picked |
| The season on the map: tree colors, blossom, bare trees, snow, Christmas trees, snowmen | the day the page shows (`site/seasons.js`); falling snow also from the weather | Season or event; or the Clock; or Another day |
| Petals and leaves in the air | 15 Mar to 30 Apr, 1 Oct to 25 Nov | Season or event: Spring: blossom, Autumn: colored leaves |
| Fewer leaves in rain | the weather | Season or event: Autumn: colored leaves, with 3D map, Weather: Heavy rain |
| Warmer light, more boats and people by the lake (Zentrum) | June to August | Season or event: Summer |
| The season changes at midnight, without a reload | the date | Clock: 30 Sep, 23:59, then wait on the map |

### Data

| Feature | Trigger | Test control |
|---|---|---|
| Bell, "Data may be out of date" | last update more than 1 hour ago | Data files: Older than 1 hour, or Notifications: Data out of date |
| "Loading…" | the data takes a while | Data files: Slow |
| "The counts couldn't be loaded" | live counts missing or failing | Data files: Missing or Load error |
| "The bookings couldn't be loaded" | the same for bookings | the same, Applies to: Classroom bookings |
| "The menus couldn't be loaded" | the same for menus | the same, Applies to: Menus |
| Full, Almost full, Filling up, Plenty of room | live count | Study places: Full … Empty |
| "No live data" cards, "No live count right now" | no count | Study places: No live data |
| Closed badge without a date | feed, opening hours | Study places or Mensas: Closed, no end date |
| Closed badge with a date only | `closures.txt` | Study places, Classrooms or Mensas: Closed until a date |
| Closed badge with a reason ("· Christmas") and a second line, "Opens 4 Jan, 08:00 to 20:00": card, popups, card on the map | `reason=`, `reopen=` and the note in `closures.txt` | Study places, Classrooms or Mensas: Closed, with reason and opening hours |
| A public holiday on any day | an automatic line for both universities | Closures: Public holiday today |
| A building that stays open on a holiday, with its hours | `open=10:00-16:00` in a line | Closures: Holiday, HG open 10:00–16:00 |
| The note on open places without a holiday, because 30 % of a kind or more are closed | many lines in `closures.txt` | Closures: Many places closed |
| A list of holidays that can't be read: the closures stay as they were, "Something is missing: UZH's list of holidays …" in Settings, About | `health.json` | Closures: A source is broken |
| No closures at all | | Closures: None |
| All rooms free, all booked | bookings | Classrooms |
| "No bookings yet for Tuesday" | no bookings and no normal day to go by, as in the Christmas week | Clock: 27 Dec 2026, then a day in January picked, with data of that week |
| "No menu", "No menus are published for that day" | no dishes, no hours | Mensas |
| Menus on a day that has none (e.g. at Christmas) | | Mensas: Menus every day |
| Food trucks: "Open until", "Opens at", "Was here", "Sold out", "Cancelled", none: cards (Dishes), rows (Mensas), popup, pins on the map (Mensa), search | plan and time | Food trucks (also turns their switch on) |
| Food trucks "Not confirmed" | Irchel in the lecture-free time, a new semester while ETH's page has the old dates (`scripts/truck_season.py`) | Food trucks: Not confirmed |
| "No food trucks at ETH until …" | outside the season on ETH's street food page | Food trucks: Out of season (ETH); or Clock: 23 Dec 2026 with real data: "The season at ETH ended on 18 Dec." |
| Menu of a truck with prices, "Menu from their website, checked on …, can differ"; only the link once it was read over 3 months ago | `scripts/truck_info.json` | Food trucks: what is known: With a menu, With a menu read 4 months ago, Without a menu; then tap a truck |
| A truck without a photo, logo, website or menu | `foodtrucks.json` | Food trucks: what is known: No photo, website or menu |
| A truck's photo doesn't load: its logo, then a plain tile | the photo's server | Connection: Offline, after a visit without photos of trucks |
| A hearted truck comes first on days it is there, and is under Saved | your hearts | Tap the heart of a truck |
| "Allergens not known" on trucks | an allergen chosen in the filters | Filters, Allergens |
| "Usually full", "Fills up today", no usual level | forecast | Forecast |
| "Certainty 88%" and "From 12 past days" on the Trends page (big number, calmest day) | how many past days the forecast has and how alike they are (`scripts/certainty.py`) | Certainty: High |
| "including non-exam days" | an exam day shown whose level still needs Lernphase and semester days | Clock: Exam session day |
| "including normal-period days", "other weekdays" and "early", under the best picks too | fewer than 4 days of that weekday in the current period, e.g. at the start of the Lernphase | Certainty: Mixed, Early |
| "Certainty –" | less than one full day | Certainty: Not known |
| Everyone's stars, "Rate" | ratings of the sync service | Everyone's ratings |
| Stars for study places: the average on the card, "Rate this place" in the popup | the sync service with its database | Place ratings and reports: Every place rated, None yet |
| "3 people reported: closed today" in the popup, short on the card or in the list of classrooms; the official state, the order and the map stay as they are | 2 people or more reported the same today | Place ratings and reports: 3 reported: closed, 4 reported: full, Reported: Wi-Fi, power, noise, other, 3 reported: room locked |
| One report isn't shown, the second one makes it show; "Take it back" | your own report | Place ratings and reports: 1 report, then Report in a popup |
| Reports are over at midnight, also while the page stays open; nothing of them on another day | the date in Zurich | the same choices, with the clock at 23:59, then wait a minute; or Another day: Next weekday |
| "This couldn't be sent", "That's a lot for now" | no connection, a limit | Place ratings and reports: Sending fails, Limit reached |
| No stars and no Report button anywhere | an older sync service, or one without the database | Place ratings and reports: Service without it |
| The hidden field against spam: a message that comes with it is kept, "Possible spam" on the dashboard | a program or a password manager filled it in | none: `scripts/test_feedback.mjs`; the mark is in `dashboard.html?demo=1` |
| Settings, Feedback; the link in About; the link `#feedback`; "Messages" and "Contact" on the privacy page | the sync service with its table for messages | Messages (Feedback): Sending works |
| "Test mode: not sent" after a message, in the place of "Thank you!" | it has arrived | Messages (Feedback): Sending works |
| "Sending…", also when the form is closed and opened again meanwhile | a slow connection | Messages (Feedback): Sending takes 5 s |
| "Your message couldn't be sent", "There were too many messages today": the text stays, also after a reload | no connection, 200 messages from everybody on a day | Messages (Feedback): Sending fails, Too many today |
| Nothing about messages anywhere; `#feedback` says that they can't be sent right now | an older sync service, one without the table, or one that can't be reached | Messages (Feedback): Service without it, or Sync: Service can't be reached |
| Settings, About: "Count my visits" | the sync service with its table for counted visits | none: it shows once the real service counts. In test mode nothing is ever counted or sent |
| Weather box on the map: clear, cloudy, rain, heavy rain, snow, possible fog, dry | `weather.json`, now and today only | 3D map, Weather |
| Rain and snow in the 3D scene (cloudy and fog are switched off: `OFF` in `site/js/map/atmosphere.js`) | the same | 3D map, Weather |
| No weather shown | file missing, or older than 30 minutes | 3D map, Weather: Missing, Older than 30 minutes |
| The line in a building's card that says why it shows all its seats: nobody counts there, no live count right now, the counted place is closed | live counts, opening hours | 3D map, a building without a percentage; Study places: No live data; Clock: a weekday at 07:20, then HG |
| Weather only for now | another time picked on the map | 3D map, Weather: Light rain, then Another day: Next weekday |
| "Outside" on the map: velo parking, fountains, bikes and scooters as small pins, close ones joined with a number; their popups; "Velo parking: 2 min, 40 places" in a building's popup | the switches under Outside; `outdoor.json`, sharedmobility.ch | 3D map, Outside: Many (made-up places; also turns the switches on) |
| A fountain's popup: "Drinking water", "Not drinking water", "Not known whether you can drink it"; Source: City of Zurich or OpenStreetMap | `outdoor.json` | 3D map, Outside: Many, then tap fountains |
| "None near this campus" under the switches | nothing in the data | 3D map, Outside: None |
| Bikes and scooters "Not live", no numbers, single ones gone | data older than 15 minutes | 3D map, Outside: Old data |
| "Not available right now" under the switches | a source doesn't answer | 3D map, Outside: Not available |
| Photo missing: the building's model instead (also on the map), for a dish a plain tile | photo doesn't load | Pictures: Photos on this page fail |

### Empty lists

| Feature | Trigger | Test control |
|---|---|---|
| "When it's on" in a dish's popup: "On the menu" (published) or "Prediction", the last time, how often | `menus.json`, `menu_history.json` | Dish: when it's on. Prediction; First time |
| "Allergens not known" on a dish, after the others (Mensa, map, search, start page) | an allergen left out in the filters; no allergens in `menus.json`, or a name that `site/allergens.js` doesn't have | Allergens: Not given, A name nobody knows |
| "No study place fits", "No classroom fits", "Nothing like that today" | filters | Empty lists (My filters again: undo) |
| "Nothing was counted that long" (Trends) | filters | Empty lists: Trends |
| "Nothing found" | search | Empty lists: Search |
| "Nothing saved yet" | no ♥ | Saved: Nothing saved |

### You and your device

| Feature | Trigger | Test control |
|---|---|---|
| Live location, "You're near …" | location shared | Location: At … |
| "Location not allowed", "can't share your location" | refused, or not supported | Location: Denied, Not supported |
| Home base used instead | more than 700 m from any building | Location: Shared, far from campus |
| Bell, "You're offline", and the line "Saved numbers from …" on the pages and the map | no connection | Connection: Offline |
| Bell, "Bad internet connection", after about 2.5 seconds; then at once for a while | connected, but nothing arrives | Connection: Bad internet |
| "Needs internet" at ETH card (Legi) in the menu and in Settings, Appearance, at "Create a sync code" in Settings, Sync, and at shared bikes under Outside | no connection | Connection: Offline |
| "usually 38%" instead of a live count, "Best picks" instead of "Go now" | a count older than 60 minutes | Data files: Older than 1 hour |
| "Not known without internet" on Classrooms, Mensa, Home and the map | saved bookings and menus don't cover the day | Connection: Offline, and Another day: In 3 weeks |
| "Saved on this device. It is sent by itself …" under stars and reports of a place | no connection, or bad internet | Connection: Offline, and stars and reports for places on |
| Settings, About, Offline: "Ready, saved today …", its size, "Save now" | the site is on the device (`sw.js`) | none: it is the real one |
| Only the photos in view are loaded: nothing further down, nothing ahead for the other pages (to see in the browser's network tools) | data saver, a very slow connection | Connection: Data saver, Very slow |
| ♥ first, ♥ pins, Saved page, ♥ dish on the plates | saved places and dishes | Saved: Some places and dishes |
| Settings, Sync: not connected, connected, recent changes, undo, errors | sync code, service | Sync |
| Login by email (on, with Resend; switch: `LOGIN` in `site/js/service.js`): the account button in the top bar with its panel, and Settings, Sync, "Email login": the whole way from the address to "Logged in", log out, log out everywhere, delete the account | the service has it | Email login: On (every code works but 000000) |
| "We sent a code to …", with the time until the next one can be sent | a code was asked for | Email login: Code sent |
| "This code is wrong", "Too many wrong codes", "This code doesn't work any more" after typing 6 digits | wrong 5 times; older than 10 minutes, used, or a newer one was sent | Email login: Code wrong, Too many wrong codes, Code too old |
| "No more codes can be sent today" | 97 codes a day for everybody | Email login: No more codes today |
| "Switch to your account's sync code?" | this device has another sync code than the account | Email login: Logged in, another sync code |
| "You were logged out" | logged out everywhere, the account deleted, or 12 months over | Email login: Logged out elsewhere |
| "The service doesn't answer" after typing a code | no connection | Email login: Can't be reached |
| The parts about the login on the privacy page (`privacy.html`) | the service has the login | Email login: On, then open the page |
| Timetable (Settings, Timetable): "Your first lesson is on Monday 22 February", its week opens by itself | today is before the first lesson | Invented timetable: Before the semester |
| The line for now, what is over steps back; two lessons side by side | a lesson is on right now | Invented timetable: In the semester, now a lesson |
| "Not going": gray and crossed out, on one date, every week, and next to a lecture at the same time; "I’m going" in the list | marked in the popup of a lesson | Invented timetable: Lectures somebody doesn’t go to |
| "No lessons this week", "Next lessons: 5 Apr" | a week without a lesson | Invented timetable: In the free week |
| Saturday gets a column; on a weekend without lessons the next week opens | a lesson on Saturday; Saturday or Sunday | Invented timetable: A Saturday with a lesson; then Clock: the day after |
| "Your last lesson was on Friday 4 June" | after the last lesson | Invented timetable: After the semester |
| "Bring your timetable" | nothing opened yet | Invented timetable: None yet |
| "Which exercise times do you go to?" | the first file, or new times in a newer one | Timetable: Which exercise times? |
| "What is new in this file": other dates, room, time, new, gone; "Take it back" | a newer file | Timetable: A newer file with changes |
| "This file isn’t complete" | a file that stops in the middle | Timetable: A broken file |
| Tags, scripts and bad links in a file are only text | somebody else's file | Timetable: A file that wants to do harm |
| Day plan (Settings, Day plan): study, lunch, study between two lessons, "Forecast", "Closes at …", "Leave at …"; "Now" at the lesson | a day with lessons | Day plan: A day with time between |
| What is over steps back, "Now" at lunch | the time of day | Day plan: The same, at 12:25 |
| "Stay here", "Walk to CAB G 61" | breaks that are too short to go somewhere | Day plan: Short breaks |
| "Go to Hönggerberg … This doesn’t fit" | lessons on two campuses with less than 30 minutes between | Day plan: Two campuses, too little time |
| "Left out, because you aren’t going: …", the plan without that lecture | a lecture marked "Not going" | Day plan: A lecture left out |
| "You aren’t going to any lessons on this day" | all lessons of a day marked | Day plan: Not going to any |
| "Which room is it in?", "The room before this isn’t known. Planned from CAB, …" | a lesson without a room | Day plan: Rooms missing |
| "No menu for this day" at a mensa | `menus.json` | Day plan: No menus |
| "ETH: Closed until …", "No mensa and no food truck is open near lunchtime" | a closure on that day | Day plan: Closed on that day |
| "The menus of this day aren’t out yet", the same for the bookings | a day more than a week or two away | Day plan: Far away |
| "Bring your timetable first" | nothing opened yet | Day plan: No timetable |
| Study buddy (switched off, `BUDDY` in `site/buddy.js`): "Kim is at CAB or LFW" on Home and Study places, a violet label on the map | a friend's link was opened | Study buddy: On, a friend is at a library |
| "Kim isn't at a library right now" | the friend is away or has paused | Study buddy: On, the friend has paused |
| Settings, Study buddy: create a link, "I'm here now", pause, new link, erase; the page for the phone (`buddy-setup.html`) with its test button | your own link | Study buddy: On |
| The parts about the study buddy on the privacy page (`privacy.html`) | the study buddy is switched on | Study buddy: On, then open the page |
| "Can't tell where Kim is" | the sync service can't be reached | Study buddy: On, a friend is at a library, with Sync: Service can't be reached |
| "The 3D model can't be shown" | no WebGL | You and your device, 3D map: Can't be shown |
| Weather effects switched off | Settings, Map; off by itself with "reduce motion", unless Animations was switched on by hand | 3D map, Weather effects |
| Exam mode switched on or off by hand | Settings, Appearance | Exam mode: On, Off |
| Season effects switched off: the normal green map | Settings, Map | 3D map, Season effects |
| Season in colors only, nothing falling; the pages and the map stand still | "reduce motion" on the device, Animations never set by hand | You and your device, Reduce motion |
| The map without street lights, platforms and shelters, vehicles, people, boats, petals and leaves, or snowmen and Christmas trees, on every campus | | 3D map, Leave out |
| Banner on Home, strip on Classrooms and Map | first visits, phone | Add to phone: First visit |
| Pop-up an hour after closing it, after a day away | last visit, last closed | Add to phone: Dismissed 1 hour ago, 1 day away |
| Nothing shown in the installed app | installed | Add to phone: Installed |
| Reminder switched off | Settings, Phone app | Add to phone: Reminders switched off |
| Steps for iPhone or Android | phone type | Phone, then Show now |
| Guided tour: the welcome card comes by itself on the start page | first visit | Guided tour, Tour: New visitor (or Forget the choice, then open the start page) |
| It comes once more after "Skip" | third visit; a visit is opening the app after 30 minutes away | Guided tour, Tour: Said no, third visit |
| It never comes by itself again | started, or skipped twice | Guided tour, Tour: Finished |
| The tour itself | ⋮ menu, Settings (About), or `#tour` in the address | Guided tour, Show now |
| The tour for Reduce Motion: he fades out and in instead of walking far, pages and popups fade, the high five without its zoom, confetti that stays in its place | "reduce motion" on the device and Animations never set by hand, or Animations off by hand | You and your device, Reduce motion; or Settings, Map, Animations off; then Guided tour, Show now |
| The box "Reduce Motion is on" on the welcome card, with "All animations" (then the normal tour runs, only this once) and "How to turn it off" | "reduce motion" on the device, Animations never set by hand | You and your device, Reduce motion, then Guided tour, Show now |
| How to turn it off on an iPhone or an Android phone | phone type | the same, with Phone: iPhone or Android |
| No box and the normal tour, although the device limits animations | Animations on by hand | You and your device, Reduce motion, then Settings, Map, Animations on, then Guided tour, Show now |
| "Reduce Motion is off. You’ll see all animations." while the welcome card is open | switched off on the device meanwhile | none: do it in the settings of the device, or in Chrome's DevTools (Rendering, prefers-reduced-motion) |
| The language on the welcome card: the page loads again, and the card is there again | a tap on it | Guided tour, Show now |
| The tour from pictures instead of the real pages | on an iPhone, or an iPad as narrow as a phone | Guided tour, Runs on: Pictures, then Show now, in a window like a phone held upright (Phone: iPhone does the same) |
| What the tour shows | always the same Wednesday at 11:00, also in the night, on a holiday and without data | any Clock, then Guided tour, Show now |
| The season, weather and days in the tour: those of the season that runs | the date (`site/js/tour/season.js`) | Season or event, or the Clock; 3D map, Season effects: Off; then Guided tour, Show now |
| "Tour: step 4 is left out …" (only in test mode, others see nothing): something the step points at isn't on the page | a `data-tour` that is gone | take a `data-tour` away in the browser's inspector, then Guided tour, Show now |
| Its map step without the high five | no WebGL | You and your device, 3D map: Can't be shown |
| Every popup (date, location, building, menu, filters, sort, Settings, About, details, rating, heart, map) | a tap | Popups |
| Short message at the bottom | many actions | Notifications: Short message |

### Can't be faked

- The layout: phone or desktop follows the real window width, so the add-to-phone parts need a window up to 760 px wide.
- The browser's own questions (location permission, Chrome's install window) and the look of the really installed app.
- "Offline" and "Bad internet" are faked in the page: the data comes from the device, as it would. That the pages themselves open without a connection (`sw.js`) needs a real disconnect, e.g. airplane mode, or `node scripts/test_offline_browser.mjs`.
- The photos kept on the device (`sw.js`) follow the real month, whatever the clock here says. To see them load as on a first visit: "Delete everything on this device" on the privacy page.
- Real bookings and menus exist only for about a week. Further away the site shows its predictions, as it really would.
- Reports of other people that come in while the page is open: the numbers only change by what you tap yourself.
- Your own timetable at another time: open its file in test mode and set the clock. It is kept under `test:…` and gone after **Reset everything**.
- A real email with a code, and that the phone offers the code above the keyboard: test mode sends nothing.
- The study buddy's automations on a real phone, and a link on another device: here everything is answered on this one.
- An open Settings or details window covers the panel, and so does the guided tour: close it first.
- "Delete everything on this device" on the privacy page only deletes what you changed while testing, and the offline copy; your real settings stay.
- `wifi-test.html`, the form for closures (`admin/closure.html`) and the workflows (updates with health check and emails, closures) are not part of it.

## Seasons

All seasons and events are one list, `SEASONS` in `site/seasons.js`. The map shows the one of the day picked on the page. Each can be forced in the panel (Season or event) or, also without test mode, in the address: `?season=autumn#map`. `none` is the normal green map.

| `?season=` | Days | On the map |
|---|---|---|
| `winter` | 1 Dec to 28/29 Feb | snow, and near the buildings snowmen and half as many Christmas trees, fewer on a phone; snow falls when nothing is measured |
| `early-spring` | 1 to 14 Mar | light green trees |
| `spring` | 15 Mar to 30 Apr | pink and white blossom between green trees, a few petals falling |
| `late-spring` | May | fresh light green |
| `summer` | 1 Jun to 31 Aug | dark green, warmer and a bit brighter light; Zentrum: 5 more boats, people by the lake |
| `early-autumn` | September | still green |
| `autumn` | 1 Oct to 25 Nov | orange, red and yellow, leaves falling |
| `late-autumn` | 26 to 30 Nov | bare trees |

A new event is one new entry at the end, and the panel's menu picks it up by itself:

```js
{ id: "halloween", name: "Halloween", start: "10-25", end: "10-31", on: { tree: "#c9743a" } },
```

- `start` and `end` are `"MM-DD"`, both days included; it may run over New Year.
- `on` is what it turns on. All of it is described at the top of `seasons.js`.
- When two overlap, both count and the later entry wins, so put events after the seasons. A picked one runs alone.
- For something new (say `pumpkins: true`), read `season.pumpkins` in `dress()` in `map3d.js`, which puts up and takes away what a season brings, and describe it at the top of `seasons.js`.
- `npm test` checks the days around every change.

## Adding a control

One entry in `site/js/test/controls.js`: `CONTROLS` for a menu, `BUTTONS` for something to fire. Then a row in the tables above. The time is always read with `nowDate()` or `nowMs()` from `site/clock.js`, never `new Date()`.

Check all controls for errors (needs Playwright and data in `site/data`):

```bash
node scripts/test_testmode.mjs
```

The guided tour has a check of its own: both kinds (the real pages, and pictures of them as on an iPhone), every step on phones, tablets and desktops, by keyboard, the tour for Reduce Motion, which of the two runs, the language on the welcome card, the tour in every language, that it always shows the same, that it leaves everything as it was, also after a skip in each step, how it closes, light, dark and automatic, the map in every season, that it goes on when something is missing, and when it comes by itself. About five minutes, needs only Playwright, and for the iPhone the pictures (`node scripts/render_tour.mjs en`, or without `en` for all languages). Pull requests run it in four parts (`.github/workflows/tour-test.yml`).

```bash
node scripts/test_tour.mjs              # ONLY=phone or GROUP=map runs a part of it, a folder as argument gets screenshots
node scripts/test_tour_motion_browser.mjs phone   # every frame of it: the green frame and the figure never jump (desktop, small, phone, iphone, less, lessphone; without: all)
```

The weather can also be forced without test mode: `?weather=rain` (or `heavy_rain`, `snow`, `fog`, `cloudy`, `clear`) in the address, and [the season](#seasons) with `?season=`; both together work too.

Everything that moves on the map, the street lights and the shelters are checked without a browser: nothing in a wall, in the water, under the ground, on a street it shouldn't be on, or in each other.

```bash
node scripts/check_paths.mjs            # all campuses, about 20 seconds; VERBOSE=1 lists the places
```

## Removing it

The reminder "Test mode still included: remove before release" in the footer and the menu goes away with it.

1. Before that, tap **Exit test mode** in every browser where it is on (it clears the `test:…` keys).
2. Move `site/js/test/timetable-example.js` to `scripts/` and change its address in `scripts/test_timetable.mjs`, `scripts/test_timetable_browser.mjs` and `scripts/test_dayplan_browser.mjs`. Delete `site/js/test/`, `scripts/test_testmode.mjs` and this file (move the lines about `scripts/test_tour.mjs` to the README). If you want to keep it, move "Seasons" to the README.
3. `site/index.html`, `site/buddy-setup.html` and `site/privacy.html`: delete the line with `js/test/load.js`. `site/js/start.js`: `.then(() => globalThis.testStart …)` goes. `scripts/test_logic.mjs`: drop `|js\/test` and the words about test mode in the test of the privacy page.
4. `site/app.js`: delete the two lines under `/* ---- Start ---- */` that begin with `// TEST MODE` and `globalThis.testMode?.connect`, `SEASONS, ` in the import of `seasons.js`, and `, test mode` in the comment above `look3`. In `tourPictures` leave only `isIOS() && smallMap()`. `site/tour.js`: in `leaveOut` delete the two lines with `said`, and in `scripts/test_tour.mjs` the part "phone missing, test mode" with what `isTest` does.
5. `site/js/feedback/main.js`: drop the three choices by `globalThis.testMode` (the thanks stay), and `message.testMode` in all files of `site/i18n/`. `site/buddy.js`: change `globalThis.testMode?.buddy() ?? BUDDY` to `BUDDY`, and drop the comment behind it. `site/js/service.js`: change `(globalThis.testMode?.login() ?? LOGIN)` to `LOGIN`, drop the comment behind it, and delete the lines with `testMode` in `scripts/test_login.mjs` (`theSwitch`). `site/clock.js`: change `globalThis.testMode?.now() ?? Date.now()` to `Date.now()`, and drop the comment about test mode.
6. `site/seasons.js`: change `globalThis.testMode?.season() || seasonInAddress()` to `seasonInAddress()`, and drop the mentions of test mode in the comments. `scripts/test_logic.mjs`: delete the lines with `globalThis.testMode` under "Seasons".
7. `site/sun.js`: change `{ ...sunPosition(date), ...globalThis.testMode?.sun() }` to `sunPosition(date)` and `sun.lamps ?? lampLevel(…)` to `lampLevel(…)`, and drop the comment about test mode. `site/sync.js`: drop "also in test mode" from the comment above `newRev`.
8. `.github/workflows/update.yml`: delete the `# TEST MODE` comment and the two `sed` lines below it.
9. `CLAUDE.md`: delete the line "Remove test mode before release …". `README.md`: delete the "Test mode" lines, and point the link next to `?season=autumn` to where "Seasons" is now.
10. Check that nothing is left, then run `npm test` and open the site once:

```bash
grep -rniE "test.?mode|js/test" --exclude-dir=.git --exclude-dir=data .
```
