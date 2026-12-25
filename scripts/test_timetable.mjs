// The timetable (site/js/timetable/): reading calendar files, weekly slots, an older and a newer file, what is kept, what is said. No page needed.
// Every course, lecturer and number here is invented.
import "./words.mjs";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { BYTES_MOST, cleanText, readCalendar, readLine, textOf, linesOf } from "../site/js/timetable/ics.js";
import { fromDay, mondayOf, plusDays, toDay, weekday, weekdayOf } from "../site/js/timetable/days.js";
import { choices, compare, readTitle, safeLink, toSlots, weeklyDates } from "../site/js/timetable/slots.js";
import { daysOf, hoursOf, inView, sideBySide, weekToOpen } from "../site/js/timetable/week.js";
import { calendar, exampleFile, fold } from "../site/js/test/timetable-example.js";

const TODAY = "2026-12-24", NL = "\r\n";
const bytes = (text) => new TextEncoder().encode(text).buffer;
const event = (...lines) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"];
const read = (...events) => readCalendar(calendar(events.flat()), TODAY);
// "2027-03-01 09:15-11:00" for every lesson
const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const times = (r) => (r.events ?? [r.why]).map((e) => (e.date ? `${e.date}${e.allDay ? "" : ` ${hm(e.start)}-${hm(e.end)}`}` : e));
const days = (r) => (r.events ?? [r.why]).map((e) => e.date ?? e);
const lesson = (rule, start = "20270301T091500", ...more) => read(event(`DTSTART:${start}`, "DURATION:PT1H45M", "SUMMARY:Knitting", ...(rule ? [`RRULE:${rule}`] : []), ...more));

/* ---- Days ---- */
{
  assert.equal(toDay(1970, 1, 1), 0); assert.equal(weekday(0), 3); assert.equal(fromDay(toDay(2027, 2, 28) + 1), "2027-03-01");
  assert.equal(toDay(2027, 2, 29), null); assert.equal(toDay(2028, 2, 29) !== null, true); assert.equal(toDay(2027, 13, 1), null); assert.equal(toDay(2027, 4, 31), null);
  assert.equal(weekdayOf("2027-02-22"), 0); assert.equal(mondayOf("2027-02-28"), "2027-02-22"); assert.equal(plusDays("2027-03-27", 2), "2027-03-29"); // over the change of the clocks
}

/* ---- The invented file in ETH's format ---- */
const file = exampleFile(), whole = readCalendar(textOf(bytes(file)), TODAY), slots = toSlots(whole.events);
{
  const n = (file.match(/BEGIN:VEVENT/g) ?? []).length;
  assert.equal(whole.events.length, n); assert.equal(whole.skipped, 0); assert.equal(whole.zones, 0);
  assert.equal(slots.reduce((sum, s) => sum + s.dates.length, 0), n); assert.equal(slots.length, 16);
  assert.equal(whole.events[0].date, "2027-02-22"); assert.equal(whole.events.at(-1).date, "2027-06-04");
  const free = new Set(slots.flatMap((s) => s.dates).map(mondayOf)); assert.equal(free.has("2027-03-29"), false); assert.equal(free.size, 14);
  const kites = slots.find((s) => s.type === "V" && s.wd === 0 && s.start === 555);
  assert.deepEqual({ ...kites, dates: kites.dates.length }, { course: "no:999-0101-10L", no: "999-0101-10L", name: "Kite Flying II (für Anfänger und Profis)", type: "V", who: "Q. Muster",
    link: "https://example.org/kites/2027/spring/course-page-with-a-long-name", wd: 0, start: 555, end: 660, allDay: false, room: "CAB G 61", key: "no:999-0101-10L|V|0|555-660|cab g 61", dates: 14 });
  assert.equal(slots.find((s) => s.course === "no:999-0202-00L").who, "T. Beispiel, B. Erfunden"); assert.equal(slots.find((s) => /Tea/.test(s.name)).name, "Tea, Biscuits and Logic");
  assert.equal(slots.filter((s) => s.wd === 1 && s.start === 495).length, 2, "with and without a room are two slots"); assert.deepEqual(slots.map((s) => s.wd), slots.map((s) => s.wd).sort((a, b) => a - b));
  assert.equal(slots.find((s) => s.start === 1035).dates.at(-1), "2027-03-18"); assert.equal(slots.find((s) => /Tea/.test(s.name)).dates[0], "2027-04-09"); // only a part of the semester
  // the same with \n, with old Mac lines, a tab as the fold, small letters, a mark at the start, an empty line at the end
  for (const other of [file.replaceAll(NL, "\n"), file.replaceAll(NL, "\r"), file.replaceAll(`${NL} `, `${NL}\t`), file.replace("BEGIN:VCALENDAR", "begin:vcalendar"), `\ufeff${file}`, `${file}\n\n`]) assert.deepEqual(readCalendar(other, TODAY), whole);
  assert.ok(file.split(NL).every((line) => new TextEncoder().encode(line).length <= 76)); assert.ok(file.includes(`${NL} `));
}

/* ---- Lines, texts, letters ---- */
{
  assert.deepEqual(readLine('DTSTART;TZID="a:b;c";X=1:2027:x'), { name: "DTSTART", params: { TZID: "a:b;c", X: "1" }, value: "2027:x" });
  for (const no of ["", "no colon", ":x", '"open:x', `${"a".repeat(5000)}:x`]) assert.equal(readLine(no)?.name || null, null);
  assert.deepEqual(linesOf("a:1\r\n 2\r\n\t3\nb:4"), ["a:123", "b:4"]);
  const [one] = read(event("DTSTART:20270301T091500", "DTEND:20270301T110000", "SUMMARY:Tea\\, cake\\; and\\nmore \\\\ less", "LOCATION:  Room\\, 3  ", "DESCRIPTION:a")).events;
  assert.equal(one.title, "Tea, cake; and more \\ less"); assert.equal(one.room, "Room, 3");
  // control characters, marks that turn the text around; joined emoji stay whole
  assert.equal(cleanText("a\u0000b\u202ec\u2066d\u200fe\u0007\tf\u007f", 50), "abcde f"); assert.equal(cleanText("👩‍🍳 cook", 50), "👩‍🍳 cook"); assert.equal(cleanText("🙂🙂🙂🙂", 2), "🙂🙂"); assert.equal(cleanText("x".repeat(9999), 200).length, 200);
  // a letter cut in two by the fold, as some programs do it; old Windows letters; UTF-16
  const umlaut = new TextEncoder().encode("ü"), cut = new Uint8Array([...new TextEncoder().encode("SUMMARY:K"), umlaut[0], 13, 10, 32, umlaut[1], ...new TextEncoder().encode("che\r\nX:1")]);
  assert.deepEqual(linesOf(textOf(cut.buffer)), ["SUMMARY:Küche", "X:1"]); assert.equal(textOf(new Uint8Array([75, 0xfc, 99, 104, 101]).buffer), "Küche"); assert.equal(textOf(new Uint8Array([0xff, 0xfe, 75, 0, 0xfc, 0]).buffer), "Kü");
  assert.deepEqual(linesOf(fold(`SUMMARY:${"ä".repeat(200)}`)), [`SUMMARY:${"ä".repeat(200)}`]);
}

