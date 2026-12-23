// node scripts/test_photos.mjs: smaller photos (site/photos.js)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { asItWas, smaller } from "../site/photos.js";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const STUDY = (n) => `https://ethz.ch/bin/ethz/studyspaces/image?path=/v1/rooms/${n}/images/HG_E_${n}_1.jpg`;
const ETHDISH = (n) => `https://idapps.ethz.ch/cookpit-pub-services/v1/images/${n}?client-id=ethz-wcms`;
const UZHDISH = "https://storage.googleapis.com/dish-images-prod/dish-media%2Fzfv%2Fca2c%2F2026-12-23-mittag%2F1797-iiw";

/* ---- Smaller photos ---- */
const small = smaller(UZHDISH, 750);
assert.equal(small, `https://app.food2050.ch/_next/image?url=${encodeURIComponent(UZHDISH)}&w=750&q=75`);
assert.equal(asItWas(small), UZHDISH); // and back, when it doesn't load
for (const url of [STUDY(1), ETHDISH(1), "img/bd/HG.webp"]) { assert.equal(smaller(url, 750), url); assert.equal(asItWas(url), ""); }
assert.equal(smaller(null, 750), ""); assert.equal(smaller(undefined, 750), ""); // a dish without a photo

assert.match(read("site/privacy.html"), /app\.food2050\.ch/); // the page says who is asked
console.log("photos ok");
