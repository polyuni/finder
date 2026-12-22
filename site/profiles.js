// Filter profiles: the filters of one page under a name, kept on this device.
// A profile is [name, filters]; the filters are plain values, e.g. { vegan: 1, pork: -1, words: "curry" }.
const KEY = { study: "sprof", rooms: "rprof", mensa: "mprof", trends: "tprof" };
const PRESETS = { mensa: [["Vegan only", { vegan: 1 }], ["Vegetarian", { vegi: 1 }], ["No pork", { pork: -1 }], ["Fish day", { fish: 1 }], ["No meat", { beef: -1, pork: -1, poultry: -1, game: -1 }]] };

const read = (page) => { try { return JSON.parse(localStorage.getItem(KEY[page])) || []; } catch { return []; } };
const write = (page, list) => { try { localStorage.setItem(KEY[page], JSON.stringify(list)); } catch { /* private mode: not kept */ } };

export const profiles = (page) => [
  ...(PRESETS[page] || []).map(([name, filters]) => ({ name, filters })),
  ...read(page).map(([name, filters]) => ({ name, filters, own: true })),
];

// On: the same filters are set. Words to leave out only count when the profile has some of its own.
export function sameFilters(now, saved) {
  const keys = new Set([...Object.keys(now), ...Object.keys(saved)]);
  if (!saved.words) keys.delete("words");
  return [...keys].every((k) => (now[k] || 0) === (saved[k] || 0));
}

// The same name again replaces the profile
export const saveProfile = (page, name, filters) => write(page, [...read(page).filter(([n]) => n !== name), [name, filters]]);
export const dropProfile = (page, name) => write(page, read(page).filter(([n]) => n !== name));
