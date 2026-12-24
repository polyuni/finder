// node scripts/test_zones.mjs
// The study buddy's circles (site/zones.js, made by scripts/make_zones.mjs). Without site/data the list in that script counts.
import "./words.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BUILDINGS, distance } from "../site/logic.js";
import { ZONES } from "../site/zones.js";
import { ALONE, FILE, PLACES, TOGETHER, farthest, makeZones, placesInData, zonesFile } from "./make_zones.mjs";

const all = ZONES.flatMap((z) => z.buildings);
assert.equal(readFileSync(FILE, "utf8"), zonesFile(makeZones(all)), "site/zones.js doesn't fit BUILDINGS any more: run node scripts/make_zones.mjs");
assert.deepEqual(makeZones([...all].reverse()), makeZones(all), "the order of the list doesn't matter");

// every building with a study place is in exactly one zone
assert.equal(new Set(all).size, all.length); assert.equal(new Set(PLACES).size, PLACES.length);
for (const b of [...PLACES, ...placesInData()]) assert.ok(all.includes(b), `${b} has study places but no zone: run node scripts/make_zones.mjs`);
for (const b of all) assert.ok(BUILDINGS[b], `${b} is not in BUILDINGS`);

for (const z of ZONES) {
  const far = z.buildings.map((b) => distance([z.lat, z.lon], BUILDINGS[b]));
  if (z.buildings.length === 1) { assert.equal(z.radius, ALONE); assert.ok(far[0] < 1); }
  assert.ok(farthest(z.buildings, z.buildings) < TOGETHER, `${z.id} is too wide`);
  assert.ok(Math.max(...far) + ALONE <= z.radius + 1 && z.radius <= TOGETHER + ALONE, `${z.id}: the radius`);
  assert.equal(z.id, z.buildings[0].toLowerCase()); assert.match(z.id, /^[a-z0-9-]{1,20}$/); // the shape sync/worker.js takes
  assert.ok(z.name.startsWith(z.buildings[0]));
}
assert.equal(new Set(ZONES.map((z) => z.id)).size, ZONES.length);
// close ones are together: no two zones would fit into one
for (const a of ZONES) for (const b of ZONES) if (a !== b) assert.ok(farthest(a.buildings, b.buildings) >= TOGETHER, `${a.id} and ${b.id} could be one zone`);
// but a row of close buildings isn't one long zone: LFW, CAB and CHN are each less than 200 m from the next
assert.ok(distance(BUILDINGS.LFW, BUILDINGS.CAB) < TOGETHER && distance(BUILDINGS.CAB, BUILDINGS.CHN) < TOGETHER && distance(BUILDINGS.LFW, BUILDINGS.CHN) > TOGETHER);
assert.equal(makeZones(["LFW", "CAB", "CHN"]).length, 2);
assert.deepEqual(makeZones(["HG"]).map((z) => [z.id, z.name, z.radius]), [["hg", "HG", 100]]);
console.log(`zones ok: ${ZONES.length} for ${all.length} buildings`);
