// The light on the 3D map: where the sun stands, how dark it is, and what the weather does to it. And the rain.
import { ease } from "./geometry.js";
import { smooth } from "../../sun.js";

// What each kind of weather does: sun and sky (shares of their usual strength), cool (bluer light), mist and rain (0 to 1)
const WEATHER = {
  clear: { sun: 1, sky: 1, cool: 0, mist: 0, rain: 0 },
  cloudy: { sun: .45, sky: 1.12, cool: .15, mist: 0, rain: 0 },
  rain: { sun: .3, sky: 1.05, cool: .55, mist: .12, rain: .5 },
  heavy_rain: { sun: .18, sky: .95, cool: .75, mist: .3, rain: 1 },
  snow: { sun: .45, sky: 1.08, cool: .25, mist: .15, rain: 0 },
  fog: { sun: .3, sky: 1.05, cool: .1, mist: 1, rain: 0 },
};
// Switched off: with grey light or fog the map is hard to read, and looks broken to someone who doesn't expect it. The
// weather box still says it. To bring one back, take it out of this list.
const OFF = ["cloudy", "fog"];
// The light in the pictures of the buildings, and at night (the moon): from the south-west, half way up
const STILL = { azimuth: 238, elevation: 38 };
const LOWEST = 5; // degrees: with a lower sun the shadows would cross the whole map

export class Atmosphere {
  constructor() {
    this.sun = STILL; this.fixed = true; this.dark = 0;
    this.now = { ...WEATHER.clear }; this.goal = WEATHER.clear;
    this.warm = 0; // summer: 1
  }

  // sun: { azimuth, elevation, dark } from sun.js; sky: a key of WEATHER, or null for none
  set(sun, sky) { this.sun = sun; this.fixed = false; this.dark = sun.dark; this.goal = OFF.includes(sky) ? WEATHER.clear : WEATHER[sky] || WEATHER.clear; }
  jump() { this.now = { ...this.goal }; }

  // Moves towards the weather it should be; true while it still changes
  step(dt) {
    let busy = false;
    for (const k in this.now) { if (Math.abs(this.now[k] - this.goal[k]) > .004) { this.now[k] = ease(this.now[k], this.goal[k], 1 - Math.exp(-dt * 2.5)); busy = true; } else this.now[k] = this.goal[k]; }
    return busy;
  }

  // Where the light comes from: the sun, or after sunset the moon
  get from() { return this.fixed || this.sun.elevation < -1 ? STILL : { azimuth: this.sun.azimuth, elevation: Math.max(LOWEST, this.sun.elevation) }; }

  // Colors and strength of the two lights. n: how much of the page's dark look is on (0 to 1)
  light({ hemi, sun }, n, c = this.c ??= new THREE.Color()) {
    const h = this.fixed ? 90 : this.sun.elevation, w = this.now, tint = (color, to, k) => color.lerp(c.set(to), k);
    const low = h > -4 ? (1 - smooth(1.5, 9, h)) * smooth(-4, 0, h) : 0; // warm light while the sun is low
    const night = this.dark * (1 - n); // it gets dark on the light page too, but only so much that everything stays readable
    const change = h < -1 ? smooth(-1, -5, h) : smooth(-1, 3, h); // nothing between sun and moon, so the shadows don't jump
    const warm = this.warm * (1 - n) * (1 - this.dark) * (1 - w.cool); // only while the sun shines
    tint(tint(tint(hemi.color.set("#ffffff"), "#9aa8c4", n), "#ffd2ab", low * (.4 - .25 * n)), "#cbd5ec", Math.max(night, w.cool * .7));
    hemi.groundColor.set("#e4e6ea").lerp(c.set("#2c2f37"), n);
    hemi.intensity = ease(1.75, 2.85, n) * (1 - .16 * night) * w.sky;
    tint(tint(tint(sun.color.set("#fffaf1").lerp(c.set("#ffebd6"), warm), "#a9bbdc", n), "#ff8f42", low * (.9 - .35 * n)), "#9db0d8", Math.max(night, w.cool * .6));
    sun.intensity = ease(2.15, 1.9, n) * (1 + .08 * warm) * (1 - .5 * night) * ease(.12, 1, change) * w.sun;
  }

  // The fog: near and far away it begins and ends. dist: the distance of the camera
  fog(fog, dist, far) {
    const m = this.now.mist;
    fog.near = ease(Math.max(1500, dist * 1.25) * far, dist * .62, m);
    fog.far = ease(Math.max(4200, dist * 3.4) * far, dist * 1.95, m);
  }
  // The color behind the map: a touch darker on a light page at night and in bad weather
  behind(color, n) { return color.lerp((this.c ??= new THREE.Color()).set("#bcc6d8"), (1 - n) * Math.max(this.dark * .75, this.now.cool * .35)); }
}

// Falling streaks over the whole picture, as one points object. Like the snow it is drawn on the screen, not on the map.
export class Rain {
  constructor(scene, count) {
    const at = new Float32Array(count * 3).map(() => Math.random()), g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(at, 3));
    this.count = count;
    this.uniforms = { uT: { value: 0 }, uA: { value: 0 }, uS: { value: 1 }, uC: { value: new THREE.Color() } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: this.uniforms, vertexShader: FALL, fragmentShader: STREAK }));
    Object.assign(this.points, { frustumCulled: false, renderOrder: 9, visible: false });
    scene.add(this.points);
  }
  // amount: 0 to 1; n: the page's dark look
  step(amount, clock, ratio, n) {
    this.points.visible = amount > .01;
    if (!this.points.visible) return;
    this.points.geometry.setDrawRange(0, Math.round(this.count * Math.min(1, .3 + amount * .7)));
    this.uniforms.uT.value = clock; this.uniforms.uS.value = ratio;
    this.uniforms.uA.value = Math.min(1, amount * 2) * .55;
    this.uniforms.uC.value.set("#5f7597").lerp((this.c ??= new THREE.Color()).set("#c6d6ef"), n);
  }
}
const FALL = `uniform float uT, uS; varying float vA;
void main() {
  float speed = 1.5 + fract(position.z * 57.3) * .8, y = fract(position.y - uT * speed);
  vA = .45 + fract(position.z * 91.7) * .55;
  gl_Position = vec4(fract(position.x + (1. - y) * .05) * 2.2 - 1.1, y * 2.3 - 1.15, 0., 1.);
  gl_PointSize = uS * (20. + fract(position.z * 23.1) * 16.);
}`;
const STREAK = `uniform float uA; uniform vec3 uC; varying float vA;
void main() {
  vec2 p = gl_PointCoord - .5;
  float line = smoothstep(.045, .0, abs(p.x - p.y * .1)) * smoothstep(.5, .2, abs(p.y));
  gl_FragColor = vec4(uC, uA * vA * line);
}`;