/* ---- Dates: with and without a time zone, whole days, lengths, nights ---- */
{
  const at = (...lines) => times(read(event(...lines, "SUMMARY:x")));
  assert.deepEqual(at("DTSTART:20270301T091500", "DTEND:20270301T110000"), ["2027-03-01 09:15-11:00"]);
  assert.deepEqual(at("DTSTART:20270301T081500Z", "DTEND:20270301T100000Z"), ["2027-03-01 09:15-11:00"]); assert.deepEqual(at("DTSTART:20270601T071500Z", "DTEND:20270601T090000Z"), ["2027-06-01 09:15-11:00"], "summer time");
  assert.deepEqual(at("DTSTART;TZID=Europe/Zurich:20270301T091500", "DTEND;TZID=Europe/Zurich:20270301T110000"), ["2027-03-01 09:15-11:00"]);
  assert.deepEqual(at("DTSTART;TZID=America/New_York:20270301T091500", "DTEND;TZID=America/New_York:20270301T110000"), ["2027-03-01 15:15-17:00"]);
  assert.deepEqual(at("DTSTART;TZID=America/New_York:20270316T091500", "DURATION:PT1H"), ["2027-03-16 14:15-15:15"], "America changes its clocks 2 weeks earlier"); assert.deepEqual(at("DTSTART;TZID=America/New_York:20270314T033000", "DURATION:PT1H"), ["2027-03-14 08:30-09:30"], "just after the change");
  assert.deepEqual(at("DTSTART;TZID=W. Europe Standard Time:20270301T091500", "DURATION:PT1H"), ["2027-03-01 09:15-10:15"]); assert.deepEqual(at('DTSTART;TZID="/example.org/20270101_1/Europe/London":20270301T091500', "DURATION:PT1H"), ["2027-03-01 10:15-11:15"]);
  assert.deepEqual(at("DTSTART;TZID=Asia/Tokyo:20270302T030000", "DURATION:PT1H"), ["2027-03-01 19:00-20:00"], "another day there");
  const named = read(["BEGIN:VTIMEZONE", "TZID:My Zone", "X-LIC-LOCATION:Europe/London", "END:VTIMEZONE"], event("DTSTART;TZID=My Zone:20270301T091500", "DURATION:PT1H")); assert.deepEqual(times(named), ["2027-03-01 10:15-11:15"]); assert.equal(named.zones, 0);
  const strange = read(event("DTSTART;TZID=Moon/Crater:20270301T091500", "DURATION:PT1H")); assert.deepEqual(times(strange), ["2027-03-01 09:15-10:15"]); assert.equal(strange.zones, 1);
  assert.deepEqual(at("DTSTART;VALUE=DATE:20270301"), ["2027-03-01"]); assert.deepEqual(at("DTSTART;VALUE=DATE:20270301", "DTEND;VALUE=DATE:20270304"), ["2027-03-01", "2027-03-02", "2027-03-03"]); assert.deepEqual(at("DTSTART:20270301"), ["2027-03-01"]);
  assert.deepEqual(at("DTSTART:20270301T000000", "DTEND:20270303T000000"), ["2027-03-01", "2027-03-02"], "Outlook's whole days"); assert.deepEqual(at("DTSTART:20270301T100000", "DTEND:20270303T120000"), ["2027-03-01", "2027-03-02", "2027-03-03"]);
  assert.deepEqual(at("DTSTART:20270301T220000", "DTEND:20270302T020000"), ["2027-03-01 22:00-26:00"]); assert.deepEqual(at("DTSTART:20270301T091500"), ["2027-03-01 09:15-09:15"]); assert.deepEqual(at("DTSTART:20270301T091500", "DTEND:20270301T080000"), ["2027-03-01 09:15-09:15"]);
  for (const [length, end] of [["PT45M", "10:00"], ["PT1H30M", "10:45"], ["P0DT2H", "11:15"], ["PT3600S", "09:15"], ["nonsense", "09:15"]]) assert.deepEqual(at("DTSTART:20270301T091500", `DURATION:${length}`), [`2027-03-01 09:15-${end}`]);
  assert.deepEqual(at("DTSTART;VALUE=DATE:20270301", "DURATION:P1W").length, 7); assert.deepEqual(at("DTSTART:20270328T013000", "DTEND:20270328T033000"), ["2027-03-28 01:30-03:30"]);
  // an alarm has a text and a length of its own
  const alarm = read(event("DTSTART:20270301T091500", "BEGIN:VALARM", "DURATION:PT5H", "DESCRIPTION:Alarm", "SUMMARY:Alarm", "END:VALARM", "SUMMARY:Knitting", "DTEND:20270301T110000")); assert.deepEqual(times(alarm), ["2027-03-01 09:15-11:00"]); assert.equal(alarm.events[0].title, "Knitting"); assert.equal(alarm.events[0].text, "");
}

