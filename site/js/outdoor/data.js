// Velo parking and fountains, as scripts/fetch_outdoor.py writes them (data/outdoor.json). No DOM: tested by
// scripts/test_outdoor.mjs.
const FORMAT = 1;

// A real place in or around Zurich: [lat, lon], or null
export const place = (pos) => {
  const [lat, lon] = Array.isArray(pos) ? pos.map(Number) : [];
  return lat > 47.3 && lat < 47.5 && lon > 8.4 && lon < 8.7 ? [lat, lon] : null;
};
export const count = (v, most = 5000) => (v != null && v !== "" && Number.isInteger(+v) && +v >= 0 && +v <= most ? +v : null);
export const text = (v) => (typeof v === "string" ? v.trim().slice(0, 80) : "");
const known = (v) => (typeof v === "boolean" ? v : null);

const parking = (p) => ({ kind: "velo", n: count(p.n) || null, roof: known(p.roof), fee: known(p.fee), moto: p.moto === true, osm: p.osm === true });
// drink: true or false only if the data says so, else null
const fountain = (p) => ({ kind: "water", drink: known(p.water), name: text(p.name), osm: p.osm === true });

// → { velo, water }: a list of points each, or null for one that isn't available. A point without a place is left out
export function readOutdoor(file) {
  const list = (name, make) => {
    if (file?.v !== FORMAT || !Array.isArray(file[name])) return null;
    const points = file[name].filter((p) => place(p?.pos)).map((p) => ({ ...make(p), pos: place(p.pos) }));
    return points.length || !file[name].length ? points.map((p, i) => ({ ...p, key: `${p.kind}:${i}` })) : null;
  };
  return { velo: list("parking", parking), water: list("fountains", fountain) };
}

// The closest one, far(point) → metres; null if the list has none within `most` metres
export function nearest(points, far, most = Infinity) {
  let best = null, at = most;
  for (const p of points || []) { const m = far(p); if (m <= at) { at = m; best = p; } }
  return best;
}
