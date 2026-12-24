// Draws the trams, trains, buses and funiculars that traffic.js moves.
import { clamp, pointAt } from "./geometry.js";
import { block, glowing, hide, light, many, put } from "./mesh.js";
import { funicular, heightAt, KINDS, planRoutes, WIDEST } from "./routes.js";
import { carsOf, Funicular, Traffic } from "./traffic.js";

// Bottom, body, windows and roof of one car
const carShape = ({ l, w, h, color }) => block([
  [l + .3, .3, w + .4, 0, .15, 0, "#8d93a0"],
  [l, h * .42, w, 0, h * .27, 0, color],
  [l * .985, h * .3, w * .97, 0, h * .63, 0, "#2b3340"],
  [l, h * .2, w, 0, h * .88, 0, "#ffffff"],
]);

// Where a car stands: its middle, direction and slope, from the two places its wheels are at
export function pose(r, d, length, side = 0) {
  const reach = Math.max(1, length * .34), a = pointAt(r, d - reach), b = pointAt(r, d + reach), za = heightAt(r, d - reach), zb = heightAt(r, d + reach);
  const dx = b[0] - a[0], dy = b[1] - a[1], run = Math.hypot(dx, dy) || 1;
  return { x: (a[0] + b[0]) / 2 + dy / run * side, y: (a[1] + b[1]) / 2 - dx / run * side, z: (za + zb) / 2, yaw: Math.atan2(dy, dx), pitch: Math.atan2(zb - za, run) };
}

// The traffic of a campus, two minutes after it began: so it is all over the map from the start
export function* makeTraffic(M, high, around) {
  const plan = yield* planRoutes(M, high, around); yield;
  const traffic = new Traffic(plan);
  for (let i = 0; i < 600; i++) { if (i % 10 === 0) yield; traffic.step(.2); }
  return traffic;
}

export class Vehicles {
  constructor(scene, M, high, around, traffic) {
    this.traffic = traffic;
    const rope = funicular(M, high, around);
    this.rope = rope && new Funicular(rope);
    this.fleets = Object.keys(KINDS).map((kind) => {
      const group = this.traffic.vehicles.filter((v) => this.traffic.routes[v.circuit[0]].kind === kind), n = kind === "fun" ? rope ? 2 : 0 : group.length * KINDS[kind].cars;
      if (!n) return null;
      const mesh = many(scene, carShape(KINDS[kind]), n);
      mesh.receiveShadow = true;
      return { kind, group, mesh };
    }).filter(Boolean);
    this.materials = this.fleets.map((f) => f.mesh.material);
    this.addLights(scene);
  }

  // White in front with a bit of light on the street, red at the back. Not on the funiculars.
  addLights(scene) {
    const n = this.traffic.vehicles.length, lamp = new THREE.BoxGeometry(.3, .55, 1), beam = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(.5, 0, 0);
    if (!n) return;
    const onStreet = { map: beamPicture(), blending: THREE.AdditiveBlending, depthWrite: false };
    this.lights = [many(scene, lamp, n, glowing("#fff4d6")), many(scene, lamp, n, glowing("#ff3427")), many(scene, beam, n, glowing("#ffe2ad", onStreet))];
  }
  stepLights(on, wide) {
    if (!this.lights) return;
    this.lights.forEach((m, i) => light(m, on, i === 2 ? .5 : 1));
    if (on <= .02) return;
    const [front, back, beam] = this.lights;
    this.traffic.vehicles.forEach((v, i) => {
      const k = v.r && KINDS[v.r.kind], tail = v.r && v.d - v.r.len, [lo, hi] = v.r?.see || [0, 0];
      // only the ends that can be seen: not in a hall, not beyond the edge
      if (k && v.d > lo + 2 && v.d <= hi) { const a = pose(v.r, v.d - .1, 3); put(front, i, a.x, a.y, a.z + k.h * .3 * wide, a.yaw, a.pitch, [1, wide, k.w * wide * .7]); put(beam, i, a.x, a.y, a.z + .15, a.yaw, a.pitch, [16, 1, 7]); } else { hide(front, i); hide(beam, i); }
      if (k && tail >= lo && tail < hi - 2) { const a = pose(v.r, tail + .1, 3); put(back, i, a.x, a.y, a.z + k.h * .3 * wide, a.yaw, a.pitch, [1, wide, k.w * wide * .7]); } else hide(back, i);
    });
    for (const m of this.lights) m.instanceMatrix.needsUpdate = true;
  }

  // far: the distance of the camera. Only width and height grow with it, so nothing slides along the track while zooming
  step(dt, far, on) {
    this.traffic.step(dt);
    this.rope?.step(dt);
    const wide = 1 + (WIDEST - 1) * clamp((far - 900) / 1300, 0, 1);
    for (const { kind, group, mesh } of this.fleets) {
      if (kind === "fun") this.rope.cars().forEach(([d, side], i) => this.place(mesh, i, this.rope.r, d, KINDS.fun.l, wide, side));
      let i = 0;
      for (const v of group) {
        const cars = v.r ? carsOf(v) : Array(KINDS[kind].cars).fill(null);
        for (const car of cars) { if (car) this.place(mesh, i, v.r, car[0], car[1], wide); else hide(mesh, i); i++; }
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.stepLights(on, wide);
  }
  place(mesh, i, r, d, length, wide, side = 0) {
    const at = pose(r, d, length, side);
    put(mesh, i, at.x, at.y, at.z, at.yaw, at.pitch, [length / KINDS[r.kind].l, wide, wide]);
  }
}

// Light in front of a vehicle: bright at the lamp, gone at the far end
function beamPicture() {
  const cv = document.createElement("canvas"), c = cv.getContext("2d");
  cv.width = cv.height = 64;
  const g = c.createRadialGradient(4, 32, 1, 4, 32, 60);
  g.addColorStop(0, "#fff"); g.addColorStop(.35, "#777"); g.addColorStop(1, "#000");
  c.fillStyle = g;
  c.beginPath(); c.moveTo(0, 24); c.lineTo(64, 0); c.lineTo(64, 64); c.lineTo(0, 40); c.fill();
  return new THREE.CanvasTexture(cv);
}