/* ---- Repetitions ---- */
{
  assert.deepEqual(days(lesson("FREQ=WEEKLY;COUNT=3")), ["2027-03-01", "2027-03-08", "2027-03-15"]); assert.deepEqual(days(lesson("FREQ=WEEKLY;INTERVAL=2;COUNT=3")), ["2027-03-01", "2027-03-15", "2027-03-29"]);
  assert.deepEqual(days(lesson("FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270310")), ["2027-03-01", "2027-03-03", "2027-03-08", "2027-03-10"], "a day as the end counts"); assert.deepEqual(days(lesson("FREQ=WEEKLY;BYDAY=WE,MO;UNTIL=20270310T091459")).length, 3, "an end before the lesson doesn't");
  assert.deepEqual(days(lesson("FREQ=WEEKLY;UNTIL=20270308T081500Z")), ["2027-03-01", "2027-03-08"], "the end in UTC"); assert.deepEqual(days(lesson("FREQ=WEEKLY;UNTIL=20270308T081400Z")), ["2027-03-01"]);
  // the example of RFC 5545 for WKST: the same rule with another first day of the week
  assert.deepEqual(days(lesson("FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=MO", "20270302T091500")), ["2027-03-02", "2027-03-07", "2027-03-16", "2027-03-21"]); assert.deepEqual(days(lesson("FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=SU", "20270302T091500")), ["2027-03-02", "2027-03-14", "2027-03-16", "2027-03-28"]);
  assert.deepEqual(days(lesson("FREQ=DAILY;COUNT=3")), ["2027-03-01", "2027-03-02", "2027-03-03"]); assert.deepEqual(days(lesson("FREQ=DAILY;INTERVAL=3;UNTIL=20270308")), ["2027-03-01", "2027-03-04", "2027-03-07"]); assert.deepEqual(days(lesson("FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR;COUNT=7")).at(-1), "2027-03-09");
  assert.deepEqual(days(lesson("FREQ=MONTHLY;COUNT=3", "20270131T091500")), ["2027-01-31", "2027-03-31", "2027-05-31"], "months without a 31st are left out"); assert.deepEqual(days(lesson("FREQ=MONTHLY;BYDAY=1MO;COUNT=3")), ["2027-03-01", "2027-04-05", "2027-05-03"]);
  assert.deepEqual(days(lesson("FREQ=MONTHLY;BYDAY=-1FR;COUNT=3", "20270326T091500")), ["2027-03-26", "2027-04-30", "2027-05-28"]); assert.deepEqual(days(lesson("FREQ=MONTHLY;BYMONTHDAY=1,-1;COUNT=4")), ["2027-03-01", "2027-03-31", "2027-04-01", "2027-04-30"]); assert.deepEqual(days(lesson("FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=3", "20270331T091500")), ["2027-03-31", "2027-04-30", "2027-05-31"], "the last working day");
  assert.deepEqual(days(lesson("FREQ=YEARLY;COUNT=9", "20270301T091500")), ["2027-03-01", "2028-03-01", "2029-03-01"], "not much further than two years"); assert.deepEqual(days(lesson("FREQ=YEARLY;BYMONTH=3,5;BYDAY=2TU;COUNT=3", "20270309T091500")), ["2027-03-09", "2027-05-11", "2028-03-14"]); assert.deepEqual(days(lesson("FREQ=YEARLY;BYDAY=20MO;COUNT=2", "20270517T091500")), ["2027-05-17", "2028-05-15"]);
  // an old rule without an end: only the part that can matter, and it doesn't start to count anew
  const old = days(lesson("FREQ=WEEKLY;INTERVAL=2", "19990104T091500")); assert.ok(old[0] >= "2025-11-01" && old[0] <= "2025-12-03" && old.at(-1) <= "2029-03-10" && old.length < 100); assert.ok(old.every((d) => (toDay(...d.split("-").map(Number)) - toDay(1999, 1, 4)) % 14 === 0));
  assert.ok(days(lesson("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA,SU", "19990104T091500"))[0] <= "2025-11-19", "a part of the first week is missing");
  const monthly = days(lesson("FREQ=MONTHLY;INTERVAL=5", "19990104T091500")); assert.ok(monthly.length > 5 && monthly.every((d) => d.endsWith("-04") && ((+d.slice(0, 4) - 1999) * 12 + +d.slice(5, 7) - 1) % 5 === 0));
  // over the change of the clocks a lesson stays at its time, one in UTC doesn't
  assert.deepEqual([...new Set(times(lesson("FREQ=WEEKLY;COUNT=8")).map((t) => t.slice(11)))], ["09:15-11:00"]); assert.deepEqual([...new Set(times(lesson("FREQ=WEEKLY;COUNT=8", "20270301T081500Z")).map((t) => t.slice(11)))], ["09:15-11:00", "10:15-12:00"]);
  // single days taken out or added
  assert.deepEqual(days(lesson("FREQ=WEEKLY;COUNT=4", undefined, "EXDATE:20270308T091500,20270322T091500")), ["2027-03-01", "2027-03-15"]); assert.deepEqual(days(lesson("FREQ=WEEKLY;COUNT=3", undefined, "EXDATE:20270301T091500", "EXDATE;VALUE=DATE:20270315")), ["2027-03-08"]);
  assert.deepEqual(days(lesson("FREQ=WEEKLY;COUNT=3", undefined, "EXDATE:20270308T081500Z")), ["2027-03-01", "2027-03-15"], "taken out in another time zone"); assert.deepEqual(times(lesson("", undefined, "RDATE:20270304T100000", "RDATE;VALUE=PERIOD:20270305T110000/PT5H")), ["2027-03-01 09:15-11:00", "2027-03-04 10:00-11:45", "2027-03-05 11:00-12:45"]);
  // a lesson of a series that was moved, and one that was cancelled
  const series = event("UID:1", "DTSTART:20270301T091500", "DTEND:20270301T110000", "RRULE:FREQ=WEEKLY;COUNT=4", "SUMMARY:Knitting"), moved = event("UID:1", "RECURRENCE-ID:20270308T091500", "DTSTART:20270309T140000", "DTEND:20270309T150000", "SUMMARY:Knitting"), off = event("UID:1", "RECURRENCE-ID;TZID=Europe/Zurich:20270315T091500", "DTSTART:20270315T091500", "STATUS:CANCELLED", "SUMMARY:Knitting");
  for (const order of [[series, moved, off], [off, moved, series]]) assert.deepEqual(times(read(...order)), ["2027-03-01 09:15-11:00", "2027-03-09 14:00-15:00", "2027-03-22 09:15-11:00"]);
  assert.equal(read(event("DTSTART:20270301T091500", "STATUS:CANCELLED")).why, "noevents"); assert.equal(times(read(event("UID:2", "DTSTART:20270301T091500", "SUMMARY:a"), event("UID:2", "DTSTART:20270302T091500", "SUMMARY:b"))).length, 2);
  // what can't be read: the first day stays, and it is counted
  for (const rule of ["FREQ=HOURLY;COUNT=5", "FREQ=WEEKLY;BYWEEKNO=3", "FREQ=WEEKLY;BYDAY=XX", "FREQ=WEEKLY;UNTIL=soon", "FREQ=WEEKLY;COUNT=0", "FREQ=DAILY;BYHOUR=8,10", "nonsense"]) { const r = lesson(rule); assert.deepEqual(days(r), ["2027-03-01"], rule); assert.equal(r.rules, 1, rule); }
  assert.equal(days(lesson("FREQ=DAILY;BYHOUR=9;BYMINUTE=15;BYSECOND=0;COUNT=2;X-OWN=1")).length, 2);
}

/* ---- Files that are broken, too big or endless: said plainly, and quickly ---- */
{
  const why = (text) => readCalendar(text, TODAY).why, one = event("DTSTART:20270301T091500", "SUMMARY:x"), cal = calendar(one);
  assert.equal(why(""), "empty"); assert.equal(why("  \r\n "), "empty"); assert.equal(why("<!DOCTYPE html><title>Log in</title>"), "nocalendar"); assert.equal(why("PK\u0003\u0004"), "nocalendar"); assert.equal(why("BEGIN:VCARD\r\nEND:VCARD"), "nocalendar"); assert.equal(why(calendar([])), "noevents");
  for (const part of [cal.slice(0, -20), cal.replace("END:VCALENDAR", ""), cal.replace("END:VEVENT\r\n", ""), file.slice(0, 5000), file.slice(0, file.length / 2)]) assert.equal(why(part), "cut", "a file that stops in the middle");
  assert.equal(why(calendar(event("SUMMARY:no date"))), "unreadable"); assert.equal(why(calendar(event("DTSTART:20270230T091500"))), "unreadable"); assert.equal(why(calendar(event("DTSTART:20270301T250000"))), "unreadable"); assert.equal(why(calendar(event("DTSTART:20200301T091500"))), "old");
  assert.equal(read(one, event("DTSTART:soon")).skipped, 1);
  const quick = (what, text, says) => { const t = performance.now(), r = readCalendar(text, TODAY), ms = performance.now() - t; assert.equal(r.why, says, what); assert.ok(ms < 8000, `${what}: ${Math.round(ms)} ms`); return r; };
  quick("endless rules", calendar(Array.from({ length: 3000 }, (_, i) => event(`DTSTART:20270301T0${i % 10}1500`, "RRULE:FREQ=DAILY")).flat()), "many");
  quick("a rule from the year 1", calendar(event("DTSTART:00010101T080000", "RRULE:FREQ=DAILY;COUNT=99999999")), "old"); quick("rules without a day", calendar(Array.from({ length: 5000 }, () => event("DTSTART:20270301T080000", "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=31;COUNT=9")).flat()), undefined);
  quick("long years", calendar(Array.from({ length: 5000 }, () => event("DTSTART:00010101T080000", "RRULE:FREQ=YEARLY;BYDAY=53MO;COUNT=9999")).flat()), "many"); quick("too many events", calendar(Array.from({ length: 21000 }, () => one).flat()), "many"); quick("dates without an end", calendar(event("DTSTART:20270301T091500", `EXDATE:${"20270301T091500Z,".repeat(40000)}`)), "many");
  const long = quick("one long line", calendar(event("DTSTART:20270301T091500", `SUMMARY:${"(V) ".repeat(BYTES_MOST / 8)}`, `DESCRIPTION:LE Nr. ${" ".repeat(1e5)}${"http://".repeat(1e5)}`)), undefined); assert.ok(long.events[0].title.length <= 200 && long.events[0].text.length <= 2000);
  quick("only folds", `BEGIN:VCALENDAR${"\r\n ".repeat(1e6)}`, "cut"); quick("quotes and semicolons", calendar(event(`DTSTART${";a=\"".repeat(1e5)}:1`, "DTSTART:20270301T091500")), undefined);
}

