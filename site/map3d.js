// The 3D campus (from the design by a friend): a module, loaded only for the map. Needs THREE (vendor/three.min.js)
// and the campus data from img/model/<campus>.js (window.MODEL).
// The campus as a 3D model. One class for the live map and for the still pictures of single buildings.
// What moves and what was added later has its own files in js/map/.
import { Atmosphere, Rain } from "./js/map/atmosphere.js";
import { Falling } from "./js/map/falling.js";
import { decode as dec, ease, K, LAND_COLS, landRows, line, surroundings } from "./js/map/geometry.js";
import { Lakeside, moreBoats } from "./js/map/lakeside.js";
import { Lamps } from "./js/map/lamps.js";
import { block, glowing, light, many, put as place } from "./js/map/mesh.js";
import { People } from "./js/map/people.js";
import { Shelters } from "./js/map/shelters.js";
import { Station } from "./js/map/station.js";
import { Trees } from "./js/map/trees.js";
import { Vehicles } from "./js/map/vehicles.js";

const MAP3D = (() => {
  const RAD = Math.PI / 180;
  // Lit by floodlights in the evening: the main buildings of ETH and UZH, and the houses that make up the Grossmünster
  const LIT = { s: .23, g: 1.3 }; // buildings without a color in the evening: the share of lit windows, and how bright
  const FLOODLIT = ["HG", "KOL"], GROSSMUENSTER = new Set([3106, 3122, 3150, 3151, 3161, 3175, 3197]);
  const C = { land: "#f3f4f6", park: "#dcebd6", wood: "#c9dfc4", water: "#aed9ee", road: "#d9dce2", path: "#e5e7eb", rail: "#c4c8d0", ink: "#5a606c", side: "#cfd3da", sky: "#eceef2", nsky: "#15171c", rest: "#d5dae2", rest2: "#5b626f" };
  const breathe = () => new Promise((r) => setTimeout(r));
  const P3 = ([x, y], h) => [x, h, -y];
  const face = (B, pts, uvs, kind, seed) => {
    const a = pts[0], b = pts[1], d = pts[pts.length - 1], u0 = b[0] - a[0], u1 = b[1] - a[1], u2 = b[2] - a[2], v0 = d[0] - a[0], v1 = d[1] - a[1], v2 = d[2] - a[2];
    let n0 = u1 * v2 - u2 * v1, n1 = u2 * v0 - u0 * v2, n2 = u0 * v1 - u1 * v0; const l = Math.hypot(n0, n1, n2) || 1, k = B.p.length / 3; n0 /= l; n1 /= l; n2 /= l;
    for (let i = 0; i < pts.length; i++) { B.p.push(pts[i][0], pts[i][1], pts[i][2]); B.n.push(n0, n1, n2); B.f.push(uvs ? uvs[i][0] : 0, uvs ? uvs[i][1] : 0, seed, kind); if (i > 1) B.i.push(k, k + i - 1, k + i); }
  };
  const wall = (B, a, b, z0, z1, u, seed) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); face(B, [P3(a, z0), P3(b, z0), P3(b, z1), P3(a, z1)], [[u, 0], [u + L, 0], [u + L, z1 - z0], [u, z1 - z0]], 0, seed); return u + L; };
  const walls = (B, p, z0, z1, seed) => { let u = 0; for (let i = 0; i < p.length; i++) u = wall(B, p[i], p[(i + 1) % p.length], z0, z1, u, seed); };
  const cap = (B, p, holes, h, seed) => { const V = (r) => r.map(([x, y]) => new THREE.Vector2(x, y)), k = B.p.length / 3; for (const q of [p, ...holes].flat()) { B.p.push(q[0], h, -q[1]); B.n.push(0, 1, 0); B.f.push(0, 0, seed, 1); } for (const t of THREE.ShapeUtils.triangulateShape(V(p), holes.map(V))) B.i.push(k + t[0], k + t[1], k + t[2]); };
  const house = (B, r, seed) => {
    const [kind, b0, e0, rs, hip, , ring, ext, ...rest] = r, p = line(ring), n = p.length, z0 = b0 * K, E = e0 * K, rise = rs * K, holes = rest.map(line), E2 = kind === 2 ? E + rise : E;
    walls(B, p, z0, E, seed); for (const h of holes) walls(B, h, z0, E2, seed);
    if (kind === 0) cap(B, p, holes, E, seed);
    if (kind === 1) { const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], to = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], m1 = mid(p[1], p[2]), m2 = mid(p[3], p[0]), r1 = P3(to(m1, m2, hip / 100), E + rise), r2 = P3(to(m2, m1, hip / 100), E + rise), q = p.map((a) => P3(a, E)); face(B, [q[0], q[1], r1, r2], null, 2, seed); face(B, [q[2], q[3], r2, r1], null, 2, seed); face(B, [q[1], q[2], r1], null, 2, seed); face(B, [q[3], q[0], r2], null, 2, seed); }
    if (kind === 2) { const d = line(ext), s = p.map((a, i) => [a[0] + d[i][0], a[1] + d[i][1]]); for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(B, [P3(p[i], E), P3(p[j], E), P3(s[j], E2), P3(s[i], E2)], null, 2, seed); } cap(B, s, holes, E2, seed); }
    if (kind === 3) { const m = p.reduce((s, a) => [s[0] + a[0] / n, s[1] + a[1] / n], [0, 0]); for (let i = 0; i < n; i++) face(B, [P3(p[i], E), P3(p[(i + 1) % n], E), P3(m, E + rise)], null, 2, seed); }
  };
  // The ETH dome and the University tower are not in the map data, so they are modelled here.
  const landmarks = (M, part) => {
    const turn = (B, prof, cx, cy, z) => { const n = 40; for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < n; i++) { const q = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)], a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI, [r0, h0] = prof[k], [r1, h1] = prof[k + 1]; face(B, [P3(q(r0, a), z + h0), P3(q(r0, b), z + h0), P3(q(r1, b), z + h1), P3(q(r1, a), z + h1)], null, 2, .5); } };
    const box = (B, cx, cy, z, w, h, rot) => { const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [cx + (x * Math.cos(rot) - y * Math.sin(rot)) * w / 2, cy + (x * Math.sin(rot) + y * Math.cos(rot)) * w / 2]); walls(B, p, z, z + h, .5); cap(B, p, [], z + h, .5); };
    const hg = part("HG"), ko = part("KOL"), ox = 2683600 - M.e, oy = 1247700 - M.n, Z = 400 - M.z, dome = [], bell = [];
    for (let i = 0; i <= 14; i++) { const a = i / 14 * 1.42; dome.push([13.2 * Math.cos(a) ** .92, 38.2 + 14.6 * Math.sin(a)]); } for (let i = 0; i <= 10; i++) { const a = i / 10 * 1.42; bell.push([8 * Math.cos(a) ** .8, 54.7 + 9 * Math.sin(a)]); }
    turn(hg, [[14.2, 0], [14.2, 27], [15, 27.2], [15, 28.4], [13.2, 28.6], [13.2, 37], [14.1, 37.2], [14.1, 38.2], ...dome, [2, 53], [2, 57], [2.7, 57.4], [.9, 60], [.1, 65]], ox + 187, oy + 192, Z + 50);
    const tx = ox + 203, ty = oy + 8, tz = Z + 47.5, r = .384; box(ko, tx, ty, tz, 13, 47, r); box(ko, tx, ty, tz + 47, 14.4, 1.3, r); box(ko, tx, ty, tz + 48.3, 11.6, 6.4, r); turn(ko, [...bell, [1.5, 66], [.1, 72]], tx, ty, tz);
  };

  return class {
    constructor(canvas, o = {}) {
      this.o = o; this.cv = canvas; this.S = {}; this.N = { value: o.night || 0 }; this.night = this.N.value; this.L = { value: 0 }; this.lights = 0; this.snow = { value: 0 }; this.gsnow = { value: 0 }; this.T = { value: 0 }; this.snowy = 0; this.up = { value: o.still ? 1 : 0 }; this.cam = new THREE.PerspectiveCamera(28, 1, 20, 24000); this.c = { x: 0, y: 0, d: 1600, az: 20, tilt: 46 }; this.g = { ...this.c }; this.shift = [0, 0]; this.dirty = true; this.clock = 0; this.air = new Atmosphere(); this.wear(o.season || {});
      const r = this.R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.setPixelRatio(Math.min(devicePixelRatio, o.small ? 2 : 2));
      this.ray = new THREE.Raycaster(); this.v = new THREE.Vector3();
    }
    paint(M, px, cx, cy, w, h) { // the ground, drawn flat: parks, water, streets, names
      const cv = document.createElement("canvas"); cv.width = Math.round(w * px); cv.height = Math.round(h * px); const c = cv.getContext("2d"); c.fillStyle = C.land; c.fillRect(0, 0, cv.width, cv.height); c.setTransform(px, 0, 0, -px, (w / 2 - cx) * px, (h / 2 + cy) * px);
      const run = (p) => p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
      for (const k of ["park", "wood", "water"]) { c.fillStyle = C[k]; for (const p of M[k]) { c.beginPath(); for (const r of p) { run(line(r)); c.closePath(); } c.fill(); } }
      c.lineCap = c.lineJoin = "round"; const wd = [13, 11, 9, 6.4, 3.8, 1.9, 1.4]; for (const k of [5, 4, 3, 2, 1, 0, 6]) { c.strokeStyle = k === 6 ? C.rail : k === 5 ? C.path : C.road; c.lineWidth = wd[k]; c.beginPath(); for (const s of M.roads[k]) run(line(s)); c.stroke(); }
      if (!this.o.still) { c.fillStyle = C.ink; c.textAlign = "center"; c.textBaseline = "middle"; for (const [n, x, y, a, k] of M.names) { if (k > 3) continue; let r = a * RAD; if (Math.cos(r - .35) < 0) r += Math.PI; c.save(); c.translate(x, y); c.rotate(r); c.scale(1, -1); c.font = `800 ${k < 2 ? 11 : k < 3 ? 9.5 : 7.5}px "Nunito",sans-serif`; c.fillText(n, 0, 0); c.restore(); } if (M.key === "zentrum") { c.save(); c.translate(-372, 300); c.rotate(1.42); c.scale(1, -1); c.font = `700 20px "Nunito",sans-serif`; c.fillStyle = "#3f7f95"; c.fillText("Limmat", 0, 0); c.restore(); } }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    }
    async load(key, M) {
      if (this.S[key]) { this.use(key); return; }
      M.key = key; const S = new THREE.Scene(), big = key === "zentrum", small = this.o.small, hw = M.w / 2, hd = M.d / 2; S.background = new THREE.Color(); S.fog = new THREE.Fog(0, 1, 2);
      const [nx, ny] = M.grid, g = dec(M.land), z = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) z[j * nx + i] = g[j * nx + i] + (i ? z[j * nx + i - 1] : j ? z[(j - 1) * nx] : 0); for (let i = 0; i < z.length; i++) z[i] *= K;
      const high = (x, y) => { const u = Math.min(nx - 1.001, Math.max(0, (x + hw) / M.w * (nx - 1))), v = Math.min(ny - 1.001, Math.max(0, (y + hd) / M.d * (ny - 1))), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * nx + i; return (z[q] * (1 - a) + z[q + 1] * a) * (1 - b) + (z[q + nx] * (1 - a) + z[q + nx + 1] * a) * b; };
      const geo = (p, i, extra = {}) => { const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); for (const k in extra) q.setAttribute(k, new THREE.Float32BufferAttribute(extra[k][0], extra[k][1])); if (i) q.setIndex(i); return q; };
      // ground: a rounded plate with the real hills
      const ao = new Image(); ao.src = M.ao; await ao.decode(); const at = new THREE.Texture(ao); at.needsUpdate = true; at.flipY = true; await breathe();
      const tx = this.paint(M, big ? (small ? .95 : 1.45) : small ? 1.6 : 2.6, 0, 0, M.w, M.d); await breathe(); const box = [120, 250, 900, 1040], tz = big ? this.paint(M, small ? 2 : 3.4, ...box) : tx; await breathe();
      const rows = landRows(M), cols = LAND_COLS, pos = [], uv = [], ix = [], rim = [[], []];
      rows.forEach((y, j) => { const t = Math.max(0, Math.abs(y) - (hd - M.r)), xm = hw - M.r + Math.sqrt(Math.max(0, M.r ** 2 - t * t)); for (let i = 0; i <= cols; i++) { const x = -xm + 2 * xm * i / cols; pos.push(x, high(x, y), -y); uv.push((x + hw) / M.w, (y + hd) / M.d); if (i < cols && j < rows.length - 1) { const a = j * (cols + 1) + i, b = a + cols + 1; ix.push(a, a + 1, b + 1, a, b + 1, b); } } rim[0].push([-xm, y]); rim[1].push([xm, y]); });
      const around = this.o.still ? null : surroundings(M), lamps = around && new Lamps(S, M, high, around, small); await breathe();
      const lg = geo(pos, ix, { uv: [uv, 2] }); lg.computeVertexNormals(); const lm = new THREE.MeshLambertMaterial({ map: tx });
      lm.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uN: this.N, uSnow: this.gsnow, uAO: { value: at }, uDet: { value: tz }, uBox: { value: new THREE.Vector4((box[0] - box[2] / 2 + hw) / M.w, (box[1] - box[3] / 2 + hd) / M.d, box[2] / M.w, box[3] / M.d) }, uHas: { value: big ? 1 : 0 }, uL: this.L, uPool: { value: lamps?.pools || null }, uLit: lamps?.lit || { value: 0 } });
        s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uN, uHas, uSnow, uL, uLit; uniform sampler2D uAO, uDet, uPool; uniform vec4 uBox;").replace("#include <map_fragment>", `vec2 du = (vMapUv - uBox.xy) / uBox.zw; vec3 g0 = texture2D(map, vMapUv).rgb, g1 = texture2D(uDet, du).rgb; float inn = uHas * step(0., du.x) * step(du.x, 1.) * step(0., du.y) * step(du.y, 1.); vec3 day = mix(g0, g1, inn);
          float ao = mix(1., texture2D(uAO, vMapUv).g, .62); vec3 sr = pow(day, vec3(.4545)); float lu = dot(sr, vec3(.3, .59, .11)); float wet = smoothstep(.02, .09, sr.b - sr.r); vec3 dk = vec3(.145, .153, .178) + max(0., .95 - lu) * vec3(.74, .78, .86) + (sr - lu) * vec3(.55, .6, .9); dk += smoothstep(.66, .5, lu) * .34; float sn = uSnow * (1. - wet * .85) * mix(.45, .93, smoothstep(.86, .94, lu)); day = mix(day, vec3(.97, .975, .99), sn); dk = mix(dk, vec3(.36, .38, .44), sn * .8); diffuseColor.rgb = mix(day, pow(max(dk, 0.), vec3(2.2)), uN) * ao;`)
          .replace("#include <emissivemap_fragment>", "float pool = uL * uLit * texture2D(uPool, vMapUv).g; totalEmissiveRadiance += pool * vec3(1., .66, .3) * mix(.1, .15 + diffuseColor.g * .8, uN); diffuseColor.rgb *= mix(vec3(1.), vec3(1., .93, .78), pool * (1. - uN));"); };
      const land = new THREE.Mesh(lg, lm); land.receiveShadow = true; S.add(land);
      const low = -34, edge = [...rim[1], ...rim[0].reverse()], sp = [], si = []; edge.forEach(([x, y], i) => { sp.push(x, high(x, y), -y, x, low, -y); const a = i * 2, b = (i + 1) % edge.length * 2; si.push(a, a + 1, b + 1, a, b + 1, b); }); const sg = geo(sp, si); sg.computeVertexNormals(); const sideM = new THREE.MeshLambertMaterial({ color: C.side, side: THREE.DoubleSide }); S.add(new THREE.Mesh(sg, sideM)); await breathe();
      // houses
      const mk = () => ({ p: [], n: [], f: [], i: [] }), A = mk(), lit = mk(), U = M.codes.map(mk), part = (k) => U[M.codes.findIndex((x) => x.split("+").includes(k))];
      for (let q = 0; q < M.houses.length; q++) { const r = M.houses[q]; if (big && q === 4751) continue; house(r[5] ? U[r[5] - 1] : big && GROSSMUENSTER.has(q) ? lit : A, r, (q * .61803) % 1); if (q % 1200 === 1199) await breathe(); }
      const wallTop = U.map((B) => { let t = -1e9; for (let i = 0; i < B.f.length; i += 4) if (B.f[i + 3] === 0) t = Math.max(t, B.p[i / 4 * 3 + 1]); return t; }); if (big) landmarks(M, part);
      const mat = (u) => { const m = new THREE.MeshLambertMaterial(); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u, { uN: this.N, uL: this.L, uUp: this.up, uT: this.T, uSnow: this.gsnow });
        s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 info; varying vec4 vI; varying float vY; uniform float uUp, uHop;").replace("#include <begin_vertex>", `#include <begin_vertex>\nvI = info; vY = position.y; float wait = clamp(length(position.xz - vec2(120., -300.)) / 1500., 0., 1.) * .55 + info.z * .12; float e = clamp((uUp * 1.7 - wait) / .9, 0., 1.); e = 1. - pow(1. - e, 3.); transformed.y += (e - 1.) * 90. + uHop;`);
        s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vI; varying float vY; uniform vec3 uDay, uNight, uLit; uniform vec2 uY; uniform float uShare, uGain, uEm, uFlood, uN, uL, uFill, uGlass, uT, uSnow; float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}").replace("#include <color_fragment>", `float wl = 1. - step(.5, vI.w), top = uY.x + uFill * (uY.y - uY.x), dep = top + sin(vI.x * .32 + uT * 2.2) * .55 - vY, fl = mix(1., max(smoothstep(-.25, .25, dep), step(.985, uFill)), uGlass * wl), rf = mix(0., .26, uGlass * (1. - wl) * step(uFill, .985)), lip = uGlass * wl * step(uFill, .985) * smoothstep(1.1, .3, abs(dep)); vec3 dc = mix(mix(uDay, vec3(1.), .72), uDay, fl); dc = mix(dc, vec3(1.), rf); dc = mix(dc, uDay * 1.12 + .1, lip * .7); float roofy = smoothstep(.5, 1., vI.w); dc = mix(dc, vec3(.97, .975, .99), uSnow * roofy * mix(.9, .35, uGlass)); vec3 nc = mix(mix(uNight, vec3(.16, .17, .2), .72), uNight, fl); nc = mix(nc, vec3(.17, .18, .21), rf * 1.5); nc = mix(nc, vec3(.42, .44, .5), uSnow * roofy * .5); diffuseColor.rgb = mix(dc, nc, uN) * mix(1., mix(.80, 1., smoothstep(0., 15., vI.y)), wl) * (.97 + .05 * vI.z);
          vec2 ce = vec2(vI.x / 3.1, vI.y / 3.5), id = floor(ce), f = fract(ce); float fw = max(fwidth(ce.x), fwidth(ce.y)), win = step(.24, f.x) * step(f.x, .76) * step(.26, f.y) * step(f.y, .82) * wl, fa = smoothstep(.75, .3, fw); diffuseColor.rgb *= 1. - mix(.3, win, fa) * wl * mix(.10, .25, uN); float on = step(1. - uShare * mix(.12, 1., fl), hs(id + floor(vI.z * 977.)));`).replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += uL * (uLit * uGain * mix(.3 * uShare * fl, win * on, fa) * wl + uLit * uEm * mix(.22, 1., fl) * (1. - rf * 1.6) + uLit * lip * .5 + uFlood * mix(.3, 1., uN) * diffuseColor.rgb * mix(mix(.12, .7, roofy), mix(1.15, .45, smoothstep(0., 45., vI.y)), wl));"); }; return m; };
      const paint = (day, night, lit, share, gain, em) => ({ uDay: { value: new THREE.Color(day) }, uNight: { value: new THREE.Color(night) }, uLit: { value: new THREE.Color(lit) }, uShare: { value: share }, uGain: { value: gain }, uEm: { value: em }, uHop: { value: 0 }, uFlood: { value: 0 }, uFill: { value: 1 }, uGlass: { value: 0 }, uY: { value: new THREE.Vector2(0, 1) } });
      const add = (B, u, code) => { const q = geo(B.p, B.i, { normal: [B.n, 3], info: [B.f, 4] }), m = new THREE.Mesh(q, mat(u)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.code = code; S.add(m); return m; };
      add(A, paint("#fcfcfd", "#464c58", "#ffcf94", .27, 1.4, 0)); if (lit.i.length) { const u = paint("#fcfcfd", "#6b6a68", "#ffcf94", .1, 1, 0); u.uFlood.value = .95; add(lit, u); } await breathe();
      const uni = {}, hit = []; M.codes.forEach((cs, i) => { const u = paint(C.rest, C.rest2, "#ffcf94", LIT.s, LIT.g, 0), m = add(U[i], u, cs), sp = M.spots[cs.split("+")[0]]; if (sp) u.uY.value.set(Math.min(high(sp[0], sp[1]), wallTop[i] - 4), wallTop[i]); u.goal = null; if (cs.split("+").some((k) => FLOODLIT.includes(k))) u.uFlood.value = .5; hit.push(m); for (const k of cs.split("+")) (uni[k] ??= []).push(u); });
      // trees
      const tv = dec(M.trees), trees = new Trees(S, tv, high, this.N, small), xt = this.o.still ? null : this.winter(S, M, high, tv); await breathe();
      // soft shadow under the plate
      const q = document.createElement("canvas"); q.width = q.height = 256; const k = q.getContext("2d"), gr = k.createRadialGradient(128, 128, 40, 128, 128, 128); gr.addColorStop(0, "rgba(24,28,40,.36)"); gr.addColorStop(1, "rgba(24,28,40,0)"); k.fillStyle = gr; k.fillRect(0, 0, 256, 256); const pl = new THREE.Mesh(new THREE.PlaneGeometry(M.w * 1.7, M.d * 1.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(q), transparent: true, depthWrite: false, fog: false })); pl.rotation.x = -Math.PI / 2; pl.position.y = low - 2; S.add(pl);
      // light
      const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), far = big ? (this.o.still ? 420 : 980) : Math.max(M.w, M.d) * .62, sc = big ? [120, 280] : [0, 0]; sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -far, right: far, top: far, bottom: -far, near: 100, far: 7000 }); const ms = Math.min(this.R.capabilities.maxTextureSize, small ? 4096 : 8192); sun.shadow.mapSize.set(ms, ms); sun.shadow.normalBias = 1; sun.shadow.bias = -.0004; sun.shadow.radius = 4; S.add(hemi, sun, sun.target);
      const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 18), new THREE.MeshBasicMaterial({ color: "#1b1d22", transparent: true, fog: false }), 900), ghost = new THREE.InstancedMesh(dots.geometry, new THREE.MeshBasicMaterial({ color: "#1b1d22", transparent: true, opacity: .28, depthTest: false, fog: false }), 400); dots.frustumCulled = ghost.frustumCulled = false; dots.count = ghost.count = 0; dots.renderOrder = 2; ghost.renderOrder = 3; S.add(dots, ghost);
      this.S[key] = { S, M, high, uni, hit, land, hemi, sun, sc, sideM, trees, xt, dots, ghost, way: null, ring: null, far, life: around && this.alive(S, M, high, around), around, lamps }; this.dress(this.S[key]); this.sunAt(this.S[key], sc); this.use(key); this.look(true); this.R.compile(S, this.cam);
    }
    // The season: what it turns on (seasons.js), and whether petals and leaves may be in the air
    wear(season, falls = false) {
      if (JSON.stringify(season) !== JSON.stringify(this.season)) this.season = season;
      this.falls = falls; this.gsnow.value = season.snowGround ? 1 : 0; this.air.warm = season.warm ? 1 : 0; this.dirty = true;
    }
    // Puts a campus in the season's clothes. What the last season brought goes first, so that nothing of it stays
    dress(q) {
      const { season, o: { small } } = this, { S, M, high, around, life, trees } = q;
      q.worn = season; trees.wear(season); this.R.shadowMap.needsUpdate = true;
      if (!life) return;
      for (const x of life.extra) x.remove();
      life.extra = ["petals", "leaves"].filter((kind) => season[kind]).map((kind) => new Falling(S, trees, kind, season[kind], this.T, small));
      if (season.lake) life.extra.push(new Lakeside(S, M, high, around, small));
    }

    // Winter: snow on the trees, a few small Christmas trees and snowmen.
    winter(S, M, high, tv) {
      const small = this.o.small, mm = new THREE.Matrix4();
      // snow caps on every tree
      const n = tv.length / 3, capM = new THREE.MeshLambertMaterial({ color: "#ffffff", transparent: true, opacity: 0 }), caps = new THREE.InstancedMesh(new THREE.SphereGeometry(1, small ? 8 : 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), capM, n); let x = 0, y = 0; const trees = [];
      for (let i = 0; i < n; i++) { x += tv[i * 3]; y += tv[i * 3 + 1]; const r = tv[i * 3 + 2] / 4, X = x / 2, Y = y / 2, h = high(X, Y); trees.push([X, Y, r]); mm.makeScale(r * .9, r * .78, r * .9).setPosition(X, h + r * 1.15 + r * .42, -Y); caps.setMatrixAt(i, mm); }
      caps.visible = false; S.add(caps);
      // a few small decorated Christmas trees and snowmen next to the buildings
      const deco = new THREE.Group(), green = new THREE.MeshLambertMaterial({ color: "#2f6b3c" }), star = new THREE.MeshLambertMaterial({ color: "#ffd44d", emissive: new THREE.Color("#ffb800"), emissiveIntensity: .4 }), balls = ["#d6283a", "#f2c14e", "#3b7dd8", "#ffffff"].map((c) => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c), emissiveIntensity: 0 })), white = new THREE.MeshLambertMaterial({ color: "#ffffff" }), orange = new THREE.MeshLambertMaterial({ color: "#f08a24" }), dark = new THREE.MeshLambertMaterial({ color: "#1b1d22" });
      const PK = [], hg = M.spots?.HG; if (hg && M.park) { let best = null; for (const r of M.park) { const p = line(r[0]); if (p.length < 3) continue; let ar = 0, cx = 0, cy = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; ar += x1 * y2 - x2 * y1; cx += x1; cy += y1; } ar = Math.abs(ar / 2); cx /= p.length; cy /= p.length; if (Math.hypot(cx - hg[0], cy - hg[1]) < 320 && ar > 2500 && (!best || ar > best[2])) best = [cx, cy, ar]; } if (best) PK.push([best[0] - 12, best[1] + 7], [best[0] + 14, best[1] - 9]); }
      const spots = Object.values(M.spots || {}), rnd = ((a) => () => (a = (a * 16807) % 2147483647) / 2147483647)(7), pick = Math.min(spots.length, small ? 5 : 9);
      for (let j = 0; j < pick + PK.length; j++) { const pk = j < PK.length, sp = pk ? PK[j] : spots[Math.floor(rnd() * spots.length)], a = rnd() * 6.28, X = sp[0] + (pk ? 0 : Math.cos(a) * 26), Y = sp[1] + (pk ? 0 : Math.sin(a) * 26), h = high(X, Y), g = new THREE.Group(); g.position.set(X, h, -Y);
        if (pk || (j - PK.length) % 3 !== 2) { for (const [r, hh, yy] of [[5, 7, 4], [4, 6, 8], [2.8, 5, 11.5]]) { const c = new THREE.Mesh(new THREE.ConeGeometry(r, hh, 9), green); c.position.y = yy; c.castShadow = true; g.add(c); } const st = new THREE.Mesh(new THREE.OctahedronGeometry(.9), star); st.position.y = 14.6; g.add(st); for (let b = 0; b < 12; b++) { const t = b / 12, rr = 4.6 - t * 3.4, an = b * 2.4, o = new THREE.Mesh(new THREE.SphereGeometry(.42, 6, 5), balls[b % 4]); o.position.set(Math.cos(an) * rr, 2.6 + t * 9.5, Math.sin(an) * rr); g.add(o); } }
        else { for (const [r, yy] of [[2.6, 2.4], [1.9, 6.2], [1.3, 9.1]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), white); b.position.y = yy; g.add(b); } const nose = new THREE.Mesh(new THREE.ConeGeometry(.3, 1.6, 6), orange); nose.rotation.z = -Math.PI / 2; nose.position.set(1.9, 9.1, 0); g.add(nose); const hat = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 1.4, 8), dark); hat.position.y = 10.9; g.add(hat); g.userData.snowman = 1; }
        g.scale.setScalar(.9); deco.add(g); }
      deco.visible = false; S.add(deco);
      return { step: (E) => { const sn = E.snow.value, L = E.L.value; const W = E.gsnow.value > .5; caps.visible = W && !E.season.bare; capM.opacity = 1; deco.visible = W; const tw = E.clock; balls.forEach((m, i) => { m.emissiveIntensity = (.25 + .35 * Math.max(0, Math.sin(tw * 2.2 + i * 1.7))) * Math.max(.35, L); }); star.emissiveIntensity = .4 + L * .8; } };
    }
    // Everything that moves by itself: trams, trains, buses and funiculars (js/map/vehicles.js), people (js/map/people.js), boats, birds, snow.
    alive(S, M, high, around) {
      const L = M.life || {}, small = this.o.small, mx = new THREE.Matrix4(), qt = new THREE.Quaternion(), ps = new THREE.Vector3(), sc = new THREE.Vector3(), glow = [];
      const vehicles = new Vehicles(S, M, high, around), people = new People(S, M, high, around, small ? 60 : 120);
      const flock = (geom, n) => { const m = many(S, geom, n, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); glow.push(m.material); return m; };
      const put = (m, i, x, y, h, rot, s, pitch = 0) => { qt.setFromEuler(new THREE.Euler(0, rot, pitch, "YXZ")); mx.compose(ps.set(x, h, -y), qt, sc.set(s, s, s)); m.setMatrixAt(i, mx); };
      const rain = new Rain(S, small ? 500 : 1000); glow.push(...vehicles.materials, ...people.materials || []); const station = new Station(S, M, high, around), shelters = new Shelters(S, M, high, around, vehicles.traffic.routes);
      // boats, in summer some more
      const fleet = [...L.boats || [], ...moreBoats(M, around)];
      const sail = new THREE.BufferGeometry(); sail.setAttribute("position", new THREE.Float32BufferAttribute([0, 3, 0, 0, 22, 0, -10, 3, 0, 1, 3, 0, 1, 19, 0, 8, 3, 0], 3)); sail.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); const boats = fleet.length ? flock(block([[19, 2.4, 5.5, 0, 1.2, 0, "#1b4f8f"], [17, .7, 4.8, 0, 2.6, 0, "#f3e3c8"], [0, 0, 0, 0, 0, 0, "#ffffff", sail]]), fleet.length) : null;
      // birds
      const wing = (d) => { const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute([2.4, 0, 0, -1.6, 0, 0, -1.4, 0, d * 6.5], 3)); q.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); return q; }, nb = 11, wl = flock(block([[0, 0, 0, 0, 0, 0, "#4a5160", wing(1)]]), nb), wr = flock(block([[0, 0, 0, 0, 0, 0, "#4a5160", wing(-1)]]), nb);
      // snow
      const ns = small ? 1300 : 2600, sp = new Float32Array(ns * 3).map(() => Math.random()), sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3)); const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: this.T, uA: { value: 0 }, uS: { value: 1 }, uC: { value: new THREE.Color("#ffffff") } }, vertexShader: "uniform float uT, uS; varying float vA; void main(){ vec3 p = position; float f = .55 + fract(p.x * 91.7) * .6; p.y = fract(p.y - uT * .055 * f); p.x = fract(p.x + sin(uT * .5 + p.z * 40.) * .012 + uT * .008); p.z = fract(p.z + cos(uT * .4 + p.x * 30.) * .01); vA = smoothstep(0., .08, p.y) * smoothstep(1., .9, p.y); gl_Position = vec4((p.x * 2.3 - 1.15), (p.y * 2.3 - 1.15), 0., 1.); gl_PointSize = uS * (2.5 + fract(p.z * 37.3) * 6.5); }", fragmentShader: "uniform float uA; uniform vec3 uC; varying float vA; void main(){ float r = length(gl_PointCoord - .5); gl_FragColor = vec4(uC, uA * vA * smoothstep(.5, .15, r)); }", depthTest: false }), flakes = new THREE.Points(sg, sm); flakes.frustumCulled = false; flakes.renderOrder = 9; flakes.visible = false; S.add(flakes);
      const lanterns = boats ? many(S, new THREE.SphereGeometry(.75, 8, 6), fleet.length * 2, glowing("#ffe2ad")) : null;
      return { vehicles, people, station, shelters, boats: [boats, lanterns], extra: [], set busy(v) { people.busy = v; }, step(dt, E) {
        const n = E.N.value, t = E.clock, far = E.c.d; for (const m of glow) { m.emissive.set("#8f9ab0"); m.emissiveIntensity = E.L.value * .42; }
        const on = E.L.value; vehicles.step(dt, far, on); station.step(on); shelters.step(on); if (lanterns) light(lanterns, on); rain.step(E.o.calm ? 0 : E.air.now.rain, t, E.R.getPixelRatio(), n); people.step(dt, t, far, E.gsnow.value > .5);
        for (const x of this.extra) x.step(dt, E);
        if (boats) { boats.count = E.season.lake ? fleet.length : L.boats.length; lanterns.count = boats.count * 2; fleet.forEach(([x, y, r], i) => { const a = t * 7 / r * (i % 2 ? 1 : -1) + i * 2.1, X = x + Math.cos(a) * r * .8, Y = y + Math.sin(a) * r * .55, dx = -Math.sin(a) * r * .8 * (i % 2 ? 1 : -1), dy = Math.cos(a) * r * .55 * (i % 2 ? 1 : -1); put(boats, i, X, Y, high(X, Y) + .4, Math.atan2(dy, dx), 1.5, Math.sin(t * 1.3 + i) * .05); /* a light on the mast and one at the back */ const hb = high(X, Y), l = Math.hypot(dx, dy) || 1; place(lanterns, i * 2, X, Y, hb + 34); place(lanterns, i * 2 + 1, X - dx / l * 13, Y - dy / l * 13, hb + 5); }); boats.instanceMatrix.needsUpdate = lanterns.instanceMatrix.needsUpdate = true; }
        const R = Math.min(M.w, M.d) * .3, fa = t * .075; for (let i = 0; i < nb; i++) { const b = fa - Math.abs(i - 5) * .022, r = R + (i - 5) * 13, x = Math.cos(b) * r + (M.key === "zentrum" ? 120 : 0), y = Math.sin(b) * r + (M.key === "zentrum" ? 250 : 0), h = high(x, y) + 125 + Math.sin(t + i) * 4, fl = Math.sin(t * 7 + i * 1.7) * .55 + .15, rot = b + Math.PI / 2; qt.setFromEuler(new THREE.Euler(-fl, rot, 0, "YXZ")); mx.compose(ps.set(x, h, -y), qt, sc.setScalar(1.5)); wl.setMatrixAt(i, mx); qt.setFromEuler(new THREE.Euler(fl, rot, 0, "YXZ")); mx.compose(ps, qt, sc); wr.setMatrixAt(i, mx); } wl.instanceMatrix.needsUpdate = wr.instanceMatrix.needsUpdate = true; wl.visible = wr.visible = n < .6;
        flakes.visible = E.snow.value > .01; sm.uniforms.uA.value = Math.min(1, E.snow.value * 2) * .95; sm.uniforms.uS.value = E.R.getPixelRatio(); sm.uniforms.uC.value.set(n > .5 ? "#ffffff" : "#ffffff");
      } };
    }
    // The sun, or the moon at night, shines on the middle of the scene from where js/map/atmosphere.js says
    sunAt(q, [x, y]) { const { azimuth, elevation } = this.air.from, a = azimuth * RAD, h = elevation * RAD, s = q.sun, z = q.high(x, y); s.target.position.set(x, z, -y); s.position.set(x + Math.sin(a) * Math.cos(h) * 3000, z + Math.sin(h) * 3000, -y - Math.cos(a) * Math.cos(h) * 3000); q.lit = this.litFrom; this.R.shadowMap.needsUpdate = true; this.dirty = true; }
    get litFrom() { const { azimuth, elevation } = this.air.from; return `${Math.round(azimuth)} ${Math.round(elevation)}`; } // a degree makes no difference
    // sun: from sun.js; weather: a key of WEATHER in atmosphere.js, or null; at once or gently
    sky(sun, weather, now) { this.air.set(sun, weather); if (now || this.o.calm) this.air.jump(); this.dirty = true; }
    use(key) { this.q = this.S[key]; this.key = key; this.R.shadowMap.needsUpdate = true; this.dirty = true; }
    free(key) { const q = this.S[key]; if (!q || q === this.q) return; q.S.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose(); } }); q.sun.shadow.map?.dispose(); q.lamps?.pools.dispose(); delete this.S[key]; }
    // tint: {code: [colour by day, colour when lit]}. Anything left out turns white again.
    tint(t, now) { for (const k in this.q.uni) { const v = t[k]; for (const u of this.q.uni[k]) { if (!v && u.by && u.by !== k && t[u.by]) continue; u.by = v ? k : u.by; u.goal = v ? { d: new THREE.Color(v[0]), n: new THREE.Color(v[0]).multiplyScalar(.75), l: new THREE.Color(v[1]), s: v[3] ?? .85, g: v[3] ? 1.1 : 1.9, e: v[3] ? .05 : .3, f: v[2] == null ? 1 : Math.max(.1, v[2]), q: v[2] == null ? 0 : 1 } : { d: new THREE.Color(C.rest), n: new THREE.Color(C.rest2), l: new THREE.Color("#ffcf94"), s: LIT.s, g: LIT.g, e: 0, f: 1, q: 0 }; } } this.paintStep(now ? 1 : .0001); this.dirty = true; }
    paintStep(k) { let busy = false; for (const L of Object.values(this.q.uni)) for (const u of L) { const g = u.goal; if (!g) continue; u.uDay.value.lerp(g.d, k); u.uNight.value.lerp(g.n, k); u.uLit.value.lerp(g.l, k); u.uShare.value = ease(u.uShare.value, g.s, k); u.uGain.value = ease(u.uGain.value, g.g, k); u.uEm.value = ease(u.uEm.value, g.e, k); u.uFill.value = ease(u.uFill.value, g.f, k * .6 + (k === 1) * .4); u.uGlass.value = ease(u.uGlass.value, g.q, k); if (Math.abs(u.uDay.value.r - g.d.r) + Math.abs(u.uDay.value.g - g.d.g) + Math.abs(u.uEm.value - g.e) + Math.abs(u.uFill.value - g.f) > .004) busy = true; else u.goal = null; } return busy; }
    hop(code) { for (const u of this.q.uni[code] || []) u.t = 1; this.dirty = true; }
    road(a, b) { const s = this.q.M.routes[`${a} ${b}`], r = this.q.M.routes[`${b} ${a}`]; return s ? line(s) : r ? line(r).reverse() : null; }
    door(code) { const R = this.q.M.routes; for (const k in R) { const [a, b] = k.split(" "); if (a === code) return line(R[k])[0]; if (b === code) return line(R[k]).at(-1); } const s = this.q.M.spots[code]; return s ? [s[0], s[1]] : null; }
    way(from, to) { const p = from && to && from !== to ? this.road(from, to) : null; this.q.way = null; this.follow = null; if (p) { const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); this.q.way = { p, L, n: L.at(-1), t: 0, w: this.o.calm ? 1 : 0 }; } this.dirty = true; return p; }
    along(d) { const w = this.q.way; d = Math.max(0, Math.min(w.n, d)); let i = 1; while (i < w.L.length - 1 && w.L[i] < d) i++; const f = (d - w.L[i - 1]) / (w.L[i] - w.L[i - 1] || 1); return [ease(w.p[i - 1][0], w.p[i][0], f), ease(w.p[i - 1][1], w.p[i][1], f)]; }
    walker() { const w = this.q?.way; return w ? { at: this.along(w.w * w.n), k: w.w } : null; }
    get walking() { const w = this.q?.way; return !!w && w.w < 1; }
    stroll(done) { const w = this.q.way; w.w = 0; w.t = 1; this.follow = { done, t: 0, dur: Math.max(7, Math.min(17, w.n / 48)) }; this.dirty = true; }
    rings(c, R = []) { this.q.ring = c ? R.map((r) => [c, r]) : null; this.dirty = true; }
    drawDots(dt) {
      const { dots, ghost, way, ring, high } = this.q, m = this.mx ??= new THREE.Matrix4(), rot = this.rx ??= new THREE.Matrix4().makeRotationX(-Math.PI / 2), s = Math.max(1, this.c.d / 1500); let n = 0, k = 0;
      const put = (x, y, r) => { if (n >= 900) return; m.copy(rot); m.scale(this.v.set(r, r, 1)); m.setPosition(x, high(x, y) + 1.6, -y); dots.setMatrixAt(n++, m); };
      if (ring) for (const [[cx, cy], r] of ring) { const c = Math.round(2 * Math.PI * r / (10 * s)), M = this.q.M; for (let i = 0; i < c; i++) { const a = i / c * 2 * Math.PI, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a); if (Math.abs(x) < M.w / 2 - 20 && Math.abs(y) < M.d / 2 - 20) put(x, y, 1.35 * s); } }
      if (way) { way.t = Math.min(1, way.t + dt * 1.6); const z = Math.max(.42, Math.min(s, this.c.d / 950)), gap = 13 * z, off = (this.clock * 16) % gap; let i = 1; for (let d = off; d < way.n * way.t && k < 400; d += gap) { while (way.L[i] < d) i++; const f = (d - way.L[i - 1]) / (way.L[i] - way.L[i - 1] || 1), x = ease(way.p[i - 1][0], way.p[i][0], f), y = ease(way.p[i - 1][1], way.p[i][1], f); put(x, y, 3.4 * z); ghost.setMatrixAt(k++, m); } }
      dots.count = n; ghost.count = k; dots.instanceMatrix.needsUpdate = ghost.instanceMatrix.needsUpdate = true; const c = this.N.value; dots.material.color.set("#1b1d22").lerp(this.c2 ??= new THREE.Color("#ffffff"), c); ghost.material.color.copy(dots.material.color);
    }
    fly(o, now) { Object.assign(this.g, o); this.clamp(); if (now) Object.assign(this.c, this.g); this.dirty = true; }
    clamp() { const M = this.q.M, g = this.g; g.x = Math.max(-M.w / 2 + 120, Math.min(M.w / 2 - 120, g.x)); g.y = Math.max(-M.d / 2 + 120, Math.min(M.d / 2 - 120, g.y)); g.d = Math.max(260, Math.min(this.o.still ? 9e3 : 4200, g.d)); g.tilt = Math.max(20, Math.min(78, g.tilt)); }
    size(w, h, shift = [0, 0]) { this.w = w; this.h = h; this.shift = shift; this.R.setSize(w, h, false); this.cam.aspect = w / h; if (shift[0] || shift[1]) this.cam.setViewOffset(w, h, -shift[0], -shift[1], w, h); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); this.dirty = true; }
    look() { const c = this.c, a = c.az * RAD, t = c.tilt * RAD, z = this.q.high(c.x, c.y) + 10; this.cam.position.set(c.x - Math.sin(a) * Math.cos(t) * c.d, z + Math.sin(t) * c.d, -c.y + Math.cos(a) * Math.cos(t) * c.d); this.cam.lookAt(c.x, z, -c.y); this.cam.updateMatrixWorld(); }
    ground(px, py) { this.ray.setFromCamera({ x: px / this.w * 2 - 1, y: 1 - py / this.h * 2 }, this.cam); const r = this.ray.ray, z = this.q.high(this.c.x, this.c.y) + 10, t = (z - r.origin.y) / r.direction.y; return t > 0 && t < 2e4 ? [r.origin.x + r.direction.x * t, -(r.origin.z + r.direction.z * t)] : null; }
    pan(x0, y0, x1, y1) { const a = this.ground(x0, y0), b = this.ground(x1, y1); if (!a || !b) return; const l = Math.hypot(a[0] - b[0], a[1] - b[1]), k = Math.min(1, this.c.d * .5 / (l || 1)); this.fly({ x: this.c.x + (a[0] - b[0]) * k, y: this.c.y + (a[1] - b[1]) * k }); this.c.x = this.g.x; this.c.y = this.g.y; this.look(); }
    zoom(f, px, py) { const a = px == null ? null : this.ground(px, py), d = this.g.d; this.fly({ d: d / f }); const k = 1 - this.g.d / d; if (a) this.fly({ x: this.g.x + (a[0] - this.g.x) * k, y: this.g.y + (a[1] - this.g.y) * k }); }
    pick(px, py) { this.ray.setFromCamera({ x: px / this.w * 2 - 1, y: 1 - py / this.h * 2 }, this.cam); const h = this.ray.intersectObjects(this.q.hit, false)[0]; return h ? h.object.userData.code.split("+") : null; }
    at(code) { const s = this.q.M.spots[code]; return s ? this.point(s[0], s[1], s[2]) : null; }
    point(x, y, h) { const v = this.v.set(x, h ?? this.q.high(x, y), -y).project(this.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h, v.z < 1]; }
    // One step; says whether anything still moves.
    step(dt) {
      const c = this.c, g = this.g, q = this.q; if (!q) return false; if (q.worn !== this.season) this.dress(q); let busy = false; this.clock += dt; const k = 1 - Math.exp(-dt * 6.5);
      if (this.up.value < 1) { this.up.value = Math.min(1, this.up.value + dt / 1.5); busy = true; }
      const daz = ((g.az - c.az + 540) % 360) - 180; if (Math.abs(g.x - c.x) + Math.abs(g.y - c.y) > .2 || Math.abs(g.d - c.d) > .4 || Math.abs(daz) > .03 || Math.abs(g.tilt - c.tilt) > .03) { c.x = ease(c.x, g.x, k); c.y = ease(c.y, g.y, k); c.d = Math.exp(ease(Math.log(c.d), Math.log(g.d), k)); c.az += daz * k; c.tilt = ease(c.tilt, g.tilt, k); busy = true; }
      if (Math.abs(this.lights - this.L.value) > .002) { this.L.value = ease(this.L.value, this.lights, 1 - Math.exp(-dt * 5)); busy = true; } else this.L.value = this.lights;
      if (Math.abs(this.night - this.N.value) > .002) { this.N.value = ease(this.N.value, this.night, 1 - Math.exp(-dt * 7)); busy = true; } else this.N.value = this.night;
      if (this.paintStep(1 - Math.exp(-dt * 7))) busy = true; if (Math.abs(this.snowy - this.snow.value) > .002) { this.snow.value = this.snowy > this.snow.value ? Math.min(this.snowy, this.snow.value + dt / 4) : Math.max(this.snowy, this.snow.value - dt / 1.5); busy = true; } if (this.air.step(dt)) busy = true; if (q.life && !this.o.calm) { q.life.step(dt, this); busy = true; } else if (q.life && (this.dirty || busy)) q.life.step(0, this);
      for (const L of Object.values(q.uni)) for (const u of L) if (u.t > 0) { u.t = Math.max(0, u.t - dt * 1.7); u.uHop.value = Math.sin(u.t * Math.PI) * 9 * u.t; busy = true; }
      const w = q.way, F = this.follow; if (w && w.w < 1) { if (F) { F.t += dt; const u = Math.max(0, F.t - .9) / F.dur; w.w = Math.min(1, u); const d = w.w * w.n, [x, y] = this.along(d + 12), a = this.along(d - 25), b = this.along(d + 70), h = Math.atan2(b[0] - a[0], b[1] - a[1]) / RAD; this.fly({ x, y, d: 330, az: h, tilt: 31 }); if (w.w >= 1) { this.follow = null; F.done?.(); } } else if (w.t >= 1) w.w = Math.min(1, w.w + dt / Math.max(2.5, Math.min(6, w.n / 110))); busy = true; }
      if (q.way && !this.o.calm) busy = true; if (!busy && !this.dirty) return false;
      const n = this.N.value, mix = (o, a, b) => o.set(a).lerp(this.tc ??= new THREE.Color(), 0).lerp(this.tc.set(b), n); mix(q.S.background, this.o.bg || C.sky, C.nsky); if (!this.o.bg) this.air.behind(q.S.background, n); q.S.fog.color.copy(q.S.background); this.air.fog(q.S.fog, c.d, this.o.still === "plate" ? 99 : 1); if (q.lit !== this.litFrom) this.sunAt(q, q.sc);
      this.air.light(q, n); mix(q.sideM.color, C.side, "#1d2026"); q.trees.step(n, this.snow.value); this.T.value = this.clock; q.xt?.step(this); q.lamps?.step(this.L.value);
      this.look(); this.drawDots(dt); this.R.render(q.S, this.cam); this.dirty = false; return true;
    }
  };
})();
window.MAP3D = MAP3D;
