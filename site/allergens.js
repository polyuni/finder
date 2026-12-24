// Allergens: the 14 standard ones, every name the menus use for them, and what that means for a dish.
// This is the only place with the names: ETH says "Gluten" and "Milch, Laktose", UZH "Weizen" and "Hartschalenobst (Nüsse)".
// A name that isn't here is never left out silently: the dish counts as not sure, and scripts/test_allergens.mjs fails.
// No DOM, no storage. The choice is part of the Mensa filters ("mensaHide"): "no-milk": -1, and "no-traces": -1.

import { inText, t } from "./js/i18n.js";

// [id, name on the site, names in the menus]. Capitals, accents and the order of a list ("Milch, Laktose") don't matter
export const ALLERGENS = [
  ["gluten", t("allergen.gluten"), ["Gluten", "Gluten wheat", "Glutenhaltiges Getreide", "Cereals containing gluten", "Weizen", "Wheat", "Dinkel", "Spelt",
    "Roggen", "Rye", "Gerste", "Barley", "Hafer", "Oat", "Oats", "Kamut", "Khorasan", "Emmer", "Einkorn", "Grünkern", "Triticale"]],
  ["milk", t("allergen.milk"), ["Milch", "Milk", "Laktose", "Lactose", "Milchprodukte", "Milcheiweiss"]],
  ["eggs", t("allergen.eggs"), ["Ei", "Eier", "Egg", "Eggs", "Hühnerei", "Hühnereier"]],
  ["nuts", t("allergen.nuts"), ["Schalenfrüchte", "Schalenfrucht", "Hartschalenobst", "Nüsse", "Nuss", "Nuts", "Tree nuts", "Mandel", "Mandeln", "Almond", "Almonds",
    "Haselnuss", "Haselnüsse", "Hazel", "Hazelnut", "Hazelnuts", "Baumnuss", "Baumnüsse", "Walnuss", "Walnüsse", "Walnut", "Walnuts",
    "Cashew", "Cashewnuss", "Cashewnüsse", "Cashews", "Cashew nuts", "Pekannuss", "Pekannüsse", "Pecan", "Pecan nuts", "Pecans",
    "Paranuss", "Paranüsse", "Brazil nut", "Brazil nuts", "Pistazie", "Pistazien", "Pistachio", "Pistachio nuts", "Pistachios",
    "Macadamia", "Macadamianuss", "Macadamianüsse", "Macadamia nuts"]],
  ["peanuts", t("allergen.peanuts"), ["Erdnuss", "Erdnüsse", "Peanut", "Peanuts"]],
  ["soy", t("allergen.soy"), ["Soja", "Sojabohne", "Sojabohnen", "Soy", "Soya", "Soybeans"]],
  ["sesame", t("allergen.sesame"), ["Sesam", "Sesamsamen", "Sesame", "Sesame seeds"]],
  ["celery", t("allergen.celery"), ["Sellerie", "Celery"]],
  ["mustard", t("allergen.mustard"), ["Senf", "Mustard"]],
  ["fish", t("allergen.fish"), ["Fisch", "Fische", "Fish"]],
  ["crustaceans", t("allergen.crustaceans"), ["Krebstiere", "Krebstier", "Krustentiere", "Crustaceans"]],
  ["molluscs", t("allergen.molluscs"), ["Weichtiere", "Weichtier", "Molluscs"]],
  ["sulphites", t("allergen.sulphites"), ["Sulfite", "Sulfit", "Schwefeldioxid", "Sulphites", "Sulfites", "Sulphur dioxide"]],
  ["lupin", t("allergen.lupin"), ["Lupinen", "Lupine", "Lupin"]],
];