/* ---- ETH's titles ---- */
{
  const title = (text, isEth = true) => Object.values(readTitle(text, isEth));
  assert.deepEqual(title("Kites (für alle) (U) Q. Muster"), ["Kites (für alle)", "U", "Q. Muster"]); assert.deepEqual(title("Kites (V) and Tea (P) Q. Muster/ B. Erfunden"), ["Kites (V) and Tea", "P", "Q. Muster, B. Erfunden"]);
  assert.deepEqual(title("Kites (V)"), ["Kites", "V", ""]); assert.deepEqual(title("Kites"), ["Kites", "", ""]); assert.deepEqual(title("(V) Q. Muster"), ["(V) Q. Muster", "", ""]); assert.deepEqual(title("Kites (X) (v) Muster"), ["Kites (X) (v) Muster", "", ""]);
  assert.deepEqual(title("Kites (G) Q. Muster"), ["Kites", "G", "Q. Muster"]); assert.deepEqual(title("Lunch (S) table", false), ["Lunch (S) table", "", ""]); assert.deepEqual(title("Kites (V) Q. Muster (G)"), ["Kites", "V", "Q. Muster (G)"]);
}

/* ---- Links: only http and https ---- */
{
  assert.equal(safeLink("Hauptlink: https://example.org/a?b=1&c=2"), "https://example.org/a?b=1&c=2"); assert.equal(safeLink("see (https://example.org/a)."), "https://example.org/a"); assert.equal(safeLink("http://example.org"), "http://example.org/");
  for (const no of ["", null, "javascript:alert(1)", "data:text/html,x", "java\nscript:alert(1)", "vbscript:x", "file:///etc/passwd", "//example.org", "https://", "https://kim:secret@example.org/", `https://example.org/${"a".repeat(600)}`, "http://%"]) assert.equal(safeLink(no), "", String(no));
  assert.equal(safeLink("javascript:alert(1)//https://example.org/x"), "https://example.org/x", "only the address itself is taken"); assert.equal(safeLink('https://example.org/"onclick="alert(1)'), "https://example.org/"); assert.equal(safeLink("https://example.org/<b>"), "https://example.org/");
}

/* ---- Normal calendars: no types, no numbers ---- */
{
  const plain = toSlots(read(event("DTSTART;TZID=Europe/Zurich:20270301T180000", "DURATION:PT1H30M", "RRULE:FREQ=WEEKLY;COUNT=6", "SUMMARY:Choir", "LOCATION:Town hall\\, 2nd floor", "URL:https://example.org/choir"), event("DTSTART;VALUE=DATE:20270315", "DTEND;VALUE=DATE:20270318", "SUMMARY:Holidays"), event("DTSTART:20270310T080000Z", "DTEND:20270310T090000Z", "SUMMARY:")).events);
  assert.deepEqual(plain.map((s) => [s.name, s.type, s.wd, s.dates.length, s.room, s.course]), [["Holidays", "", null, 3, "", "name:holidays"], ["Choir", "", 0, 6, "Town hall, 2nd floor", "name:choir"], ["", "", 2, 1, "", "name:"]]);
  // what only a later lesson of a slot says counts for all of it
  const [late] = toSlots(read(event("DTSTART:20270301T091500", "SUMMARY:Knots (V)"), event("DTSTART:20270308T091500", "SUMMARY:Knots (V) Q. Muster", "DESCRIPTION:https://example.org/knots")).events); assert.deepEqual([late.who, late.link, late.dates.length], ["Q. Muster", "https://example.org/knots", 2]);
  assert.equal(plain[1].link, "https://example.org/choir"); assert.deepEqual(choices(plain), []);
}

/* ---- Which exercise times ---- */
{
  const ask = choices(slots); assert.deepEqual(ask.map((a) => `${a.name.slice(0, 5)} ${a.type}: ${a.times.map((t) => `${t.wd} ${t.start} ${t.rooms}`).join("; ")}`), ["Kite  U: 1 495 ; 1 495 ML F 36; 3 555 ", "Histo U: 2 555 ; 4 555 ", "Robot P: 3 735 ; 4 735 "]);
  const slot = (room, dates, more) => ({ key: `${room}${dates}`, course: "c", type: "U", wd: 0, start: 555, end: 660, name: "c", room, dates, ...more });
  // the same time that gets another room in the middle is one time, two groups at the same time are two
  assert.deepEqual(choices([slot("A", ["2027-03-01"]), slot("B", ["2027-03-08"])]), []); assert.deepEqual(choices([slot("A", ["2027-03-01"]), slot("B", ["2027-03-08"]), slot("", ["2027-03-02"], { wd: 1 })])[0].times.map((t) => t.rooms), [["A", "B"], [""]]); assert.equal(choices([slot("A", ["2027-03-01"]), slot("B", ["2027-03-01"])]).length, 1);
}

/* ---- An older and a newer file ---- */
{
  const later = toSlots(readCalendar(exampleFile({ later: true }), TODAY).events), { pairs, changes } = compare(slots, later), said = changes.map((c) => `${c.kind}: ${(c.was ?? c.now).name.slice(0, 5)} ${(c.was ?? c.now).type}`);
  assert.deepEqual(said.sort(), ["dates: Snowb V", "gone: Tea,  V", "moved: Histo V", "new: Paper V", "room: Kite  U"]);
  assert.equal(pairs.size, 15); assert.equal(pairs.get("no:999-0101-10L|U|3|555-660|"), "no:999-0101-10L|U|3|555-660|cab h 56"); const moved = changes.find((c) => c.kind === "moved"); assert.deepEqual([moved.was.start, moved.now.start], [735, 975]); assert.deepEqual([changes.find((c) => c.kind === "dates").plus, changes.find((c) => c.kind === "dates").minus], [0, 1]);
  assert.deepEqual(compare(slots, toSlots(readCalendar(exampleFile(), TODAY).events)).changes, []); assert.equal(compare(slots, []).changes.length, slots.length); assert.equal(compare([], slots).pairs.size, 0);
  const slot = (wd, room, dates, start = 555) => ({ key: [wd, start, room].join("|"), course: "c", type: "U", wd, start, end: start + 105, name: "c", room, dates }), D = ["2027-03-01", "2027-03-08", "2027-03-15"];
  // two groups at the same time: the one with a room stays the one with a room, the other one gets one
  const two = compare([slot(0, "", D), slot(0, "A", D)], [slot(0, "A", D), slot(0, "B", D)]); assert.deepEqual([...two.pairs], [["0|555|A", "0|555|A"], ["0|555|", "0|555|B"]]);
  // two that both could be it: the one with more lessons on the same days
  const near = compare([slot(0, "", D)], [slot(0, "A", ["2027-05-03"]), slot(0, "B", D)]); assert.deepEqual([...near.pairs], [["0|555|", "0|555|B"]]);
  // another room and a lesson less: both are said
  const both = compare([slot(0, "", D)], [slot(0, "A", D.slice(1))]).changes; assert.deepEqual(both.map((c) => [c.kind, c.plus, c.minus]), [["room", undefined, undefined], ["dates", 0, 1]]);
  // several times left on both sides: no guess which one became which
  const many = compare([slot(0, "", D), slot(1, "", D)], [slot(2, "", D), slot(3, "", D)]); assert.equal(many.pairs.size, 0); assert.deepEqual(many.changes.map((c) => c.kind), ["new", "new", "gone", "gone"]); assert.equal(compare([slot(0, "", D), slot(1, "", D)], [slot(2, "", D)]).pairs.size, 0); assert.equal(compare([slot(2, "", D)], [slot(0, "", D), slot(1, "", D)]).pairs.size, 0);
  // a part of the lessons gets another room: it is like the time it was taken from
  const part = compare([slot(0, "A", D)], [slot(0, "A", D.slice(0, 2)), slot(0, "B", D.slice(2))]); assert.deepEqual([...part.like], [["0|555|B", "0|555|A"]]); assert.equal(compare([slot(0, "A", D)], [slot(0, "A", D), slot(0, "B", D)]).like.size, 0);
}

