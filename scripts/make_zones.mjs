// node scripts/make_zones.mjs
// Makes site/zones.js for the study buddy (site/buddy.js): circles round the buildings that have study places. A phone notices
// when it enters or leaves one, so a circle can't be small, and buildings next to each other share one.
//   - one building: 100 m around it
//   - buildings are put together as long as all of one zone stay within 200 m of each other (joining every two neighbours
//     that are closer than 200 m would make one zone of the whole Zentrum). The circle covers them all, and 100 m more
// The circles still overlap: which one was left matters, see "place" in sync/worker.js.
// The ids are in people's phones: look at the difference before committing a new file.
import "./words.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BUILDINGS, campusOf, distance } from "../site/logic.js";

export const ALONE = 100, TOGETHER = 200; // metres
export const FILE = new URL("../site/zones.js", import.meta.url);

// The buildings with study places, the best known first: a zone takes its id and its name from them.
// New ones are read from site/data, if it is there. None is dropped only because the data of a day doesn't have it
export const PLACES = `HG CAB CHN LEE ETZ IFW HCI HIL HPH HIT KOL RAI ZB BIN Y27 Y15 Y63 PLM RAA KAB PET TFA
  CLA ML NO LFW MM ETF GLC HCP HPR HWC KO2 RAK SOC SOD TEL C1R Y25 Y01 KAA PLG PLK PLF BIM BOT ZOA FRE WIL KIR PEA WIH
  RAE RAF RAG ZUB`.split(/\s+/);

export function placesInData(folder = new URL("../site/data/", import.meta.url)) {
  const read = (name) => { const f = new URL(name, folder); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null; };
  const eth = (read("spaces.json")?.data || []).map((x) => x.attributes.building);
  const uzh = (read("uzh_spaces.json")?.spaces || []).map((x) => x.building);
  return [...new Set([...eth, ...uzh])].filter((b) => BUILDINGS[b]).sort(); // the site shows no others
}

const metres = (a, b) => distance(BUILDINGS[a], BUILDINGS[b]);
export const farthest = (A, B) => Math.max(...A.flatMap((a) => B.map((b) => metres(a, b))));

// Always the two groups that stay closest together, until none fit into one zone any more
function groups(buildings) {
  const G = [...new Set(buildings)].sort().map((b) => [b]);
  for (;;) {
    let best = { far: TOGETHER };
    for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) {
      const far = farthest(G[i], G[j]);
      if (far < best.far) best = { far, i, j };
    }
    if (!best.j) return G;
    G[best.i].push(...G.splice(best.j, 1)[0]);
  }
}

const rank = (b) => (PLACES.indexOf(b) + 1 || PLACES.length + 1);
const middle = (list) => +(list.reduce((sum, x) => sum + x, 0) / list.length).toFixed(6);
function zone(group) {
  const buildings = group.sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
  const [lat, lon] = [0, 1].map((i) => middle(buildings.map((b) => BUILDINGS[b][i])));
  const far = Math.max(...buildings.map((b) => distance([lat, lon], BUILDINGS[b])));
  const radius = far < 1 ? ALONE : ALONE + Math.ceil(far / 5) * 5;
  return { id: buildings[0].toLowerCase(), name: buildings.slice(0, 3).join(", "), buildings, lat, lon, radius };
}
const CAMPUSES = ["Zentrum", "Hönggerberg", "Irchel", "Oerlikon"];
const campusNo = (z) => CAMPUSES.indexOf(campusOf(z.buildings[0]));
export const makeZones = (buildings) => groups(buildings).map(zone)
  .sort((a, b) => campusNo(a) - campusNo(b) || rank(a.buildings[0]) - rank(b.buildings[0]) || (a.id < b.id ? -1 : 1));

const line = (z) => `  { ${Object.entries(z).map(([k, v]) => `${k}: ${JSON.stringify(v).replaceAll('","', '", "')}`).join(", ")} },`;
export const zonesFile = (zones) => `// Made by scripts/make_zones.mjs, not by hand: the circles in which the study buddy (buddy.js) says "at this library".
// name: its best known buildings; buildings: all of them with study places; radius in metres
export const ZONES = [
${zones.map(line).join("\n")}
];
`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = placesInData(), fresh = found.filter((b) => !PLACES.includes(b)), zones = makeZones([...PLACES, ...found]);
  writeFileSync(FILE, zonesFile(zones));
  console.log(`${zones.length} zones for ${zones.flatMap((z) => z.buildings).length} buildings written to site/zones.js`);
  if (!found.length) console.log("Without site/data: only the buildings listed in this script");
  if (fresh.length) console.log(`New in the data: ${fresh.join(", ")}. Put them into PLACES too, where they fit by how well they are known`);
}