const plain = (name) => String(name ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim();
const IDS = new Map(ALLERGENS.flatMap(([id, , names]) => names.map((name) => [plain(name), id])));
// The menus often say it more exactly than those 14: that is kept when a dish shows its list
const KINDS = new Map(Object.entries({
  wheat: ["Weizen", "Wheat", "Gluten wheat"], spelt: ["Dinkel", "Spelt"], rye: ["Roggen", "Rye"], barley: ["Gerste", "Barley"], oats: ["Hafer", "Oat", "Oats"],
  kamut: ["Kamut", "Khorasan"], emmer: ["Emmer"], einkorn: ["Einkorn"], greenSpelt: ["Grünkern"], triticale: ["Triticale"], lactose: ["Laktose", "Lactose"],
  almonds: ["Mandel", "Mandeln", "Almond", "Almonds"], hazelnuts: ["Haselnuss", "Haselnüsse", "Hazel", "Hazelnut", "Hazelnuts"],
  walnuts: ["Baumnuss", "Baumnüsse", "Walnuss", "Walnüsse", "Walnut", "Walnuts"], cashews: ["Cashew", "Cashewnuss", "Cashewnüsse", "Cashews", "Cashew nuts"],
  pecans: ["Pekannuss", "Pekannüsse", "Pecan", "Pecan nuts", "Pecans"], brazilNuts: ["Paranuss", "Paranüsse", "Brazil nut", "Brazil nuts"],
  pistachios: ["Pistazie", "Pistazien", "Pistachio", "Pistachio nuts", "Pistachios"], macadamias: ["Macadamia", "Macadamianuss", "Macadamianüsse", "Macadamia nuts"],
}).flatMap(([kind, names]) => names.map((name) => [plain(name), kind])));
const partsOf = (name) => plain(name).split(/[,;/&()]| und | and /).map((part) => part.trim()).filter(Boolean);

// A list of names from a menu → { ids: the allergens in it, unknown: the names with a part that nobody knows }
export function readNames(names) {
  const ids = new Set(), unknown = [];
  for (const name of names || []) {
    const parts = IDS.has(plain(name)) ? [plain(name)] : partsOf(name);
    for (const part of parts) if (IDS.has(part)) ids.add(IDS.get(part));
    if (!parts.length || !parts.every((part) => IDS.has(part))) unknown.push(name);
  }
  return { ids, unknown };
}

// The list of a menu in the language of the site. A name with a part that nobody knows stays as the menu has it
export function sayNames(names) {
  const said = (names || []).flatMap((name) => {
    const parts = IDS.has(plain(name)) ? [plain(name)] : partsOf(name);
    return parts.length && parts.every((part) => IDS.has(part)) ? parts.map((part) => t(`allergen.${KINDS.get(part) ?? IDS.get(part)}`)) : [name];
  });
  return [...new Set(said)];
}

/* ---- What is left out ---- */
const KEY = "no-";
export const TRACES = `${KEY}traces`;
export const keyOf = (id) => KEY + id;
export const isAllergenKey = (key) => key.startsWith(KEY);
export const leftOut = (hide) => ALLERGENS.filter(([id]) => hide?.[keyOf(id)]);

// Is everything known that a list should say? An empty one can also mean that nobody filled it in
const isSure = (names, { unknown }) => names?.length > 0 && !unknown.length;

/* What to say about a dish while allergens are left out, else null: { out, text }
   out: it contains one of them (or may, with "Also hide traces"), so the filter hides it. Otherwise the menu doesn't say enough.
   predicted: the menu of another week. What was in the dish then hides it, but nothing makes it safe */
export function allergenNote(dish, hide, predicted = false) {
  const wanted = leftOut(hide); if (!wanted.length) return null;
  const own = readNames(dish.allerg), traces = readNames(dish.trace), strict = !!hide[TRACES];
  const found = ({ ids }) => wanted.filter(([id]) => ids.has(id)).map(([, name]) => inText(name)).join(", ");
  if (found(own)) return { out: true, text: t("allergen.contains", { what: found(own) }) };
  if (strict && found(traces)) return { out: true, text: t("allergen.traces", { what: found(traces) }) };
  if (predicted || !isSure(dish.allerg, own)) return { out: false, text: t("allergen.unknown") };
  if (strict && !isSure(dish.trace, traces)) return { out: false, text: t("allergen.tracesUnknown") };
  return null;
}