/* ---- By hand ---- */
assert.deepEqual(weeklyDates({ wd: 2, from: "2027-03-01", to: "2027-03-20" }), ["2027-03-03", "2027-03-10", "2027-03-17"]); assert.deepEqual(weeklyDates({ wd: 0, from: "2027-03-01", to: "2027-03-31", every: 2 }), ["2027-03-01", "2027-03-15", "2027-03-29"]);
assert.deepEqual(weeklyDates({ wd: 0, from: "2027-03-02", to: "2027-03-01" }), []); assert.deepEqual(weeklyDates({ wd: 0, from: "", to: "x" }), []); assert.equal(weeklyDates({ wd: 0, from: "2000-01-01", to: "9999-12-31" }).length, 200);

/* ---- The week view: days, hours, side by side ---- */
{
  const on = (...dates) => (date) => dates.includes(date);
  assert.deepEqual(daysOf("2027-03-01", on()).length, 5); assert.equal(daysOf("2027-03-01", on("2027-03-06")).at(-1), "2027-03-06"); assert.equal(daysOf("2027-03-01", on("2027-03-07")).length, 7);
  assert.equal(weekToOpen("2026-12-24", "2027-02-23", on()), "2027-02-22", "before the semester its first week"); assert.equal(weekToOpen("2027-03-04", "2027-02-22", on()), "2027-03-01"); assert.equal(weekToOpen("2027-03-06", "2027-02-22", on()), "2027-03-08", "at the weekend the next one");
  assert.equal(weekToOpen("2027-03-06", "2027-02-22", on("2027-03-06")), "2027-03-01"); assert.equal(weekToOpen("2027-03-06", "2027-02-22", on("2027-03-07")), "2027-03-01"); assert.equal(weekToOpen("2027-03-07", "2027-02-22", on("2027-03-06")), "2027-03-08"); assert.equal(weekToOpen("2027-03-04", null, on()), "2027-03-01"); assert.equal(weekToOpen("2027-02-21", "2027-02-22", on()), "2027-02-22");
  assert.deepEqual(hoursOf([]), { from: 8, to: 18 }); assert.deepEqual(hoursOf([{ start: 435, end: 500 }, { start: 1035, end: 1140 }]), { from: 7, to: 19 }); assert.deepEqual(hoursOf([{ start: 1320, end: 1560 }]), { from: 8, to: 24 }); assert.deepEqual(hoursOf([{ start: 0, end: 0, allDay: true }]), { from: 8, to: 18 });
  const at = (start, end) => ({ start, end }), look = (...L) => sideBySide(L).map((g) => `${g.cols}: ${g.items.map((x) => `${x.lesson.start}@${x.col}+${x.span}`).join(" ")}`);
  assert.deepEqual(look(at(540, 600), at(600, 660)), ["1: 540@0+1", "1: 600@0+1"], "one after the other"); assert.deepEqual(look(at(540, 600), at(540, 600), at(540, 600)), ["3: 540@0+1 540@1+1 540@2+1"]);
  assert.deepEqual(look(at(540, 720), at(540, 600), at(600, 660), at(660, 720)), ["2: 540@0+1 540@1+1 600@1+1 660@1+1"]); assert.deepEqual(look(at(540, 720), at(540, 600), at(540, 600), at(630, 720)), ["3: 540@0+1 540@1+1 540@2+1 630@1+2"], "it takes the free place beside it");
  assert.deepEqual(look(at(540, 540), at(550, 600)), ["2: 540@0+1 550@1+1"], "a lesson without a length still needs a place");
  // skipped ones stand to the right of the ones somebody goes to, so they go behind the arrow first
  const off = (start, end) => ({ ...at(start, end), isSkipped: true }); assert.deepEqual(look(off(540, 660), at(555, 660)), ["2: 555@0+1 540@1+1"]); assert.deepEqual(look(off(540, 600), at(600, 660)), ["1: 540@0+1", "1: 600@0+1"], "nothing beside it: the whole width"); assert.deepEqual(look(off(540, 720), at(540, 600), at(630, 720)), ["2: 540@0+1 630@0+1 540@1+1"]);
  assert.deepEqual(look(at(540, 600), at(570, 720), off(630, 720)), ["3: 540@0+1 570@1+1 630@2+1"], "it never stands before one that overlaps it"); const [many] = sideBySide([off(540, 660), off(540, 660), at(550, 660), at(560, 660)]); assert.deepEqual(inView(many, 2, 0).items.map((x) => x.lesson.start), [550, 560]); assert.deepEqual(inView(many, 1, 0).items.map((x) => x.lesson.start), [550]);
  const [three] = sideBySide([at(540, 720), at(550, 600), at(560, 600)]), seen = (first) => inView(three, 2, first); assert.deepEqual(seen(0).items.map((x) => [x.lesson.start, x.left, x.width]), [[540, 0, .5], [550, .5, .5]]); assert.deepEqual(seen(1).items.map((x) => x.lesson.start), [550, 560]); assert.equal(seen(9).first, 1); assert.equal(seen(0).more, 1); assert.equal(inView(three, 3, 0).more, 0);
}

