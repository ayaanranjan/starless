// CHAPTER IV — static prop builders (owner: L5). Everything is batched per material key and merged into ONE mesh per
// material (Batch), so a whole furnished station costs ~10 draw calls. Colliders are axis-aligned boxes via col().
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  sph: new THREE.SphereGeometry(0.5, 12, 8),
  cap: new THREE.CapsuleGeometry(0.5, 1, 4, 10),
  tor: new THREE.TorusGeometry(0.5, 0.06, 6, 24),
  ico: new THREE.IcosahedronGeometry(0.5, 0),
  oct: new THREE.OctahedronGeometry(0.5, 0),
  cone: new THREE.ConeGeometry(0.5, 1, 6),
};

export class Batch {
  constructor() { this.lists = new Map(); }
  add(key, geo, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)); g.applyMatrix4(_m);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    let l = this.lists.get(key); if (!l) { l = []; this.lists.set(key, l); } l.push(g);
  }
  build(mats, parent, disp, { shadow = true } = {}) {
    const out = {};
    for (const [key, list] of this.lists) {
      if (!list.length || !mats[key]) continue;
      let merged = null;
      try { merged = mergeGeometries(list.map((g) => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); return g; })); } catch (e) { console.warn('[L5] merge', key, e); }
      list.forEach((g) => g.dispose());
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mats[key]);
      mesh.castShadow = shadow && !mats[key].transparent; mesh.receiveShadow = true;
      parent.add(mesh); disp.push(merged); out[key] = mesh;
    }
    this.lists.clear();
    return out;
  }
}

// local -> world placement helper for a prop at (x, z) rotated ry
export function placer(B, x, z, ry) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (key, geo, lx, ly, lz, sx = 1, sy = 1, sz = 1, lry = 0, rx = 0, rz = 0) => B.add(key, geo, x + lx * c + lz * s, ly, z - lx * s + lz * c, ry + lry, sx, sy, sz, rx, rz);
  // AABB of a local box (centre lx,lz; half extents hx,hz) for 90-degree rotations
  P.aabb = (lx, lz, hx, hz) => {
    const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
    const ex = Math.abs(hx * c) + Math.abs(hz * s), ez = Math.abs(hx * s) + Math.abs(hz * c);
    return [wx - ex, wz - ez, wx + ex, wz + ez];
  };
  return P;
}
function colBox(col, P, lx, lz, hx, hz, h) { const [a, b, c2, d] = P.aabb(lx, lz, hx, hz); col(a, 0, b, c2, h, d); }

