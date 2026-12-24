// The allergen filter: every name in the menus is known, and a dish that doesn't say enough never passes as safe.
//   node scripts/test_allergens.mjs
// With data in site/data it also reads the current menus: a new name there fails it. Add the name in site/allergens.js.
import "./words.mjs";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { ALLERGENS, TRACES, allergenNote, keyOf, leftOut, readNames, sayNames } from "../site/allergens.js";
import { hiddenDish } from "../site/mensa.js";
import { keptBy, lacksAllergens, profileOn, sameFilters, saveProfile } from "../site/profiles.js";

const file = (path) => new URL(`../${path}`, import.meta.url);
const ids = (name) => { const { ids: known, unknown } = readNames([name]); return unknown.length ? "?" : [...known].join(" "); };

{ // the names in the menus of October to December 2026
  const SEEN = {
    gluten: ["Gluten", "gluten wheat", "Glutenhaltiges Getreide", "Weizen", "Kamut", "Gerste", "Roggen", "Hafer", "Dinkel"],
    milk: ["Milch", "Milch, Laktose", "milk, lactose"], eggs: ["Ei", "Eier", "eggs"], fish: ["Fisch"], peanuts: ["Erdnüsse"],
    nuts: ["Schalenfrüchte", "Hartschalenobst (Nüsse)", "Mandel", "Haselnuss", "Baumnuss"], soy: ["Soja", "soya"], sesame: ["Sesam"],
    celery: ["Sellerie"], mustard: ["Senf"], crustaceans: ["Krebstiere"], molluscs: ["Weichtiere"], lupin: ["Lupinen", "lupin"],
    sulphites: ["Sulfite", "Schwefeldioxid und Sulfite", "sulfites"],
  };
  assert.deepEqual(Object.keys(SEEN).sort(), ALLERGENS.map(([id]) => id).sort());
  assert.equal(ALLERGENS.length, 14);
  for (const [id, names] of Object.entries(SEEN)) for (const name of names) assert.equal(ids(name), id, name);
  const all = ALLERGENS.flatMap(([, , names]) => names.map((name) => name.toLowerCase()));
  assert.equal(new Set(all).size, all.length, "a name is on the list twice");
}
{ // the names scripts/fetch_menus.py gives to UZH's codes
  const [, codes] = readFileSync(file("scripts/fetch_menus.py"), "utf8").match(/^ALLERGENS = \{([^}]+)\}/m);
  const names = [...codes.matchAll(/: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(names.length > 25);
  assert.deepEqual(readNames(names).unknown, [], "scripts/fetch_menus.py has names that site/allergens.js doesn't know");
}
{ // the current menus, where there is data
  const menus = file("site/data/menus.json"), pages = file("site/data/uzh_dishes.json");
  const read = (url) => (existsSync(url) ? JSON.parse(readFileSync(url)) : null);
  const dishes = [...(read(menus)?.dishes || []), ...Object.values(read(pages) || {}).map((page) => page.d || {})];
  const names = [...new Set(dishes.flatMap((d) => [...(d.allerg || []), ...(d.trace || [])]))];
  assert.deepEqual(readNames(names).unknown, [], "new allergen names in the menus: add them in site/allergens.js");
  console.log(dishes.length ? `${names.length} names in ${dishes.length} dishes, all known` : "no menus in site/data, only the names seen before");
}
{ // a name nobody knows: never ignored, also as a part of a name
  assert.deepEqual(readNames(["Milch", "Dingsbums"]).unknown, ["Dingsbums"]);
  assert.deepEqual(["Gluten, Dingsbums", "", null, "?", "24", ","].map(ids), ["?", "?", "?", "?", "?", "?"]);
  assert.deepEqual([...readNames(["Gluten, Dingsbums"]).ids], ["gluten"]); // what is known in it still counts
}
{ // what the filter says about a dish
  const no = (...list) => Object.fromEntries(list.map((id) => [keyOf(id), -1])), strict = { [TRACES]: -1 };
  const say = (dish, hide, predicted) => { const a = allergenNote(dish, hide, predicted); return a && `${a.out ? "out" : "shown"}: ${a.text}`; };
  const cheese = { allerg: ["Milch, Laktose", "Weizen"] }, rice = { allerg: ["Sellerie"] }, nutty = { allerg: ["Sellerie"], trace: ["Mandel"] };
  const UNKNOWN = "shown: Allergens not known";
  assert.deepEqual([say(cheese, {}), say({}, {}), say({}, strict), say({}, { vegan: 1, fish: -1 })], [null, null, null, null]); // none left out
  assert.deepEqual([say(cheese, no("milk")), say(cheese, no("eggs")), say(cheese, no("eggs", "gluten", "milk"))], ["out: Contains milk", null, "out: Contains gluten, milk"]);
  assert.deepEqual([say({}, no("milk")), say({ allerg: [] }, no("milk")), say({ allerg: ["Sellerie", "Dingsbums"] }, no("milk"))], [UNKNOWN, UNKNOWN, UNKNOWN]);
  assert.equal(say({ allerg: ["Milch", "Dingsbums"] }, no("milk")), "out: Contains milk");
  assert.deepEqual([say(rice, no("milk"), true), say(cheese, no("milk"), true)], [UNKNOWN, "out: Contains milk"]); // a predicted menu
  // traces only with the switch; a menu that says nothing about them isn't safe then
  assert.deepEqual([say(nutty, no("nuts")), say(nutty, { ...no("nuts"), ...strict })], [null, "out: May contain traces of nuts"]);
  assert.deepEqual([say(nutty, { ...no("milk"), ...strict }), say(rice, { ...no("milk"), ...strict })], [null, "shown: Traces not known"]);
  assert.equal(say({ ...nutty, trace: ["Dingsbums"] }, { ...no("milk"), ...strict }), "shown: Traces not known");
  assert.equal(say({ trace: ["Mandel"] }, no("nuts")), UNKNOWN);

  // together with the other filters. "fish" as a dish type and as an allergen are two things
  const hidden = (dish, hide) => hiddenDish({ name: "Reis", p: [8], ...dish }, { hide, group: 0 });
  assert.deepEqual([hidden(cheese, no("milk")), hidden(rice, no("milk")), hidden({}, no("milk")), hidden(cheese, strict)], [true, false, false, false]);
  assert.deepEqual([hidden({ allerg: ["Fisch"], veg: 1 }, { fish: -1 }), hidden({ allerg: ["Fisch"], veg: 1 }, no("fish"))], [false, true]);
  assert.deepEqual(leftOut({ ...no("nuts", "milk"), ...strict, fish: -1 }).map(([id]) => id), ["milk", "nuts"]);
}
{ // profiles keep the allergens; one from before doesn't switch them off
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const MILK = { "no-milk": -1 }, on = (now) => profileOn("mensa", now)?.name;
  saveProfile("mensa", "Before", { vegan: 1 });
  assert.deepEqual([on({ vegan: 1 }), on({ vegan: 1, ...MILK }), on(MILK)], ["Before", "Before", undefined]);
  assert.deepEqual(keptBy({ vegan: 1 }, { pork: -1, words: "curry", ...MILK, [TRACES]: -1 }), { words: "curry", ...MILK, [TRACES]: -1 });
  assert.deepEqual([lacksAllergens({ vegan: 1, ...MILK }, { vegan: 1 }), lacksAllergens({ vegan: 1 }, { vegan: 1 })], [true, false]);
  saveProfile("mensa", "No milk", { vegan: 1, ...MILK });
  assert.deepEqual([on({ vegan: 1 }), on({ vegan: 1, ...MILK }), on({ vegan: 1, "no-nuts": -1 })], ["Before", "No milk", "Before"]);
  assert.deepEqual(keptBy({ vegan: 1, ...MILK }, { "no-nuts": -1, words: "curry" }), { words: "curry" }); // its own replace the ones that were set
  assert.ok(!sameFilters({ vegan: 1, ...MILK }, { vegan: 1, ...MILK, [TRACES]: -1 }));
  delete globalThis.localStorage;
}
// The list of a dish, in the language of the site: as exact as the menu, each once, and never without a name that nobody knows
assert.deepEqual(sayNames(["Weizen", "Milch, Laktose", "Hartschalenobst (Nüsse)", "Schwefeldioxid und Sulfite", "Haselnuss", "Milk"]), ["Wheat", "Milk", "Lactose", "Nuts", "Sulphites", "Hazelnuts"]);
assert.deepEqual(sayNames(["Quux", "Soja (Quux)"]), ["Quux", "Soja (Quux)"]); assert.deepEqual(sayNames(), []);
console.log("allergens ok");