/* ---- What is kept in the browser ---- */
const mem = new Map(), heard = []; let isFull = false;
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem(k, v) { if (isFull) throw new DOMException("full", "QuotaExceededError"); mem.set(k, v); }, removeItem: (k) => mem.delete(k) };
globalThis.addEventListener = (name, run) => heard.push([name, run]);
const T = await import("../site/js/timetable/data.js");
{
  const kept = () => mem.get("lessons"), take = (text) => T.takeFile(bytes(text), TODAY), KITES = "no:999-0101-10L", TUE = `${KITES}|U|1|495-600|ml f 36`, THU = `${KITES}|U|3|555-660|`, LAB = "no:999-0505-10L|P|3|735-960|";
  const names = (date) => T.lessonsOn(date).map((x) => `${x.name.split(" ")[0]} ${x.type} ${x.room || "-"}`);
  assert.equal(T.hasTimetable(), false); assert.deepEqual([T.firstDay(), T.lastDay(), T.dayFrom("2027-01-01")], [null, null, null]); assert.deepEqual(T.lessonsOn("2027-02-23"), []);
  // a broken file changes nothing, also not later
  for (const [text, why] of [["", "empty"], ["<html>", "nocalendar"], [exampleFile().slice(0, 9000), "cut"], [calendar([]), "noevents"]]) assert.deepEqual(take(text), { why }); assert.deepEqual(T.takeFile(new ArrayBuffer(BYTES_MOST + 1), TODAY), { why: "big" }); assert.equal(kept(), undefined);
  isFull = true; assert.deepEqual(take(exampleFile()), { why: "full" }); assert.equal(T.hasTimetable(), false); isFull = false;
  const first = take(exampleFile()); assert.deepEqual({ ...first }, { isFirst: true, lessons: 182, skipped: 0, rules: 0, zones: 0, changes: [] });
  assert.deepEqual([T.firstDay(), T.lastDay(), T.slotsKept().length, T.courses().length], ["2027-02-22", "2027-06-04", 16, 6]); assert.equal(T.dayFrom("2027-03-27"), "2027-04-05"); assert.equal(T.dayFrom("2027-04-05", -1), "2027-03-26"); assert.equal(new Set(T.courses().map((c) => c.color)).size, 6, "each course has a color of its own"); assert.equal(T.freeColor(), 7);
  assert.deepEqual(names("2027-02-23"), ["Kite U -", "Kite U ML F 36", "History V HG E 3", "Juggling V CHN C 14"]); const day = kept(); assert.deepEqual(take(exampleFile().slice(0, 9000)), { why: "cut" }); assert.equal(kept(), day);
  // which exercise times: nothing chosen shows all, one chosen hides the others, the last one taken away shows all again
  const [kites, cheese, robots] = T.asks(); assert.deepEqual([kites.isAsked, kites.isNew, kites.times.map((t) => t.isOn)], [false, false, [false, false, false]]);
  assert.ok(T.chooseTime(kites.id, 1, true)); assert.deepEqual(T.asks()[0].times.map((t) => t.isOn), [false, true, false]); assert.deepEqual(names("2027-02-23"), ["Kite U ML F 36", "History V HG E 3", "Juggling V CHN C 14"]); assert.deepEqual(names("2027-02-25"), ["Robot P -", "Snowball V HCI G 7"]);
  T.chooseTime(kites.id, 2, true); assert.deepEqual(names("2027-02-25"), ["Kite U -", "Robot P -", "Snowball V HCI G 7"]); T.chooseTime(kites.id, 2, false); T.chooseTime(kites.id, 1, false); assert.equal(T.asks()[0].isAsked, false); assert.equal(T.slotsKept().length, 16);
  T.chooseNone(cheese.id); assert.equal(T.slotsKept().filter((s) => /Cheese/.test(s.name) && s.type === "U").length, 0); assert.equal(T.asks()[1].isAsked, true); T.chooseAgain(cheese.id); assert.equal(T.asks()[1].isAsked, false); assert.equal(T.chooseTime("nothing", 0, true), false);
  T.chooseTime(kites.id, 1, true); T.chooseTime(cheese.id, 0, true);
  // a slot, a course: hidden, dates, room, color
  T.setSlot(LAB, { from: "2027-03-15", to: "2027-05-01", color: 7 }); assert.deepEqual([T.slotOf(LAB).dates[0], T.slotOf(LAB).dates.at(-1), T.slotOf(LAB).color], ["2027-03-25", "2027-04-22", 7]); T.setSlot(LAB, { from: "nonsense", color: 99 }); assert.deepEqual([T.slotOf(LAB).dates[0], T.slotOf(LAB).color], ["2027-02-25", T.courses().find((c) => /Robot/.test(c.name)).color]); T.setSlot(LAB, { to: "" });
  assert.ok(T.setRoom(LAB, "  HG   E 7 ")); assert.equal(T.slotOf(LAB).room, "HG E 7"); assert.equal(T.lessonsOn("2027-02-25").at(-2).room, "HG E 7"); assert.equal(T.setRoom("nothing", "HG E 7"), false); T.setRoom(TUE, "CAB G 11"); assert.equal(T.slotOf(TUE).room, "CAB G 11"); T.setRoom(TUE, "ML F 36"); assert.equal(JSON.parse(kept()).picks[TUE].room, undefined, "the room of the file isn't a choice"); T.setRoom(TUE, "");
  T.setCourse(KITES, { hide: true, color: 3, to: "2027-04-30" }); assert.equal(T.slotsKept().some((s) => s.course === KITES), false); assert.equal(T.courses().at(-1).course, KITES); T.setCourse(KITES, { hide: false }); assert.deepEqual([T.slotOf(TUE).color, T.slotOf(TUE).dates.at(-1), T.slotOf(TUE).isHidden], [3, "2027-04-27", false]);
  // by hand
  const own = { name: " Chess  club ", type: "", who: "", room: "", wd: 2, start: 1080, end: 1170, from: "2027-03-01", to: "2027-03-31", every: 2, color: 5, link: "javascript:alert(1)" }, key = T.saveOwn(own); assert.equal(key, "own:1"); assert.deepEqual([T.slotOf(key).name, T.slotOf(key).dates, T.slotOf(key).color, T.slotOf(key).link], ["Chess club", ["2027-03-03", "2027-03-17", "2027-03-31"], 5, ""]);
  assert.equal(T.courses().find((c) => c.name === "Chess club").color, 5, "its card has another color than its lessons");
  assert.deepEqual(T.lessonsOn("2027-03-17").at(-1).key, key); T.setRoom(key, "HG D 1.1"); assert.equal(T.slotOf(key).room, "HG D 1.1"); assert.equal(T.saveOwn({ ...own, name: "Chess", wd: 3, every: 1 }, "1"), key); assert.equal(T.slotOf(key).dates.length, 4); assert.equal(T.saveOwn({ ...own, name: "history of cheese" }), "own:2"); assert.equal(T.slotOf("own:2").course, "no:999-0202-00L", "the same name is the same course");
  for (const [bad, field] of [[{ name: " " }, "name"], [{ wd: null }, "wd"], [{ start: NaN }, "start"], [{ end: 1000 }, "end"], [{ from: "" }, "from"], [{ to: "2027-02-30" }, "to"], [{ to: "2027-02-01" }, "to"]]) { assert.deepEqual(Object.keys(T.mistakesOf({ ...own, ...bad })), [field]); assert.equal(T.saveOwn({ ...own, ...bad }), ""); } T.deleteOwn("own:2"); assert.equal(T.ownOf("own:2"), null); assert.equal(T.usualSpan("2027-01-01").to, "2027-06-04");
  // a newer file: the choices stay, also where a room came or a lecture moved; a typed room goes once the file has one
  T.setRoom(THU, "ETZ E 9"); T.setSlot(THU, { hide: false }); T.setSlot("no:999-0202-00L|V|1|735-840|hg e 3", { color: 8 }); const old = kept(), newer = take(exampleFile({ later: true }));
  assert.deepEqual(newer.changes.map((c) => c.kind).sort(), ["dates", "gone", "moved", "new", "room"]); assert.equal(T.news().n, 5); assert.deepEqual(T.asks()[0].times.map((t) => t.isOn), [false, true, true]); assert.equal(T.slotOf(`${KITES}|U|3|555-660|cab h 56`).room, "CAB H 56"); assert.equal(T.slotOf("no:999-0202-00L|V|1|975-1080|hg e 3").color, 8); assert.equal(T.slotOf(LAB).room, "HG E 7"); assert.equal(T.slotOf(key).name, "Chess"); assert.equal(T.courses().find((c) => c.course === KITES).color, 3); assert.equal(T.asks()[2].isAsked, false); assert.equal(robots.type, "P");
  assert.ok(T.canTakeBack() && T.takeBack()); assert.equal(kept(), old); assert.equal(T.canTakeBack(), false); assert.equal(T.news(), null); take(exampleFile({ later: true })); T.newsRead(); assert.equal(T.news(), null); assert.deepEqual(take(exampleFile({ later: true })).changes, [], "the same file again changes nothing"); assert.equal(T.news(), null);
  // a newer file has one more exercise time: it is shown and asked for until somebody has seen it, and the older file can still come back
  { const group = (day, n) => event(`DTSTART:202703${day}T091500`, `DTEND:202703${day}T110000`, "SUMMARY:Knots (U) K. Noten", `UID:${n}`), had = mem.get("lessons"); T.deleteAll(); take(calendar([...group("01", 1), ...group("02", 2)])); T.chooseTime(T.asks()[0].id, 0, true); const two = kept(); take(calendar([...group("01", 1), ...group("02", 2), ...group("03", 3)]));
    assert.deepEqual([T.asks()[0].isNew, T.asks()[0].times.map((t) => t.isOn)], [true, [true, false, true]]); assert.equal(T.lessonsOn("2027-03-03").length, 1); T.settleTimes(); assert.deepEqual([T.asks()[0].isNew, T.asks()[0].times.map((t) => t.isOn)], [false, [true, false, true]]); assert.ok(T.canTakeBack()); T.takeBack(); assert.equal(kept(), two); T.settleTimes(); assert.equal(kept(), two); mem.set("lessons", had); heard.find(([name]) => name === "storage")[1]({ key: "lessons" }); }
  // a full browser: false, and everything as it was
  isFull = true; const now = kept(); assert.equal(T.setCourse(KITES, { hide: true }), false); assert.equal(T.slotOf(TUE).isHidden, false); assert.equal(T.saveOwn(own), ""); isFull = false; assert.equal(kept(), now);
  // another tab; what somebody else wrote there; everything deleted
  let ran = 0; const stop = T.watch(() => ran++), [, other] = heard.find(([name]) => name === "storage"); mem.set("lessons", JSON.stringify({ ...JSON.parse(now), slots: [] })); other({ key: "lessons" }); assert.equal(ran, 1); assert.deepEqual(T.slotsAll().map((s) => s.key), [key]); for (const nonsense of ["{", "null", "[]", '{"v":1}', '{"v":1,"slots":[{}],"own":[],"picks":{},"courses":{}}', '{"v":2,"slots":[],"own":[],"picks":{},"courses":{}}']) { mem.set("lessons", nonsense); other({ key: "lessons" }); assert.equal(T.hasTimetable(), false, nonsense); } stop();
  take(exampleFile()); T.deleteAll(); assert.equal(kept(), undefined); assert.equal(T.hasTimetable(), false); assert.equal(T.canTakeBack(), false);
}

