// Petals and leaves falling from the trees: one points object for all of a kind. The graphics card moves them, from the
// clock alone, so they take no time here. Each one belongs to a tree: it comes loose beside the crown, sways down with
// the wind, and starts again. They are part of the 3D picture, so pins and labels (HTML above it) are never covered.
import { chance } from "./trees.js";

// each: how many per tree, up to most; size in metres (bigger than real, to be seen), time: seconds in the air,
// long: how much longer than wide, tip: 0 round like a petal, 1 pointed like a leaf
const KINDS = {
  petals: { each: 1, most: 2400, size: 2.3, time: 13, long: 1.3, tip: 0 },
  leaves: { each: 3, most: 11000, size: 2.7, time: 9, long: 1.5, tip: 1 },
};
const PHONE = .4; // of that on a phone
const RAIN = .75; // in heavy rain so many fewer
const NIGHT = "#747d95"; // the light on them on the dark page

// The trees they fall from: those with one of the colors, or all if there are none
export function shedding(treeColors, colors) {
  const L = treeColors.map((_, i) => i), some = L.filter((i) => colors.includes(treeColors[i]));
  return some.length ? some : L;
}
export const amountOf = (kind, trees, small) => Math.round(Math.min(KINDS[kind].most, trees * KINDS[kind].each) * (small ? PHONE : 1));

export class Falling {
  // clock: the map's own seconds, as a uniform
  constructor(scene, trees, kind, colors, clock, small) {
    const { size, time, long, tip } = KINDS[kind], from = shedding(trees.colors, colors), n = amountOf(kind, from.length, small);
    const at = [], seed = [], tint = [], c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const k = from[Math.floor(chance(i, 3) * from.length)], { x, y, h, r } = trees.spots[k];
      at.push(x, h, -y);
      seed.push(r, chance(i, 4), chance(i, 5) * 2 * Math.PI, .8 + chance(i, 6) * .5);
      c.set(colors.includes(trees.colors[k]) ? trees.colors[k] : colors[i % colors.length]).toArray(tint, i * 3);
    }
    const g = new THREE.BufferGeometry(), put = (name, list, of) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, of));
    put("position", at, 3); put("seed", seed, 4); put("tint", tint, 3);
    this.uniforms = { uT: clock, uTime: { value: time }, uSize: { value: size }, uShape: { value: new THREE.Vector2(long, tip) }, uScale: { value: 1 }, uRatio: { value: 1 }, uFog: { value: new THREE.Vector2() }, uLight: { value: new THREE.Color() } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.uniforms, vertexShader: FALL, fragmentShader: PIECE }));
    Object.assign(this.points, { frustumCulled: false, renderOrder: 1, visible: false }); // before the dots of a way: those stay on top
    this.count = n; this.night = new THREE.Color(NIGHT);
    scene.add(this.points);
  }

  step(dt, E) {
    const amount = E.falls && !E.o.calm ? 1 - RAIN * E.air.now.rain : 0, u = this.uniforms, { near, far } = E.q.S.fog;
    this.points.visible = amount > 0;
    this.points.geometry.setDrawRange(0, Math.round(this.count * amount));
    u.uScale.value = E.cam.projectionMatrix.elements[5] * E.h / 2; // pixels of a metre at a distance of one
    u.uRatio.value = E.R.getPixelRatio(); u.uFog.value.set(near, far);
    u.uLight.value.set("#ffffff").lerp(this.night, Math.max(E.N.value, E.air.dark * .4));
  }
  remove() { this.points.removeFromParent(); this.points.geometry.dispose(); this.points.material.dispose(); }
}

const FALL = `uniform float uT, uTime, uSize, uScale, uRatio; uniform vec2 uFog;
attribute vec4 seed; attribute vec3 tint;
varying vec3 vTint; varying vec3 vTurn; varying float vA;
void main() {
  float r = seed.x, a = seed.z, k = fract(seed.y + uT / (uTime * seed.w)); // k: 0 at the crown, 1 on the ground
  vec2 sway = vec2(sin(uT * 1.1 + a * 9.), cos(uT * .9 + a * 7.)) * .3, wind = vec2(1.7, .8) * k * k;
  vec3 p = position;
  p.xz += (vec2(cos(a), sin(a)) * (.95 + .25 * k) + sway * k + wind) * r;
  p.y += .4 + r * (1.1 + .8 * fract(a * 13.7)) * (1. - k);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  float w = gl_Position.w, turn = a * 5. + uT * (1. + fract(a * 3.1));
  gl_PointSize = uRatio * clamp(uSize * uScale / w, 3., 17.);
  vTint = tint;
  vTurn = vec3(cos(turn), sin(turn), 1. + .6 * abs(sin(uT * 1.7 + a * 11.)));
  vA = smoothstep(0., .08, k) * smoothstep(1., .9, k) * (1. - smoothstep(uFog.x, uFog.y, w));
}`;
const PIECE = `uniform vec3 uLight; uniform vec2 uShape;
varying vec3 vTint; varying vec3 vTurn; varying float vA;
void main() {
  vec2 p = gl_PointCoord * 2. - 1.;
  p = vec2(p.x * vTurn.x + p.y * vTurn.y, (p.y * vTurn.x - p.x * vTurn.y) * uShape.x * vTurn.z); // narrow while it turns over
  float edge = mix(dot(p, p), abs(p.y) + p.x * p.x, uShape.y);
  gl_FragColor = vec4(vTint * uLight, vA * smoothstep(1., .75, edge));
  #include <colorspace_fragment>
}`;
