// Allergens: the 14 standard ones, every name the menus use for them, and what that means for a dish.
// This is the only place with the names: ETH says "Gluten" and "Milch, Laktose", UZH "Weizen" and "Hartschalenobst (Nüsse)".
// A name that isn't here is never left out silently: the dish counts as not sure, and scripts/test_allergens.mjs fails.
// No DOM, no storage. The choice is part of the Mensa filters ("mensaHide"): "no-milk": -1, and "no-traces": -1.

// [id, name on the site, names in the menus]. Capitals, accents and the order of a list ("Milch, Laktose") don't matter
export const ALLERGENS = [
  ["gluten", "Gluten", ["Gluten", "Gluten wheat", "Glutenhaltiges Getreide", "Cereals containing gluten", "Weizen", "Wheat", "Dinkel", "Spelt",
    "Roggen", "Rye", "Gerste", "Barley", "Hafer", "Oat", "Oats", "Kamut", "Khorasan", "Emmer", "Einkorn", "Grünkern", "Triticale"]],
  ["milk", "Milk", ["Milch", "Milk", "Laktose", "Lactose", "Milchprodukte", "Milcheiweiss"]],
  ["eggs", "Eggs", ["Ei", "Eier", "Egg", "Eggs", "Hühnerei", "Hühnereier"]],
  ["nuts", "Nuts", ["Schalenfrüchte", "Schalenfrucht", "Hartschalenobst", "Nüsse", "Nuss", "Nuts", "Tree nuts", "Mandel", "Mandeln", "Almond", "Almonds",
    "Haselnuss", "Haselnüsse", "Hazel", "Hazelnut", "Hazelnuts", "Baumnuss", "Baumnüsse", "Walnuss", "Walnüsse", "Walnut", "Walnuts",
    "Cashew", "Cashewnuss", "Cashewnüsse", "Cashews", "Cashew nuts", "Pekannuss", "Pekannüsse", "Pecan", "Pecan nuts", "Pecans",
    "Paranuss", "Paranüsse", "Brazil nut", "Brazil nuts", "Pistazie", "Pistazien", "Pistachio", "Pistachio nuts", "Pistachios",
    "Macadamia", "Macadamianuss", "Macadamianüsse", "Macadamia nuts"]],
  ["peanuts", "Peanuts", ["Erdnuss", "Erdnüsse", "Peanut", "Peanuts"]],
  ["soy", "Soy", ["Soja", "Sojabohne", "Sojabohnen", "Soy", "Soya", "Soybeans"]],
  ["sesame", "Sesame", ["Sesam", "Sesamsamen", "Sesame", "Sesame seeds"]],
  ["celery", "Celery", ["Sellerie", "Celery"]],
  ["mustard", "Mustard", ["Senf", "Mustard"]],
  ["fish", "Fish", ["Fisch", "Fische", "Fish"]],
  ["crustaceans", "Crustaceans", ["Krebstiere", "Krebstier", "Krustentiere", "Crustaceans"]],
  ["molluscs", "Molluscs", ["Weichtiere", "Weichtier", "Molluscs"]],
  ["sulphites", "Sulphites", ["Sulfite", "Sulfit", "Schwefeldioxid", "Sulphites", "Sulfites", "Sulphur dioxide"]],
  ["lupin", "Lupin", ["Lupinen", "Lupine", "Lupin"]],
];

const plain = (name) => String(name ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim();
const IDS = new Map(ALLERGENS.flatMap(([id, , names]) => names.map((name) => [plain(name), id])));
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
  const found = ({ ids }) => wanted.filter(([id]) => ids.has(id)).map(([, name]) => name.toLowerCase()).join(", ");
  if (found(own)) return { out: true, text: `Contains ${found(own)}` };
  if (strict && found(traces)) return { out: true, text: `May contain traces of ${found(traces)}` };
  if (predicted || !isSure(dish.allerg, own)) return { out: false, text: "Allergens not known" };
  if (strict && !isSure(dish.trace, traces)) return { out: false, text: "Traces not known" };
  return null;
}
