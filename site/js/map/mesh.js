// Small helpers for the moving and repeated things on the 3D map. Needs THREE (vendor/three.min.js).

// One geometry from several boxes: [width, height, depth, x, y, z, color, geometry instead of the box]
export function block(parts) {
  const pos = [], nor = [], col = [], idx = [];
  for (const [w, h, d, x, y, z, color, shape] of parts) {
    const g = shape || new THREE.BoxGeometry(w, h, d), first = pos.length / 3, c = new THREE.Color(color), p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z);
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.r, c.g, c.b);
    }
    if (g.index) for (const i of g.index.array) idx.push(i + first); else for (let i = 0; i < p.count; i++) idx.push(i + first);
  }
  const q = new THREE.BufferGeometry();
  q.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  q.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  q.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  q.setIndex(idx);
  return q;
}

// n copies of a geometry, drawn in one go
export function many(scene, geometry, n, material) {
  const m = new THREE.InstancedMesh(geometry, material || new THREE.MeshLambertMaterial({ vertexColors: true }), n);
  m.frustumCulled = false;
  scene.add(m);
  return m;
}

const turn = { m: null };
// Puts copy i at (x, y) on the map at height h, turned by `yaw` and tilted by `pitch` (radians), size [length, height, width]
export function put(mesh, i, x, y, h, yaw = 0, pitch = 0, size = [1, 1, 1]) {
  if (!turn.m) Object.assign(turn, { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3() });
  turn.q.setFromEuler(turn.e.set(0, yaw, pitch, "YXZ"));
  mesh.setMatrixAt(i, turn.m.compose(turn.p.set(x, h, -y), turn.q, turn.s.set(...size)));
}
export const hide = (mesh, i) => put(mesh, i, 0, 0, -200, 0, 0, [0, 0, 0]);
// Takes something off the map for good and frees what it used on the graphics card
export function discard(mesh) {
  mesh.removeFromParent();
  for (const x of [mesh.geometry, mesh.material, mesh]) x.dispose?.(); // the mesh itself: where its copies are
}

// Many boxes in one go: [{ x, y, h (bottom), yaw, pitch, size: [length, height, width], color }]
export function boxes(scene, list, material) {
  if (!list.length) return null;
  const m = many(scene, new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), list.length, material || new THREE.MeshLambertMaterial()), c = new THREE.Color();
  list.forEach((b, i) => { put(m, i, b.x, b.y, b.h, b.yaw, b.pitch, b.size); if (b.color) m.setColorAt(i, c.set(b.color)); });
  m.receiveShadow = true;
  return m;
}

// A light that is only drawn while it is on: its own color, whatever the sun does
export const glowing = (color, more = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, ...more });
export const light = (mesh, on, most = 1) => { mesh.visible = on > .02; mesh.material.opacity = on * most; };
