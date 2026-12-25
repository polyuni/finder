// node scripts/test_offline.mjs: the list of what a device keeps for offline (scripts/offline_list.py), without a browser: that nothing a
// page needs is missing, and that a new version is one only when something has changed. How it works in a browser: test_offline_browser.mjs
import "./words.mjs";
import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";
import { extrasFor } from "../site/js/offline/keep.js";
import { publish } from "./published.mjs";

const listIn = (site) => JSON.parse(readFileSync(join(site, "offline.json"), "utf8"));
const site = publish(), list = listIn(site), read = (path) => readFileSync(join(site, path), "utf8");

/* ---- What the pages ask for, read out of the code: imports, addresses in HTML and CSS, and files named in a text ---- */
// Not kept, on purpose: what only the phone asks for when the app is installed, and pages that need internet or are not for everybody
const ON_PURPOSE = /^(icon-|apple-touch-icon|favicon\.ico|img\/shortcuts\/|img\/tour\/|admin\/|wifi-test|buddy-setup|sw\.js|offline\.json|data\/)/;
const FILE = /["'`(]((?:\.{0,2}\/)*[\w./-]+\.(?:js|css|json|webp|png|svg|woff2|html|webmanifest))(?:\?v=[\w-]+)?["'`)]/g;
function needed(from = ["index.html", "privacy.html"]) {
  const found = new Set(), follow = (path) => {
    if (found.has(path) || ON_PURPOSE.test(path) || !existsSync(join(site, path))) return;
    found.add(path); if (!/\.(js|css|html)$/.test(path) || /^(vendor|img)\//.test(path)) return;
    // in a module a path is next to it, everywhere else it is seen from the page
    for (const [, name] of read(path).matchAll(FILE)) for (const base of [posix.dirname(path), "."]) follow(posix.normalize(posix.join(base, name)));
  };
  from.forEach(follow); return [...found];
}
const missingIn = (made) => { const all = new Set([...made.first, ...Object.values(made.words).flat(), ...made.later]); return needed().filter((path) => !all.has(path)); };
{
  const all = needed();
  for (const path of ["app.js", "map3d.js", "js/start.js", "js/map/trees.js", "js/timetable/ics.js", "js/dayplan/plan.js", "js/outdoor/main.js", "js/places/main.js", "js/offline/keep.js", "privacy.js", "vendor/three.min.js", "vendor/qrcode.js", "timetable.css", "fonts/nunito-latin.woff2"])
    assert.ok(all.includes(path), `the test doesn't find ${path}`);
  assert.deepEqual(missingIn(list), [], "a page needs these, but they aren't on the list (NOT_KEPT in scripts/offline_list.py)");
  // the test notices one that is missing
  assert.deepEqual(missingIn({ ...list, first: list.first.filter((path) => path !== "js/dayplan/plan.js") }), ["js/dayplan/plan.js"]);
}
{ // the files whose name is put together while the page runs: languages, models, pictures
  for (const lang of ["en", "de", "fr", "it", "zh"]) assert.deepEqual([...list.words[lang]].sort(), [`i18n/${lang}.json`, ...(lang === "en" ? [] : [`i18n/privacy/${lang}.json`])].sort());
  for (const name of ["zentrum", "hoenggerberg", "irchel", "oerlikon"]) assert.ok(list.later.includes(`img/model/${name}.js`));
  const [, names] = read("app.js").match(/const RENDERS = new Set\("([^"]+)"/); for (const b of names.split(" ")) for (const look of ["b", "bd"]) assert.ok(list.later.includes(`img/${look}/${b}.webp`), `img/${look}/${b}.webp`);
  // everything the code asks for in data/ that there is, and nothing private
  const asked = [...read("app.js").matchAll(/"(data\/[\w.]+)"/g)].map((m) => m[1]).filter((path) => existsSync(join(site, path))); assert.ok(!existsSync(join(site, "data")) || !asked.length || asked.every((path) => list.data.includes(path)), String(list.data));
  for (const path of Object.keys(list.files)) assert.ok(!/\.history|^admin|^img\/tour|^data/.test(path), path);
}
{ // the addresses with ?v= are those of this version
  assert.equal(list.stamp, `?v=${list.v}`); assert.ok(read("index.html").includes(`app.js${list.stamp}"`) && read("js/start.js").includes(`app.js${list.stamp}"`));
  for (const path of list.first.filter((x) => x.endsWith(".js"))) for (const [line] of read(path).matchAll(/^(?:import|export)\b.* from "\.[^"]+"/gm)) assert.ok(line.includes(list.stamp), `${path}: ${line}`);
}
{ // another version only if a file of the site has changed: not with the data, and only what changed has another hash
  assert.deepEqual(listIn(publish((at) => { if (existsSync(join(at, "data"))) writeFileSync(join(at, "data/status.json"), "{}"); })).files, list.files);
  const next = listIn(publish((at) => { appendFileSync(join(at, "sun.js"), "\n// new\n"); writeFileSync(join(at, "js/new-part.js"), "export {};\n"); }));
  assert.notEqual(next.v, list.v); assert.ok(next.first.includes("js/new-part.js"), "a new file is on it by itself");
  assert.deepEqual(next.files["img/model/zentrum.js"], list.files["img/model/zentrum.js"]); assert.notDeepEqual(next.files["sun.js"], list.files["sun.js"]);
}
{ // the big files: of the campuses somebody uses, on Wi-Fi of all, with data saver or a very slow connection none
  const needs = { campuses: ["Zentrum"], all: ["Zentrum", "Irchel"], filesOf: (c) => [`${c}.js`], always: ["three.js"] };
  assert.deepEqual(extrasFor(needs, undefined), ["three.js", "Zentrum.js"]); assert.deepEqual(extrasFor(needs, { type: "cellular", effectiveType: "4g" }), ["three.js", "Zentrum.js"]);
  assert.deepEqual(extrasFor(needs, { type: "wifi", effectiveType: "4g" }), ["three.js", "Zentrum.js", "Irchel.js"]);
  for (const slow of [{ saveData: true, effectiveType: "4g" }, { type: "wifi", effectiveType: "2g" }]) assert.deepEqual(extrasFor(needs, slow), []);
}
console.log(`offline ok: ${Object.keys(list.files).length} files on the list`);
