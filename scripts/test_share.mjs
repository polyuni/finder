// Links with a fixed address (site/js/links.js) and what sharing makes out of them (site/js/share.js), without a page.
//   node scripts/test_share.mjs
import "./words.mjs";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as L from "../site/js/links.js";
import { shareButton, waysOf } from "../site/js/share.js";
import { roomTitle } from "../site/logic.js";

/* ---- The address of the site: where it is open now, only the start page ---- */
const at = (address) => L.siteAddress(new URL(address));
assert.equal(at("https://polyuni.github.io/finder/?test=1#place=a"), "https://polyuni.github.io/finder/");
assert.equal(at("https://finder.example.ch/index.html#map"), "https://finder.example.ch/");
assert.equal(at("http://localhost:8765/"), "http://localhost:8765/");

/* ---- There and back, in any order ---- */
const spaces = ["HG G 14.1", "HG G 14.11", "HG G 1 41", "UB Study Center Irchel East/South", "Zentralbibliothek", "MathBib"].map((t) => ({ t }));
const rooms = ["HG E 3", "HG E 33", "KAB-E-03"].map((title) => ({ title }));
const there = (link) => L.readLink(`#${link}`);
for (const list of [spaces, [...spaces].reverse(), [{ t: "A new one" }, ...spaces]]) for (const s of spaces) assert.equal(L.placeOf(there(L.placeLink(s)), list), s);
for (const r of rooms) assert.equal(L.roomOf(there(L.roomLink(r)), [...rooms].reverse()), r);
assert.equal(L.placeOf(there(L.placeLink(spaces[0])), spaces.slice(1)), null, "deleted: not the next one");
assert.equal(L.placeOf({ kind: "place", id: "hg-1" }, [{ t: "HG 1" }, { t: "HG-1" }]), null, "two with the same name: rather none than the wrong one");

/* ---- Mensas and dishes ---- */
const mensas = ["eth:9:lunch", "eth:9:dinner", "eth:10:lunch", "uzh:untere-mensa:lunch"].map((id, i) => ({ id, i, meal: id.split(":")[2] })), day = "2026-12-16";
assert.equal(L.mensaLink(mensas[1]), "mensa=eth-9");
assert.equal(L.mensaOf(there("mensa=eth-9"), mensas, "dinner"), mensas[1]); assert.equal(L.mensaOf(there("mensa=eth-9"), mensas, "lunch"), mensas[0]);
assert.equal(L.mensaOf(there("mensa=eth-10"), mensas, "dinner"), mensas[2], "it serves no dinner"); assert.equal(L.mensaOf(there("mensa=eth-1"), mensas, "lunch"), null);
const dish = (n, l, m = 0, i = 2) => ({ n, l, m, i }), dishes = [dish("Weihnachtsmenü", "GARDEN"), dish("Weihnachtsmenü", "HOME"), dish("Weihnachtsmenü", "HOME", 2), dish("Älplermagronen & Apfelmus", "HOME"), dish("Weihnachtsmenü", "HOME", 0, 3)];
for (const d of dishes) { const link = there(L.dishLink(d, mensas[d.m], day, dishes)), m = L.mensaOf(link, mensas); assert.equal(m, mensas[d.m]); assert.equal(link.date, day); assert.equal(L.dishOf(link, dishes, m, d.i), d); }
assert.equal(L.dishLink(dishes[3], mensas[0], day, dishes), "dish=eth-9-lunch/2026-12-16/alplermagronen-apfelmus");
assert.equal(L.dishOf(there("dish=eth-9-lunch/2026-12-16/pizza"), dishes, mensas[0], 2), null);
assert.equal(L.wordsOf("alplermagronen-mit-apfelmus"), "Alplermagronen mit apfelmus");

/* ---- As apps change them, and nonsense ---- */
assert.deepEqual(there("place%3Dhg-g-14-1"), { kind: "place", id: "hg-g-14-1" }); assert.deepEqual(there("place=HG-G-14-1."), { kind: "place", id: "hg-g-14-1" }); assert.deepEqual(there("place=hg-g-14-1&utm_source=x"), { kind: "place", id: "hg-g-14-1" });
for (const old of ["", "#", "#home", "#place-12", "#room-3", "#dish-4", "#truck-pita-s", "#bld-HG", "#map-mensa-MM", "#feedback", "#buddy=abc", "#places=x"]) assert.equal(L.readLink(old), null, old);
for (const odd of ["place=", "place=%E0%A4%A", "place=../../x", "dish=", "dish=eth-9-lunch", "dish=eth-9-lunch/2026-13-45/x", "dish=///", "mensa=<b>", `room=${"x".repeat(9999)}`, "dish=a/2026-12-16/<img src=x onerror=alert(1)>", "place=\n"]) {
  const link = there(odd); assert.ok(link, odd); for (const [k, v] of Object.entries(link)) assert.match(v, k === "date" ? /^(\d{4}-\d\d-\d\d)?$/ : /^[a-z0-9-]{0,120}$/, odd); assert.equal(L.placeOf({ ...link, id: link.id }, spaces), null); assert.equal(L.dishOf({ line: "", ...link }, dishes, mensas[0], 9), null);
}
for (const nameless of [{ t: "" }, { t: "食堂" }]) assert.equal(L.placeLink(nameless), "", "no name for an address: no button"); assert.equal(shareButton({ title: "x", text: "x", link: "" }), "");

/* ---- Where it can go: everything encoded, so it arrives as it was ---- */
{
  const url = "https://finder.example.ch/#place=hg-g-14-1", text = "Food & lab, 100% \"bio\" #1", ways = waysOf({ title: "Food & lab", text }, url).map(([, , href]) => new URL(href));
  assert.equal(ways[0].origin + ways[0].pathname, "https://wa.me/"); assert.equal(ways[0].searchParams.get("text"), `${text}\n${url}`);
  assert.equal(ways[1].host, "t.me"); assert.deepEqual([ways[1].searchParams.get("url"), ways[1].searchParams.get("text")], [url, text]);
  assert.equal(ways[2].protocol, "mailto:"); assert.deepEqual([ways[2].searchParams.get("subject"), ways[2].searchParams.get("body")], ["Food & lab", `${text}\r\n${url}`]);
  for (const w of ways) assert.equal(w.hash, "", "a # in the text cuts nothing off");
  const button = shareButton({ title: '"><b>', text: "<i>", link: "place=x" }); assert.ok(!button.includes("<b>") && !button.includes("<i>"));
}

/* ---- The real lists, if they are there: every name makes an address of its own ---- */
const file = (name) => new URL(`../site/data/${name}`, import.meta.url), json = (name) => JSON.parse(readFileSync(file(name)));
if (existsSync(file("spaces.json")) && existsSync(file("rooms.json"))) {
  const all = [[...json("spaces.json").data.map((x) => x.attributes.title), ...json("uzh_spaces.json").spaces.map((x) => x.title)], json("rooms.json").rooms.map(roomTitle)];
  for (const names of all) { const slugs = names.map(L.slug); assert.ok(slugs.every(Boolean)); assert.deepEqual(slugs.filter((s, i) => slugs.indexOf(s) !== i), [], "two places with the same address"); }
}
console.log("share ok");
