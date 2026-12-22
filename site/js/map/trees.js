// The trees in every season: all in one color or each in its own, and bare ones with branches instead of a crown.
import { block, discard, many, put } from "./mesh.js";

const GREEN = "#a9d3a6"; // without a season
const NIGHT = "#2f4a3c"; // on the dark page, where all of them have the same color
const DIM = .17; // on the dark page, trees with colors of their own: this share of it
const WOOD = { trunk: "#6b594d", branch: "#7b685a", twig: "#8d7969", dim: .9 };

// A number from 0 to 1 that is always the same for the same tree, so that it keeps its color
export function chance(tree, nth = 0) {
  let h = Math.imul(tree + 1, 0x9e3779b1) ^ Math.imul(nth + 1, 0x85ebca6b);
  h = Math.imul(h ^ h >>> 15, 0xc2b2ae35);
  return ((h ^ h >>> 13) >>> 0) / 2 ** 32;
}
// One color of a list for each of n trees
export const colorsOf = (n, list) => Array.from({ length: n }, (_, i) => list[Math.floor(chance(i) * list.length)]);

export class Trees {
  // packed: the model's list; night: how much of the page's dark look is on (map3d.js)
  constructor(scene, packed, high, night, small) {
    Object.assign(this, { scene, small, spots: [], bare: null });
    for (let i = 0, x = 0, y = 0; i < packed.length; i += 3) {
      x += packed[i] / 2; y += packed[i + 1] / 2;
      this.spots.push({ x, y, h: high(x, y), r: packed[i + 2] / 4 });
    }
    this.shared = { uN: night, uOwn: { value: 0 }, uCover: { value: 0 }, uGreen: { value: new THREE.Color(NIGHT) }, uSnow: { value: new THREE.Color() } };
    this.crowns = many(scene, new THREE.IcosahedronGeometry(1, small ? 1 : 2), this.spots.length, coat(this.shared, DIM));
    this.crowns.castShadow = this.crowns.receiveShadow = true;
    this.spots.forEach(({ x, y, h, r }, i) => put(this.crowns, i, x, y, h + r * 1.15, 0, 0, [r, r * 1.12, r]));
  }

  // What a season does to them: its color or colors, or no leaves at all
  wear({ tree = GREEN, bare = false }) {
    const list = [tree].flat(), own = list.length > 1, c = new THREE.Color();
    this.colors = colorsOf(this.spots.length, list);
    // of its own color each one is a bit lighter or darker than the next
    this.colors.forEach((hex, i) => this.crowns.setColorAt(i, c.set(hex).multiplyScalar(own ? .92 + chance(i, 1) * .16 : 1)));
    this.crowns.instanceColor.needsUpdate = true;
    this.shared.uOwn.value = own || bare ? 1 : 0;
    this.crowns.visible = !bare;
    if (this.bare) discard(this.bare);
    this.bare = bare ? this.branches() : null;
  }
  branches() {
    const m = many(this.scene, bareShape(this.small), this.spots.length, coat(this.shared, WOOD.dim, { vertexColors: true }));
    m.castShadow = m.receiveShadow = true;
    this.spots.forEach(({ x, y, h, r }, i) => put(m, i, x, y, h, chance(i, 2) * 2 * Math.PI, 0, [r, r, r]));
    return m;
  }

  // n: how much of the dark look is on; snow: how much is falling, it covers them
  step(n, snow) {
    this.shared.uCover.value = snow * .62;
    this.shared.uSnow.value.set(n > .5 ? "#7d8494" : "#f2f5f7");
  }
}

// By day a tree has its own color. On the dark page that gets darker, or is the same green for all, and snow covers it.
function coat(shared, dim, options) {
  const m = new THREE.MeshLambertMaterial(options);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uDim: { value: dim } });
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uN, uOwn, uCover, uDim; uniform vec3 uGreen, uSnow;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 night = mix(uGreen, diffuseColor.rgb * uDim, uOwn);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, night, uN), uSnow, uCover);`);
  };
  return m;
}

// A bare tree, standing on the ground, for a crown with a radius of 1 metre: the trunk, branches, and twigs on them.
// It has fewer triangles than a crown.
function bareShape(small) {
  const parts = [], up = new THREE.Vector3(0, 1, 0), count = small ? 6 : 8, V = (p) => new THREE.Vector3(...p);
  const limb = (from, to, thick, color) => {
    const way = V(to).sub(V(from)), long = way.length(), g = new THREE.CylinderGeometry(thick * .45, thick, long, 3, 1, true);
    g.translate(0, long / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, way.normalize()));
    parts.push([0, 0, 0, ...from, color, g]);
  };
  // on the outside of the crown: turned around the trunk, and lifted from its middle (0) to its top (1)
  const tip = (turn, lift, reach) => {
    const a = lift * Math.PI / 2;
    return [Math.cos(turn) * Math.cos(a) * reach, 1.15 + Math.sin(a) * reach, Math.sin(turn) * Math.cos(a) * reach];
  };
  limb([0, 0, 0], [0, 1.2, 0], .11, WOOD.trunk);
  for (let i = 0; i < count; i++) {
    const turn = i * 2.4, lift = .06 + i * .618 % 1 * .85, root = [0, .45 + .6 * i / count, 0], end = tip(turn, lift, .95);
    limb(root, end, .06, WOOD.branch);
    const fork = root.map((v, k) => v + (end[k] - v) * .5);
    for (const side of small ? [1] : [1, -1]) limb(fork, tip(turn + side * .55, lift + .1, .92), .035, WOOD.twig);
  }
  return block(parts);
}
