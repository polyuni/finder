// Winter: snowmen near the buildings of ETH and UZH, and one Christmas tree for every two of them.
import { crowns, dist, drawnHeights, line, Lines, onPlate, ROAD_WIDTH } from "./geometry.js";
import { block, discard, many, put } from "./mesh.js";

const SET = ["tree", "snowman", "snowman"], SETS = [4, 2]; // how many sets: on a computer, on a phone
const OTHERS = { zentrum: [5, 3], oerlikon: [3, 2] }; // by far the biggest map, and the one with the fewest buildings
export const RADIUS = { tree: 4.5, snowman: 1.8 }, HEIGHT = 7; // metres; snowmen are lower than three of four trees
const GAP = 2, WALLS = 5; // metres that stay free around each, and in front of houses
const APART = 30; // from one to the next
const ASIDE = 4.5; // people walk this far from the middle of their way (and GAP more)
const STEEP = .2; // no place on a slope with more metres up per metre
// The map opens seen from the south, a bit from the west, 46 degrees from above: no house or tree hides them there
const VIEW = [-.34, -.94], TILT = 1.04;
const SEED = 360; // another number: other places. With this one most are in the picture when the map opens

const NIGHT = "#a9b1c3"; // what is left of the snowmen's white on the dark page
const SHADE = "#a9b9d2", HAT = "#1b1d22", CARROT = "#f08a24", GREEN = "#2f6b3c", STAR = "#ffd44d", BALLS = ["#d6283a", "#f2c14e", "#3b7dd8", "#ffffff"];

/* ---- Where they stand ---- */
// Always the same "random" numbers, so that they are in the same places every time
const seeded = (a) => () => (a = a * 16807 % 2147483647) / 2147483647;

// [{ kind, x, y, yaw }]; a phone shows the first of the same places. lamps, shelters: where those are, as [x, y].
// The first snowman looks at whoever opens the map. With the golden ratio the others look in all directions.
export function winterSpots(M, high, around, lamps, shelters, small) {
  const free = freePlaces(M, high, around, lamps, shelters), rnd = seeded(SEED), homes = shuffled(Object.values(M.spots), rnd);
  const n = (OTHERS[M.key] || SETS)[small ? 1 : 0] * SET.length, out = [];
  for (let i = 0; out.length < n && i < homes.length * n; i++) {
    const kind = SET[out.length % SET.length], before = out.filter((o) => o.kind === kind).length;
    const at = nearby(homes[i % homes.length], rnd, (x, y) => out.every((o) => dist([o.x, o.y], [x, y]) > APART) && free(x, y, RADIUS[kind]));
    if (at) out.push({ kind, x: at[0], y: at[1], yaw: (.7 + .618 * before) % 1 * 2 * Math.PI });
  }
  return out;
}

// free(x, y, r): can something this wide stand there, clear of everything that stands, drives or walks on the map?
function freePlaces(M, high, { houses, water }, lamps, shelters) {
  const ways = new Lines(8), things = new Lines(8), thing = ([x, y], r) => things.add([[x, y], [x, y]], r);
  M.roads.forEach((list, k) => { for (const s of list) ways.add(line(s), ROAD_WIDTH[k] / 2); });
  for (const s of Object.values(M.routes)) ways.add(line(s), ASIDE);
  for (const tree of crowns(M)) thing(tree, tree[2]);
  for (const lamp of lamps) thing(lamp, .5);
  for (const shelter of shelters) thing(shelter, 3.5);

  const flat = (x, y) => Math.max(Math.abs(high(x + 2, y) - high(x - 2, y)), Math.abs(high(x, y + 2) - high(x, y - 2))) < STEEP * 4;
  const inView = (x, y) => {
    for (let d = 2, h = high(x, y) + 3; d < 60; d += 2) {
      const X = x + VIEW[0] * d, Y = y + VIEW[1] * d;
      if (houses.hit(X, Y)?.top > h + d * TILT || d < 10 && things.near(X, Y)) return false;
    }
    return true;
  };
  return (x, y, r) => onPlate(M, [x, y], 25) && !houses.hit(x, y) && !houses.edge(x, y, r + WALLS) && !water.hit(x, y) && !water.edge(x, y, r + GAP)
    && !things.near(x, y, r + GAP) && flat(x, y) && inView(x, y) && !ways.near(x, y, r + GAP);
}

function shuffled(list, rnd) {
  const L = [...list];
  for (let i = L.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [L[i], L[k]] = [L[k], L[i]]; }
  return L;
}