/* ---- "Not going": on one date, every week, one exception; hidden, by hand, a full browser, a newer file ---- */
{
  const [, storage] = heard.find(([name]) => name === "storage"), kept = () => mem.get("lessons"), again = () => storage({ key: "lessons" }), take = (text) => T.takeFile(bytes(text), TODAY), D = ["2027-03-01", "2027-03-08", "2027-03-15", "2027-03-22"];
  // the lessons of a file: a slot is [name, dates, from, to, room]
  const file = (...slots) => calendar(slots.flatMap(([name, dates, from = "0915", to = "1100", room = ""], i) => dates.flatMap((date) => { const day = date.replaceAll("-", ""); return event(`DTSTART:${day}T${from}00`, `DTEND:${day}T${to}00`, `SUMMARY:${name} (V) K. Noten`, `LOCATION:${room}`, `UID:${i}-${date}`); })));
  const KNOTS = "name:knots|V|0|555-660|", skipped = () => T.firstDay() && D.filter((date) => T.lessonsOn(date).some((x) => x.course === "name:knots" && x.isSkipped)).map((date) => +date.slice(8)), pick = () => JSON.parse(kept()).picks[KNOTS];
  take(file(["Knots", D], ["Juggling", D, "1000", "1200"]));
  // an old timetable without the marks reads as before, and stays word for word
  const old = kept(); again(); assert.deepEqual([skipped(), T.slotOf(KNOTS).isSkipped, kept()], [[], false, old]);
  // one date, and back
  assert.ok(T.setSkip(KNOTS, D[1], true)); assert.deepEqual([skipped(), pick(), T.slotOf(KNOTS).isSkipped], [[8], { skipOn: [D[1]] }, false]); again(); assert.deepEqual(skipped(), [8], "after a reload"); T.setSkip(KNOTS, D[1], true); assert.deepEqual(pick(), { skipOn: [D[1]] }, "twice is once");
  assert.equal(T.lessonsOn(D[1]).length, 2, "it is still in the list"); assert.ok(T.goAgain(KNOTS, D[1])); assert.deepEqual([skipped(), pick()], [[], undefined]);
  // every week, one exception, the exception taken back, and everything back
  T.setSkip(KNOTS, "", true); assert.deepEqual([skipped(), pick(), T.slotOf(KNOTS).isSkipped], [[1, 8, 15, 22], { skip: true }, true]); T.setSkip(KNOTS, D[2], false); again(); assert.deepEqual([skipped(), pick()], [[1, 8, 22], { skip: true, goOn: [D[2]] }]);
  T.setSkip(KNOTS, D[2], true); assert.deepEqual([skipped(), pick()], [[1, 8, 15, 22], { skip: true }]); T.setSkip(KNOTS, D[2], false); T.goAgain(KNOTS, D[0]); assert.deepEqual([skipped(), pick()], [[], undefined], "an exception means nothing without its rule");
  // a single date stays when every week is taken back from another one, and goes when it is taken back there
  T.setSkip(KNOTS, D[1], true); T.setSkip(KNOTS, "", true); T.goAgain(KNOTS, D[0]); assert.deepEqual(skipped(), [8]); T.setSkip(KNOTS, "", true); T.goAgain(KNOTS, D[1]); assert.deepEqual(skipped(), []);
  T.setSkip(KNOTS, D[1], true); T.setSkip(KNOTS, "", true); T.setSkip(KNOTS, D[2], false); assert.ok(T.goAlways(KNOTS)); assert.deepEqual([skipped(), pick()], [[], undefined], "always means every date");
  // days: with a skipped lesson they still have one; whoever asks where somebody goes gets another answer
  T.setSkip(KNOTS, D[0], true); assert.equal(T.goingFrom(D[0]), D[0]); T.setSkip("name:juggling|V|0|600-720|", D[0], true); assert.deepEqual([T.dayFrom(D[0]), T.goingFrom(D[0]), T.goingFrom(D[1], -1), T.firstDay()], [D[0], D[1], null, D[0]]);
  // hidden wins, and shown again it is still marked; other choices don't touch it; nonsense isn't kept
  T.setSlot(KNOTS, { hide: true }); assert.equal(T.lessonsOn(D[0]).length, 1); T.setSlot(KNOTS, { hide: false }); assert.deepEqual(skipped(), [1]); T.setRoom(KNOTS, "HG E 7"); T.setSlot(KNOTS, { color: 3, skipOn: ["2027-02-30", 5, D[0], D[0]] }); assert.deepEqual(pick().skipOn, [D[0]]); assert.equal(T.setSkip("nothing", D[0], true), false); assert.equal(T.goAgain("nothing", D[0]), false);
  { const now = JSON.parse(kept()); now.picks[KNOTS] = { skipOn: 5, goOn: "x" }; const had = kept(); mem.set("lessons", JSON.stringify(now)); again(); assert.deepEqual(skipped(), []); assert.ok(T.setSkip(KNOTS, D[0], true)); mem.set("lessons", had); again(); }
  // a full browser: nothing changes
  isFull = true; const before = kept(); assert.equal(T.setSkip(KNOTS, "", true), false); assert.equal(T.goAgain(KNOTS, D[0]), false); assert.deepEqual([skipped(), kept()], [[1], before]); isFull = false;

  // a newer file. The same slot; another room; a part with another room, and one room again; another time; gone
  const start = (run) => { T.deleteAll(); take(file(["Knots", D])); run(); }, week = (...L) => L.map((i) => D[i]);
  start(() => T.setSkip(KNOTS, D[1], true)); take(file(["Knots", D], ["Juggling", D])); assert.deepEqual(skipped(), [8]); take(file(["Knots", D, "0915", "1100", "HG E 3"])); assert.deepEqual(skipped(), [8], "another room");
  start(() => { T.setSkip(KNOTS, "", true); T.setSkip(KNOTS, D[3], false); }); take(file(["Knots", week(0, 1)], ["Knots", week(2, 3), "0915", "1100", "HG E 3"])); assert.deepEqual([skipped(), T.slotsKept().map((s) => s.isSkipped)], [[1, 8, 15], [true, true]], "a part with another room"); assert.deepEqual(pick(), { skip: true }, "the exception went with its date");
  start(() => T.setSkip(KNOTS, D[3], true)); take(file(["Knots", week(0, 1)], ["Knots", week(2, 3), "0915", "1100", "HG E 3"])); assert.deepEqual([skipped(), pick()], [[22], undefined]); take(file(["Knots", D])); assert.deepEqual(skipped(), [22], "one room again");
  start(() => { T.setSkip(KNOTS, "", true); T.setSkip(KNOTS, D[1], false); }); take(file(["Knots", ["2027-03-02", "2027-03-09"]])); assert.deepEqual([T.lessonsOn("2027-03-02")[0].isSkipped, T.lessonsOn("2027-03-09")[0].isSkipped, Object.values(JSON.parse(kept()).picks)], [true, true, [{ skip: true }]], "another weekday: every week stays, the dates don't");
  start(() => T.setSkip(KNOTS, D[1], true)); take(file(["Knots", D, "1315", "1500"])); assert.deepEqual(skipped(), [8], "another time on the same day"); take(file(["Knots", ["2027-03-02"]])); assert.deepEqual(JSON.parse(kept()).picks, {}); start(() => T.setSkip(KNOTS, D[1], true)); take(file(["Juggling", D])); assert.deepEqual(JSON.parse(kept()).picks, {}, "gone"); assert.ok(T.takeBack()); assert.deepEqual(skipped(), [8]);
  // two groups at the same time: when one is gone, the other one isn't skipped for it
  T.deleteAll(); take(file(["Knots", D], ["Knots", D, "0915", "1100", "HG E 3"])); T.setSkip(`${KNOTS}hg e 3`, "", true); take(file(["Knots", D])); assert.deepEqual(skipped(), []);

  // by hand: kept through a new file and a change, only dates that are left, and gone with the course
  T.deleteAll(); const own = { name: "Chess", type: "U", who: "", room: "", wd: 0, start: 1080, end: 1170, from: D[0], to: D[3], every: 1, color: 5 }, key = T.saveOwn(own), marks = () => D.map((date) => T.lessonsOn(date).find((x) => x.key === key)?.isSkipped);
  T.setSkip(key, D[1], true); again(); take(file(["Knots", D])); assert.deepEqual(marks(), [false, true, false, false]); T.saveOwn({ ...own, start: 1090 }, "1"); assert.deepEqual(marks(), [false, true, false, false]); T.setSkip(key, "", true); T.setSkip(key, D[3], false); assert.deepEqual(marks(), [true, true, true, false]);
  T.saveOwn({ ...own, wd: 1 }, "1"); assert.deepEqual(JSON.parse(kept()).picks[key], { color: 5, skip: true }); T.deleteOwn(key); assert.deepEqual(JSON.parse(kept()).picks, {}); assert.equal(T.saveOwn(own), key); assert.deepEqual(marks(), [false, false, false, false], "a new course isn't skipped for an old one"); T.deleteAll(); assert.equal(kept(), undefined);
}

