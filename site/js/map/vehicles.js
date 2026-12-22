// Draws the trams, trains, buses and funiculars that traffic.js moves.
import { clamp, pointAt } from "./geometry.js";
import { block, hide, many, put } from "./mesh.js";
import { buildRoutes, funicular, heightAt, KINDS, WIDEST } from "./routes.js";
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

export class Vehicles {
  constructor(scene, M, high, around) {
    this.traffic = new Traffic(buildRoutes(M, high, around));
    for (let i = 0; i < 1200; i++) this.traffic.step(.1); // two minutes, so that they are all over the map from the start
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
  }

  // far: the distance of the camera. Only width and height grow with it, so nothing slides along the track while zooming
  step(dt, far) {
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
  }
  place(mesh, i, r, d, length, wide, side = 0) {
    const at = pose(r, d, length, side);
    put(mesh, i, at.x, at.y, at.z, at.yaw, at.pitch, [length / KINDS[r.kind].l, wide, wide]);
  }
}