// A place in a random direction from the middle of a building, with every try a bit further away
function nearby([x, y], rnd, fits) {
  for (let r = 10; r < 90; r += .5) {
    const a = rnd() * 2 * Math.PI, X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r;
    if (fits(X, Y)) return [X, Y];
  }
  return null;
}

/* ---- What they look like ---- */
// Three balls of snow, eyes, a carrot that points along x, and a top hat with a wide brim, worn a bit to the back so
// that the face shows from above
function snowmanShape() {
  const part = (color, shape, x, y, z = 0) => [0, 0, 0, x, y, z, color, shape];
  const ball = (r, y) => part("#ffffff", new THREE.SphereGeometry(r, 16, 12), 0, y);
  const eye = (z) => part(HAT, new THREE.SphereGeometry(.17, 6, 5), .96, 5.32, z);
  const hat = (shape) => part(HAT, shape.rotateZ(.2), -.06, 6);
  const carrot = new THREE.ConeGeometry(.27, 1.5, 7).rotateZ(-Math.PI / 2);
  const brim = new THREE.CylinderGeometry(1.25, 1.25, .16, 16), top = new THREE.CylinderGeometry(.8, .78, .85, 14).translate(0, .425, 0);
  return shaded(block([ball(1.8, 1.4), ball(1.4, 3.5), ball(1.08, 5.2), eye(.38), eye(-.38), part(CARROT, carrot, 1.7, 5.05), hat(brim), hat(top)]));
}
// The snow gets darker towards the bottom of each ball: on the white ground they would melt into one otherwise
function shaded(g) {
  const { color, normal } = g.attributes, c = new THREE.Color(), dark = new THREE.Color(SHADE);
  for (let i = 0; i < color.count; i++) {
    if (c.fromBufferAttribute(color, i).getHex() !== 0xffffff) continue;
    c.lerp(dark, Math.min(1, Math.max(0, .55 - normal.getY(i))));
    color.setXYZ(i, c.r, c.g, c.b);
  }
  return g;
}

// Three cones, a star, and balls in four colors on a spiral around them
const treeShape = () => block([[5, 7, 4], [4, 6, 8], [2.8, 5, 11.5]].map(([r, h, y]) => [0, 0, 0, 0, y, 0, GREEN, new THREE.ConeGeometry(r, h, 9)]));
const starShape = () => new THREE.OctahedronGeometry(.9).translate(0, 14.6, 0);
function ballsShape(nth) {
  return block([0, 1, 2].map((turn) => {
    const i = turn * BALLS.length + nth, r = 4.6 - i / 12 * 3.4;
    return [0, 0, 0, Math.cos(i * 2.4) * r, 2.6 + i / 12 * 9.5, Math.sin(i * 2.4) * r, "#ffffff", new THREE.SphereGeometry(.42, 6, 5)];
  }));
}
const shining = (color, emissive) => new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(emissive) });

export class Snowmen {
  constructor(scene, M, high, around, lamps, shelters, small) {
    const spots = winterSpots(M, high, around, lamps, shelters, small), ground = drawnHeights(M, high);
    const place = (kind, size, shape, material) => {
      const list = spots.filter((s) => s.kind === kind), m = many(scene, shape, list.length, material);
      list.forEach((s, i) => put(m, i, s.x, s.y, ground(s.x, s.y), s.yaw, 0, [size, size, size]));
      return m;
    };
    this.men = place("snowman", 1, snowmanShape());
    this.trees = place("tree", .9, treeShape());
    this.stars = place("tree", .9, starShape(), shining(STAR, "#ffb800"));
    this.balls = BALLS.map((color, i) => place("tree", .9, ballsShape(i), shining(color, color)));
    this.men.castShadow = this.men.receiveShadow = this.trees.castShadow = true;
    this.meshes = [this.men, this.trees, this.stars, ...this.balls];
  }
  step(dt, E) {
    const lit = E.L.value;
    this.men.material.color.set("#ffffff").lerp(this.night ??= new THREE.Color(NIGHT), E.N.value);
    this.balls.forEach((m, i) => { m.material.emissiveIntensity = (.25 + .35 * Math.max(0, Math.sin(E.clock * 2.2 + i * 1.7))) * Math.max(.35, lit); });
    this.stars.material.emissiveIntensity = .4 + lit * .8;
  }
  remove() { for (const m of this.meshes) discard(m); }
}