/* ---- Nothing of it can get out: no way to send anything in its code, not counted, no words in a reported error ---- */
const at = (path) => readFileSync(new URL(`../site/${path}`, import.meta.url), "utf8"), files = readdirSync(new URL("../site/js/timetable/", import.meta.url)), code = Object.fromEntries(files.map((name) => [name, at(`js/timetable/${name}`)]));
{
  assert.equal(files.length, 10); const all = Object.values(code).join("\n"), known = ["../i18n.js", "../../logic.js", "../../clock.js", "../../focus.js"];
  assert.doesNotMatch(all.replace(/\/\/.*$/gm, ""), /\bfetch\b|sendBeacon|XMLHttpRequest|WebSocket|EventSource|importScripts|\bimport\(|new Image|console\.|document\.cookie|sessionStorage|indexedDB|\bopen\("|postMessage|location\./);
  for (const [, from] of all.matchAll(/^import .* from "([^"]+)"/gm)) assert.ok(known.includes(from) || files.includes(from.slice(2)), `js/timetable/ imports ${from}`);
  assert.deepEqual([...all.matchAll(/localStorage\.\w+\("(\w+)"/g)].map((m) => m[1]).filter((k) => k !== "lessons"), []); for (const other of ["sync.js", "js/feedback/data.js", "js/feedback/main.js", "js/hits/main.js", "js/hits/data.js", "js/login/data.js", "js/service.js", "profiles.js"]) assert.doesNotMatch(at(other), /lessons|timetable\/(?!\b)/, `${other} knows of what is kept`);
  assert.doesNotMatch(all, /throw |new Error\((?!"timetable\.css"\))/, "an error of its own could name something of the file");
  const { errorHit, isPrivate } = await import("../site/js/hits/data.js"), base = "https://x.ch/", hit = (file, text) => errorHit({ error: Object.assign(new Error(text), { stack: `Error: ${text}\n    at a (${base}logic.js:4:1)\n    at b (${base}${file}:9:1)` }) }, base);
  assert.deepEqual(["timetable", "dayplan", "home"].map(isPrivate), [true, true, false]); assert.deepEqual(hit("js/timetable/view.js", "Kite is not a function"), { t: "error", at: "logic.js:4", what: "Error: ?" }); assert.equal(hit("js/dayplan/plan.js", "Kite").what, "Error: ?"); assert.equal(hit("app.js", "x is not a function").what, "Error: x is not a function");
  assert.equal(errorHit({ message: "Kite", filename: `${base}js/timetable/ics.js?v=1`, lineno: 3 }, base).what, "Error: ?");
}

/* ---- Its look: only colors with a name, and every pair can be read ---- */
{
  const css = at("timetable.css"), tokens = at("css/tokens.css"); assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(|hsl/i); for (const [, name] of css.matchAll(/var\(--([\w-]+)/g)) assert.ok(tokens.includes(`--${name}:`) || css.includes(`--${name}:`) || code["view.js"].includes(`--${name}:`), `--${name}`);
  const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; }, contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  for (const [mode, part] of [["light", tokens.split("\n:root[data-mode=dark]")[0]], ["dark", tokens.split("\n:root[data-mode=dark]")[1]]]) { const value = (name) => part.match(new RegExp(`--${name}: (#[0-9a-f]{3,6});`))[1].replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3"); for (let n = 1; n <= T.COLORS; n++) for (const under of [`tt${n}-bg`, "surface"]) assert.ok(contrast(value(`tt${n}`), value(under)) >= 4.5, `${mode}: tt${n} on ${under}`); }
}

/* ---- Texts: every one is used, every button does something ---- */
{
  const { COLOR, TEXT, TYPE, WHY, fill } = await import("../site/js/timetable/texts.js"), others = Object.entries(code).filter(([name]) => name !== "texts.js").map(([, text]) => text).join("\n") + code["texts.js"].split("/* ---- Values")[1];
  assert.deepEqual(Object.keys(TEXT).filter((name) => !new RegExp(`TEXT\\.${name}\\b|\\bt\\("table\\.${name}"`).test(others)), [], "texts nobody shows"); assert.deepEqual([...others.matchAll(/TEXT\.(\w+)/g)].map((m) => m[1]).filter((name) => !(name in TEXT)), [], "texts that are missing"); assert.equal(COLOR.length, T.COLORS); for (const type of T.TYPES) assert.ok(TYPE[type]);
  const quoted = new Set([...others.matchAll(/"(tt[a-z]+)"/g)].map((m) => m[1])), done = `${code["main.js"]}${code["popup.js"]}`, noAction = ["ttfile", "ttred"];
  const acts = [...quoted].filter((name) => !noAction.includes(name) && !new RegExp(`(class|id)="${name}"`).test(others)); assert.ok(acts.length > 20, `${acts.length} buttons`); for (const act of acts) assert.match(done, new RegExp(`\\b${act}\\(b?\\)`), `${act} does nothing`);
  for (const why of ["empty", "nocalendar", "cut", "noevents", "unreadable", "old", "many", "big", "full", "read"]) assert.ok(WHY[why]); assert.equal(fill("{a} {b}", { a: "<b>&\"'" }), "&#60;b&#62;&#38;&#34;&#39; ");
}

console.log("timetable ok");
