// What the pages show during the guided tour: always the same normal Wednesday at 11:00 with a full menu (content.json, made by
// scripts/make_tour_content.mjs), so the tour works on a holiday and at night, too. It has the same files as data/, and app.js
// reads them the same way (load in app.js); its clock stands still meanwhile (showMoment in clock.js).

// The same ?v= as this file (the deploy step stamps it)
const address = () => new URL(`./content.json${new URL(import.meta.url).search}`, import.meta.url);

// The lectures of the one day in the file, on every day of its week: the app knows a day only by its own bookings
const daysAround = (moment) => [-2, -1, 0, 1, 2].map((n) => { const day = new Date(moment); day.setDate(day.getDate() + n); return day.toLocaleDateString("sv"); }); // 2027-05-24
const everyDay = (rooms, moment) => ({ ...rooms, rooms: rooms.rooms.map((r) => ({ ...r, busy: daysAround(moment).flatMap((day) => r.busy.map((span) => span.map((t) => day + t.slice(10)))) })) });

let content = null;
// → { moment: ms, json(path), text(path) } like the site's own files, or null if it can't be loaded: then the tour shows the real data
export async function tourContent() {
  try {
    content ??= await fetch(address()).then((answer) => { if (!answer.ok) throw new Error(`content.json: ${answer.status}`); return answer.json(); });
  } catch (e) { console.warn(e); return null; }
  const fileOf = (path) => content.files[path.replace("data/", "")];
  return {
    moment: +new Date(content.moment),
    json: async (path) => {
      const file = structuredClone(fileOf(path)); if (!file) throw new Error(`${path}: not in the tour`);
      return path === "data/rooms.json" ? everyDay(file, content.moment) : file;
    },
    text: async () => "", // no closures and no exam hours
  };
}