export function bunk(B, col, x, z, ry, R) {
  const P = placer(B, x, z, ry);
  for (const [a, b] of [[-0.42, -0.95], [0.42, -0.95], [-0.42, 0.95], [0.42, 0.95]]) P('metal', G.box, a, 0.95, b, 0.06, 1.9, 0.06);
  for (const y of [0.38, 1.38]) {
    P('metal', G.box, 0, y, 0, 0.9, 0.06, 1.96);
    P('fabric', G.box, 0, y + 0.1, 0, 0.82, 0.14, 1.86);
    P('white', G.box, 0, y + 0.22, -0.72, 0.5, 0.1, 0.3, (R() - 0.5) * 0.3);
    if (R() < 0.7) P('fabric', G.box, (R() - 0.5) * 0.2, y + 0.2, 0.25, 0.86, 0.08, 1.0, (R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.15);
  }
  P('metal', G.box, 0.42, 1.0, 0.5, 0.04, 0.9, 0.04); // ladder
  for (let i = 0; i < 3; i++) P('metal', G.box, 0.42, 0.65 + i * 0.3, 0.5, 0.04, 0.03, 0.3);
  colBox(col, P, 0, 0, 0.47, 1.0, 1.95);
}
export function table(B, col, x, z, ry, w = 1.6, d = 0.9, h = 0.78, key = 'steel') {
  const P = placer(B, x, z, ry);
  P(key, G.box, 0, h, 0, w, 0.05, d);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P('metal', G.box, a * (w / 2 - 0.06), h / 2, b * (d / 2 - 0.06), 0.05, h, 0.05);
  colBox(col, P, 0, 0, w / 2, d / 2, h + 0.03);
}
export function chair(B, x, z, ry, tipped) {
  const P = placer(B, x, z, ry);
  if (tipped) { P('metal', G.box, 0, 0.25, 0, 0.45, 0.45, 0.06, 0, 1.4); P('fabric', G.box, 0, 0.12, 0.3, 0.45, 0.06, 0.5); return; }
  P('fabric', G.box, 0, 0.45, 0, 0.45, 0.06, 0.45); P('fabric', G.box, 0, 0.75, 0.21, 0.45, 0.55, 0.05);
  P('metal', G.cyl6, 0, 0.22, 0, 0.06, 0.44, 0.06);
}
export function labBench(B, col, x, z, ry, R) {
  const P = placer(B, x, z, ry);
  P('steel', G.box, 0, 0.9, 0, 2.6, 0.06, 0.9);
  P('metal', G.box, 0, 0.44, 0, 2.5, 0.86, 0.8);
  for (let i = 0; i < 4; i++) P('rubber', G.box, -0.95 + i * 0.63, 0.6, 0.41, 0.5, 0.02, 0.02);
  // equipment
  const n = 3 + ((R() * 3) | 0);
  for (let i = 0; i < n; i++) {
    const lx = -1.1 + R() * 2.2, k = R();
    if (k < 0.35) P('glass', G.cyl, lx, 1.05, (R() - 0.5) * 0.5, 0.12, 0.24, 0.12);
    else if (k < 0.65) P('steel', G.box, lx, 1.02, (R() - 0.5) * 0.4, 0.3 + R() * 0.2, 0.18, 0.25);
    else P('white', G.cyl, lx, 1.0, (R() - 0.5) * 0.4, 0.18, 0.14, 0.18);
  }
  // monitor
  P('metal', G.box, 0.7, 1.22, -0.3, 0.6, 0.4, 0.04); P('screen', G.box, 0.7, 1.22, -0.277, 0.54, 0.34, 0.01);
  colBox(col, P, 0, 0, 1.3, 0.45, 0.95);
}
export function medBed(B, col, x, z, ry, body, R) {
  const P = placer(B, x, z, ry);
  P('steel', G.box, 0, 0.62, 0, 0.95, 0.08, 2.05);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P('metal', G.cyl6, a * 0.4, 0.31, b * 0.92, 0.05, 0.62, 0.05);
  P('white', G.box, 0, 0.73, 0, 0.88, 0.12, 1.95);
  P('white', G.box, 0, 0.84, -0.78, 0.55, 0.12, 0.32);
  P('metal', G.box, 0, 0.95, -1.02, 0.95, 0.66, 0.05);
  if (body) {
    // sheet-covered body: torso/head/legs lumps under a cloth
    P('sheet', G.cap, 0, 0.92, -0.1, 0.46, 0.55, 0.32, 0, Math.PI / 2);
    P('sheet', G.sph, 0, 0.92, -0.68, 0.32, 0.26, 0.3);
    P('sheet', G.cap, -0.1, 0.86, 0.55, 0.22, 0.6, 0.2, 0, Math.PI / 2); P('sheet', G.cap, 0.12, 0.86, 0.55, 0.22, 0.6, 0.2, 0, Math.PI / 2);
    P('sheet', G.box, 0, 0.83, 0.05, 0.98, 0.04, 1.9);
    P('frost', G.ico, 0.4, 0.9, 0.3, 0.2, 0.08, 0.25);
  } else P('sheet', G.box, (R() - 0.5) * 0.1, 0.81, 0.35, 0.9, 0.03, 1.1, (R() - 0.5) * 0.3);
  // IV stand
  P('steel', G.cyl6, 0.62, 0.9, -0.6, 0.03, 1.8, 0.03); P('glass', G.box, 0.62, 1.7, -0.6, 0.14, 0.22, 0.05);
  colBox(col, P, 0, 0, 0.5, 1.05, 0.95);
}
export function cabinet(B, col, x, z, ry, h = 2.0, w = 1.0) {
  const P = placer(B, x, z, ry);
  P('white', G.box, 0, h / 2, 0, w, h, 0.5);
  P('glass', G.box, 0, h * 0.62, 0.252, w * 0.86, h * 0.6, 0.01);
  for (let i = 0; i < 3; i++) P('steel', G.box, 0, h * 0.4 + i * h * 0.2, 0.05, w * 0.84, 0.03, 0.4);
  colBox(col, P, 0, 0, w / 2, 0.27, h);
}
export function crates(B, col, x, z, ry, R, n = 3) {
  const P = placer(B, x, z, ry);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const s = 0.7 + R() * 0.4, ox = (R() - 0.5) * 0.25, oz = (R() - 0.5) * 0.25;
    P(R() < 0.5 ? 'orange' : 'metal', G.box, ox, y + s / 2, oz, s, s, s, (R() - 0.5) * 0.3);
    y += s; if (y > 1.8) break;
  }
  colBox(col, P, 0, 0, 0.6, 0.6, y);
}
export function console_(B, col, x, z, ry, h = 1.0) {
  const P = placer(B, x, z, ry);
  P('metal', G.box, 0, h / 2, 0, 0.9, h, 0.55);
  P('metal', G.box, 0, h + 0.1, 0.06, 0.95, 0.08, 0.7, 0, -0.5);
  P('screen', G.box, 0, h + 0.15, 0.06, 0.8, 0.01, 0.55, 0, -0.5);
  P('metal', G.box, 0, h + 0.55, -0.22, 0.9, 0.6, 0.06, 0, 0.15);
  P('screen', G.box, 0, h + 0.55, -0.185, 0.8, 0.5, 0.01, 0, 0.15);
  colBox(col, P, 0, 0, 0.5, 0.35, h + 0.3);
}
// wall-mounted warm air scrubber: housing + glowing coils (the oxygen alcoves). Faces local +Z.
export function heater(B, col, x, z, ry) {
  const P = placer(B, x, z, ry);
  P('metal', G.box, 0, 1.3, -0.15, 1.5, 2.2, 0.4);
  P('steel', G.box, 0, 2.45, -0.05, 1.6, 0.12, 0.6);
  for (let i = 0; i < 6; i++) P('heat', G.cyl, 0, 0.7 + i * 0.22, 0.07, 0.05, 1.15, 0.05, 0, 0, Math.PI / 2);
  for (let i = 0; i < 5; i++) P('metal', G.box, 0, 0.6 + i * 0.27, 0.12, 1.25, 0.025, 0.03);
  P('orange', G.box, 0, 2.15, 0.06, 1.2, 0.14, 0.02);
  colBox(col, P, 0, -0.15, 0.78, 0.22, 2.4);
}
export function shelf(B, col, x, z, ry, R) {
  const P = placer(B, x, z, ry);
  for (const a of [-0.75, 0.75]) P('metal', G.box, a, 1.0, 0, 0.05, 2.0, 0.45);
  for (let i = 0; i < 4; i++) {
    const y = 0.15 + i * 0.55; P('metal', G.box, 0, y, 0, 1.5, 0.04, 0.45);
    for (let k = 0; k < 3; k++) if (R() < 0.7) P(R() < 0.5 ? 'white' : 'orange', G.box, -0.5 + k * 0.5 + (R() - 0.5) * 0.15, y + 0.13, 0, 0.3, 0.22, 0.3);
  }
  colBox(col, P, 0, 0, 0.8, 0.25, 2.1);
}
export function iceCluster(B, x, y, z, R, n = 5, s = 1) {
  for (let i = 0; i < n; i++) {
    const a = R() * 6.28, r = R() * 0.35 * s, h = (0.25 + R() * 0.6) * s;
    B.add('ice', G.oct, x + Math.cos(a) * r, y + h * 0.4, z + Math.sin(a) * r, R() * 3, 0.12 * s + R() * 0.08, h, 0.12 * s + R() * 0.08, (R() - 0.5) * 0.7, (R() - 0.5) * 0.7);
  }
}
export function icicles(B, x, y, z, R, n = 4) {
  for (let i = 0; i < n; i++) { const l = 0.15 + R() * 0.55; B.add('ice', G.cone, x + (R() - 0.5) * 0.8, y - l / 2, z + (R() - 0.5) * 0.8, R() * 3, 0.05 + R() * 0.04, l, 0.05 + R() * 0.04, Math.PI); }
}
// door frame (bulkhead) on an edge: centre (x,z), ns=true -> opening faces N/S (frame spans X)
export function doorFrame(B, x, z, ns, h = 3.0, w = 2.2) {
  const ry = ns ? 0 : Math.PI / 2, P = placer(B, x, z, ry);
  for (const s of [-1, 1]) { P('metal', G.box, s * (w / 2 + 0.2), h / 2, 0, 0.4, h, 0.5); P('orange', G.box, s * (w / 2 + 0.01), 1.0, 0, 0.02, 0.9, 0.45); }
  P('metal', G.box, 0, h - 0.2, 0, w + 0.8, 0.4, 0.5);
  for (let i = 0; i < 5; i++) P('orange', G.box, -w / 2 + 0.2 + i * (w - 0.4) / 4, h - 0.2, 0.26, 0.18, 0.3, 0.01, 0, 0, 0.6);
}
