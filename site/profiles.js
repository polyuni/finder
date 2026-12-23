// Filter profiles: the filters of one page under a name, kept on this device.
// A profile is [name, filters]; the filters are plain values, e.g. { vegan: 1, pork: -1, "no-milk": -1, words: "curry" }.
import { isAllergenKey } from "./allergens.js";

const KEY = { study: "sprof", rooms: "rprof", mensa: "mprof", trends: "tprof" };

const read = (page) => { try { return JSON.parse(localStorage.getItem(KEY[page])) || []; } catch { return []; } };
const write = (page, list) => { try { localStorage.setItem(KEY[page], JSON.stringify(list)); } catch { /* private mode: not kept */ } };

// Food trucks used to be a filter; they are a switch now
export const profiles = (page) => read(page).map(([name, { trucks, ...filters }]) => ({ name, filters })).filter((p) => Object.keys(p.filters).length);

// Words to leave out and allergens only count when the profile has some of its own. Without, they stay as they are:
// a profile from before must not switch an allergy off
const hasAllergens = (filters) => Object.keys(filters).some(isAllergenKey);
const saysNothing = (saved) => (key) => (key === "words" && !saved.words) || (isAllergenKey(key) && !hasAllergens(saved));

// On: the same filters are set
export function sameFilters(now, saved) {
  const keys = [...new Set([...Object.keys(now), ...Object.keys(saved)])].filter((key) => !saysNothing(saved)(key));
  return keys.every((k) => (now[k] || 0) === (saved[k] || 0));
}
// The filters that are set and stay when this profile is put on
export const keptBy = (saved, now) => Object.fromEntries(Object.entries(now).filter(([key]) => saysNothing(saved)(key)));

// The profile that is on: rather one that also has the allergens that are set
export function profileOn(page, now) {
  const on = profiles(page).filter((p) => sameFilters(now, p.filters));
  return on.find((p) => hasAllergens(p.filters)) || on[0];
}
// Are allergens set that this profile doesn't have? Then there is something new to save
export const lacksAllergens = (now, saved) => hasAllergens(now) && !hasAllergens(saved);

// The same name again replaces the profile
export const saveProfile = (page, name, filters) => write(page, [...read(page).filter(([n]) => n !== name), [name, filters]]);
export const dropProfile = (page, name) => write(page, read(page).filter(([n]) => n !== name));
