// CHAPTER VII — HOMECOMING: geometry builders for Halden (owner: L7).
// Everything is pushed into per-material lists and merged into a handful of meshes by level7.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

/** transform a primitive, paint it with a vertex color, optionally recompute UVs in world space (uvScale = 1/tile size) */
export function P(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, uvScale = 0) {
  if (g.index) g = g.toNonIndexed();
  _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
  g.applyMatrix4(_m);
  paint(g, color);
  if (uvScale) worldUV(g, uvScale);
  return g;
}
export function paint(g, color) {
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  _c.set(color);
  for (let i = 0; i < n; i++) { c[i * 3] = _c.r; c[i * 3 + 1] = _c.g; c[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
/** box-projected UVs from world position (by dominant normal axis) so tiling textures line up across merged meshes */
export function worldUV(g, s) {
  const p = g.attributes.position, n = g.attributes.normal, cnt = p.count;
  const uv = new Float32Array(cnt * 2);
  for (let i = 0; i < cnt; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let u, v;
    if (ny >= nx && ny >= nz) { u = x; v = z; } else if (nx >= nz) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u * s; uv[i * 2 + 1] = v * s;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
/** member (thin cylinder) from a to b */
export function rod(a, b, r, color, seg = 5, r2 = r) {
  const d = _v.subVectors(b, a), len = d.length();
  const g = new THREE.CylinderGeometry(r2, r, len, seg, 1).toNonIndexed();
  g.translate(0, len / 2, 0);
  _q.setFromUnitVectors(UP, d.clone().normalize());
  g.applyQuaternion(_q); g.translate(a.x, a.y, a.z);
  return paint(g, color);
}
export function mergeList(list) {
  const geos = list.filter(Boolean).map((g) => {
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.color) paint(g, 0xffffff);
    return g;
  });
  let g = null;
  try { g = geos.length ? mergeGeometries(geos, false) : null; } catch (e) { console.warn('[L7] merge failed', e); g = null; }
  for (const x of geos) x.dispose();
  return g || new THREE.BufferGeometry();
}
export function gableGeo(base, height, depth) {
  const s = new THREE.Shape(); s.moveTo(-base / 2, 0); s.lineTo(base / 2, 0); s.lineTo(0, height); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g.index ? g.toNonIndexed() : g;
}

const WALL_UV = 1 / 2.4, ROOF_UV = 1 / 3;

/**
 * A house. B = { walls, roofs, trim, dark, lit, boxes, interior }  (lists; boxes = [x0,y0,z0,x1,y1,z1] colliders)
 * h = { x, z, w, d, fl, face(+1 front faces +z | -1 faces -z), ridgeX, color, roofCol, litP, enter, R }
 * Returns info { door: Vector3 (outside, at the porch), front, sideWall: [...] }.
 */
export function addHouse(B, h) {
  const R = h.R, { x, z, w, d } = h, fl = h.fl || 1, f = h.face >= 0 ? 1 : -1;
  const found = 0.5, wallH = found + fl * 2.9, top = wallH;
  const col = h.color, trim = 0xd8d4c8, dark = 0x1a1612;
  const fz = z + f * d / 2;                    // front wall plane
  if (!h.enter) {
    B.walls.push(P(new THREE.BoxGeometry(w, wallH, d), col, x, wallH / 2, z, 0, 0, 0, 1, 1, 1, WALL_UV));
    B.boxes.push([x - w / 2, -1, z - d / 2, x + w / 2, top + 0.3, z + d / 2]);
  } else {
    const t = 0.22, dw = 1.3;
    const add = (cx, cz, sx, sz) => { B.walls.push(P(new THREE.BoxGeometry(sx, wallH, sz), col, cx, wallH / 2, cz, 0, 0, 0, 1, 1, 1, WALL_UV)); B.boxes.push([cx - sx / 2, -1, cz - sz / 2, cx + sx / 2, top + 0.3, cz + sz / 2]); };
    const segW = (w - dw) / 2;
    add(x - w / 2 + segW / 2, fz - f * t / 2, segW, t); add(x + w / 2 - segW / 2, fz - f * t / 2, segW, t);
    B.walls.push(P(new THREE.BoxGeometry(dw, wallH - found - 2.3, t), col, x, found + 2.3 + (wallH - found - 2.3) / 2, fz - f * t / 2, 0, 0, 0, 1, 1, 1, WALL_UV)); // lintel
    add(x, z - f * (d / 2 - t / 2), w, t);
    add(x - w / 2 + t / 2, z, t, d - 2 * t); add(x + w / 2 - t / 2, z, t, d - 2 * t);
    // floor + ceiling
    B.trim.push(P(new THREE.BoxGeometry(w - 0.1, found, d - 0.1), 0x3a2c22, x, found / 2, z));
    B.boxes.push([x - w / 2, -1, z - d / 2, x + w / 2, found, z + d / 2]);
    B.trim.push(P(new THREE.BoxGeometry(w - 0.1, 0.12, d - 0.1), 0x5a5650, x, top - 0.06, z));
  }
  // roof
  const ov = 0.45;
  const span = h.ridgeX ? d : w, len = h.ridgeX ? w : d;
  const rh = span * 0.36, ang = Math.atan2(rh, span / 2), sl = Math.hypot(span / 2 + ov, rh + ov * Math.tan(ang));
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(h.ridgeX ? len + ov * 2 : 0.16, 0.16, h.ridgeX ? 0.16 : len + ov * 2);
    const off = (span / 2 + ov) / 2, ry0 = top + (rh - ov * Math.tan(ang)) / 2;
    if (h.ridgeX) { g.scale(1, 1, sl / 0.16); B.roofs.push(P(g, h.roofCol, x, ry0, z + s * off, s * ang, 0, 0, 1, 1, 1, ROOF_UV)); }
    else { g.scale(sl / 0.16, 1, 1); B.roofs.push(P(g, h.roofCol, x + s * off, ry0, z, 0, 0, -s * ang, 1, 1, 1, ROOF_UV)); }
  }
  for (const s of [-1, 1]) { // gable ends
    const g = gableGeo(span, rh, 0.12);
    if (h.ridgeX) B.walls.push(P(g, col, x + s * (w / 2 - 0.06), top, z, 0, Math.PI / 2, 0, 1, 1, 1, WALL_UV));
    else B.walls.push(P(g, col, x, top, z + s * (d / 2 - 0.06), 0, 0, 0, 1, 1, 1, WALL_UV));
  }
  B.trim.push(P(new THREE.BoxGeometry(h.ridgeX ? len + ov * 2 : 0.22, 0.2, h.ridgeX ? 0.22 : len + ov * 2), 0x2a2826, x, top + rh + 0.02, z)); // ridge cap
  // chimney
  if (R() < 0.7) { const cx = x + (R() - 0.5) * w * 0.5, cz = z + (R() - 0.5) * d * 0.4; B.trim.push(P(new THREE.BoxGeometry(0.75, rh + 1.6, 0.75), 0x5a3328, cx, top + (rh + 1.6) / 2, cz)); }
  // foundation band
  B.trim.push(P(new THREE.BoxGeometry(w + 0.06, found, d + 0.06), 0x55524c, x, found / 2, z));
  // windows
  const win = [];
  const addWin = (wx, wy, wz, ry, lit) => {
    const deep = h.enter ? 0.34 : 0.1;
    B.trim.push(P(new THREE.BoxGeometry(1.34, 1.74, deep), trim, wx, wy, wz, 0, ry, 0));
    const g = new THREE.BoxGeometry(1.1, 1.5, deep + 0.04);
    (lit ? B.lit : B.dark).push(P(g, 0xffffff, wx, wy, wz, 0, ry, 0));
    B.trim.push(P(new THREE.BoxGeometry(1.5, 0.08, deep + 0.18), trim, wx, wy - 0.86, wz, 0, ry, 0)); // sill
    win.push({ x: wx, y: wy, z: wz, ry, lit });
  };
  const litP = h.litP ?? 0.12, wo = h.enter ? -0.11 : 0.03;
  for (let k = 0; k < fl; k++) {
    const wy = found + 1.55 + k * 2.9;
    const nF = Math.max(2, Math.floor(w / 2.7));
    for (let i = 0; i < nF; i++) {
      const wx = x - w / 2 + (i + 0.5) * w / nF;
      if (k === 0 && Math.abs(wx - x) < 1.2) continue; // door
      const lt = R() < litP;
      if (!(k === 1 && h.noFrontUp)) addWin(wx, wy, fz + f * wo, 0, lt);
      if (R() < 0.75) addWin(wx, wy, z - f * (d / 2 + wo), 0, R() < litP * 0.5);
    }
    const nS = Math.max(1, Math.floor(d / 3.6));
    for (let i = 0; i < nS; i++) {
      const wz = z - d / 2 + (i + 0.5) * d / nS;
      for (const s of [-1, 1]) if (R() < 0.7) addWin(x + s * (w / 2 + wo), wy, wz, Math.PI / 2, R() < litP * 0.6);
    }
  }
  // door + porch
  if (!h.enter) B.trim.push(P(new THREE.BoxGeometry(1.05, 2.2, 0.12), dark, x, found + 1.1, fz + f * 0.04));
  B.trim.push(P(new THREE.BoxGeometry(1.35, 0.12, 0.16), trim, x, found + 2.26, fz + f * 0.06));
  const pw = Math.min(w * 0.6, 5.2), pd = 2.2, pz = fz + f * pd / 2;
  B.trim.push(P(new THREE.BoxGeometry(pw, found, pd), 0x6a645c, x, found / 2, pz, 0, 0, 0, 1, 1, 1, ROOF_UV));
  B.boxes.push([x - pw / 2, -1, pz - pd / 2, x + pw / 2, found, pz + pd / 2]);
  B.trim.push(P(new THREE.BoxGeometry(1.6, 0.25, 0.6), 0x5a5650, x, 0.125, fz + f * (pd + 0.3)));
  B.boxes.push([x - 0.8, -1, fz + f * (pd + 0.3) - 0.3, x + 0.8, 0.25, fz + f * (pd + 0.3) + 0.3].map((v, i) => v));
  for (const s of [-1, 1]) {
    B.trim.push(P(new THREE.BoxGeometry(0.14, 2.6, 0.14), trim, x + s * (pw / 2 - 0.15), found + 1.3, fz + f * (pd - 0.15)));
    B.trim.push(P(new THREE.BoxGeometry(0.06, 0.9, 0.06), trim, x + s * (pw / 2 - 0.15), found + 0.45, fz + f * pd / 2)); // rail post
  }
  B.trim.push(P(new THREE.BoxGeometry(pw + 0.4, 0.12, pd + 0.3), 0x2e2c2a, x, found + 2.66, fz + f * pd / 2, f * 0.12, 0, 0));
  return { door: new THREE.Vector3(x, found, fz + f * (pd + 1.2)), front: fz, win, top, rh, wallH };
}

/** car: body (vertex-colored) / glass lists. Returns lamp anchor positions (headlights, tail) */
export function addCar(B, x, z, ry, color, R, opts = {}) {
  const ox = Math.cos(ry), oz = -Math.sin(ry);   // local +x (car forward) in world
  const L = (lx, ly, lz) => new THREE.Vector3(x + lx * ox + lz * Math.sin(ry), ly, z + lx * oz + lz * Math.cos(ry));
  const add = (list, g, c, lx, ly, lz, rx = 0, rz = 0) => { const p = L(lx, ly, lz); list.push(P(g, c, p.x, p.y, p.z, rx, ry, rz)); };
  const tilt = opts.flat ? -0.06 : 0;
  add(B.body, new THREE.BoxGeometry(4.3, 0.62, 1.8), color, 0, 0.66, 0, 0, tilt);
  add(B.body, new THREE.BoxGeometry(1.2, 0.2, 1.7), color, 1.45, 1.02, 0, 0, -0.06 + tilt); // hood slope
  add(B.glass, new THREE.BoxGeometry(2.3, 0.56, 1.6), 0xffffff, -0.25, 1.25, 0, 0, tilt);
  add(B.body, new THREE.BoxGeometry(2.35, 0.08, 1.64), color, -0.3, 1.56, 0, 0, tilt);
  add(B.body, new THREE.BoxGeometry(0.2, 0.25, 1.86), 0x1a1a1a, 2.16, 0.48, 0);
  add(B.body, new THREE.BoxGeometry(0.2, 0.25, 1.86), 0x1a1a1a, -2.16, 0.48, 0);
  for (const sx of [-1.35, 1.35]) for (const sz of [-0.86, 0.86]) add(B.body, new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12), 0x0e0e0e, sx, 0.34 + (opts.flat && sx > 0 ? -0.12 : 0), sz, Math.PI / 2, 0);
  if (opts.door) { const p = L(0.1, 0.95, 1.25); B.body.push(P(new THREE.BoxGeometry(1.1, 0.95, 0.07), color, p.x, p.y, p.z, 0, ry + 0.9, 0)); }
  const c0 = L(-2.6, 0, -1.2), c1 = L(2.6, 0, 1.2), c2 = L(-2.6, 0, 1.2), c3 = L(2.6, 0, -1.2);
  B.boxes.push([Math.min(c0.x, c1.x, c2.x, c3.x) + 0.35, -1, Math.min(c0.z, c1.z, c2.z, c3.z) + 0.35, Math.max(c0.x, c1.x, c2.x, c3.x) - 0.35, 1.6, Math.max(c0.z, c1.z, c2.z, c3.z) - 0.35]);
  return { head: [L(2.2, 0.78, -0.6), L(2.2, 0.78, 0.6)], fwd: new THREE.Vector3(ox, 0, oz), pos: new THREE.Vector3(x, 0, z), L };
}

/** dead tree geometry (trunk + recursive bare branches), origin at the base */
export function treeGeo(R, h = 7) {
  const parts = [];
  const branch = (a, dir, len, r, depth) => {
    const b = a.clone().addScaledVector(dir, len);
    const g = rod(a, b, r, 0xffffff, depth > 2 ? 6 : 4, r * 0.62);
    parts.push(g);
    if (depth <= 0 || r < 0.025) return;
    const n = depth > 2 ? 3 : 2 + (R() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const nd = dir.clone();
      nd.x += (R() - 0.5) * 1.3; nd.z += (R() - 0.5) * 1.3; nd.y += (R() - 0.25) * 0.5;
      nd.normalize();
      const start = a.clone().lerp(b, 0.55 + R() * 0.45);
      branch(start, nd, len * (0.5 + R() * 0.25), r * 0.6, depth - 1);
    }
  };
  branch(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3((R() - 0.5) * 0.15, 1, (R() - 0.5) * 0.15).normalize(), h * 0.55, 0.28, 4);
  const g = mergeList(parts);
  worldUV(g, 1 / 1.6);
  return g;
}

/** streetlight pole+arm+housing (origin at the base, arm along +x) */
export function streetlightGeo() {
  const parts = [];
  parts.push(paint(new THREE.CylinderGeometry(0.07, 0.11, 7.2, 8).toNonIndexed().translate(0, 3.6, 0), 0xffffff));
  parts.push(paint(new THREE.CylinderGeometry(0.18, 0.2, 0.5, 8).toNonIndexed().translate(0, 0.25, 0), 0xffffff));
  const arm = new THREE.CylinderGeometry(0.045, 0.045, 2.0, 6).toNonIndexed(); arm.rotateZ(Math.PI / 2 - 0.12); arm.translate(0.95, 7.2, 0);
  parts.push(paint(arm, 0xffffff));
  parts.push(paint(new THREE.BoxGeometry(0.75, 0.16, 0.34).toNonIndexed().translate(1.95, 7.3, 0), 0xffffff));
  return mergeList(parts);
}
/** wooden power pole with crossarm (origin at base); wire attach points at y=8.6, x=0, z=-1.0/0/1.0 */
export function powerPoleGeo() {
  const parts = [];
  parts.push(paint(new THREE.CylinderGeometry(0.12, 0.17, 9.2, 7).toNonIndexed().translate(0, 4.6, 0), 0x3a2e24));
  parts.push(paint(new THREE.BoxGeometry(0.14, 0.14, 2.4).toNonIndexed().translate(0, 8.5, 0), 0x3a2e24));
  for (const z of [-1.0, 0, 1.0]) parts.push(paint(new THREE.CylinderGeometry(0.05, 0.06, 0.2, 6).toNonIndexed().translate(0, 8.66, z), 0x7a8a7a));
  parts.push(paint(new THREE.CylinderGeometry(0.28, 0.28, 0.8, 8).toNonIndexed().translate(0.35, 7.4, 0), 0x55595c)); // transformer can
  return mergeList(parts);
}
/** sagging wire polyline from a to b into a LineSegments position array */
export function catenary(arr, a, b, sag = 0.7, n = 10) {
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n;
    const y0 = a.y + (b.y - a.y) * t0 - sag * 4 * t0 * (1 - t0), y1 = a.y + (b.y - a.y) * t1 - sag * 4 * t1 * (1 - t1);
    arr.push(a.x + (b.x - a.x) * t0, y0, a.z + (b.z - a.z) * t0, a.x + (b.x - a.x) * t1, y1, a.z + (b.z - a.z) * t1);
  }
}

/** radio tower lattice: square base half-width b0 at y0, tapering to b1 at y0+H. Returns geometry list (colored) */
export function towerLattice(cx, y0, cz, H = 64, b0 = 6, b1 = 0.8, levels = 12) {
  const list = [];
  const at = (k) => { const t = k / levels; const b = b0 + (b1 - b0) * t; return { y: y0 + H * t, b }; };
  const corner = (k, i) => { const { y, b } = at(k); const sx = i === 0 || i === 3 ? -1 : 1, sz = i < 2 ? -1 : 1; return new THREE.Vector3(cx + sx * b, y, cz + sz * b); };
  const red = 0xa83a2a, wht = 0xc8c4bc;
  for (let k = 0; k < levels; k++) {
    const c = (k % 2 === 0) ? red : wht; // aviation paint bands
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      list.push(rod(corner(k, i), corner(k + 1, i), 0.16 - k * 0.008, c, 6));
      list.push(rod(corner(k + 1, i), corner(k + 1, j), 0.05, c, 4));
      list.push(rod(corner(k, i), corner(k + 1, j), 0.04, c, 4));
      list.push(rod(corner(k, j), corner(k + 1, i), 0.04, c, 4));
    }
  }
  // mast tip
  list.push(rod(new THREE.Vector3(cx, y0 + H, cz), new THREE.Vector3(cx, y0 + H + 9, cz), 0.12, wht, 6, 0.05));
  // dish + antenna panels
  list.push(P(new THREE.CylinderGeometry(1.4, 0.3, 0.6, 16, 1, true), 0xbab6ae, cx + 1.6, y0 + H * 0.62, cz + 1.6, Math.PI / 2, Math.PI * 0.25, 0));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; list.push(P(new THREE.BoxGeometry(0.4, 2.6, 0.18), 0xa8a49c, cx + Math.sin(a) * 1.6, y0 + H * 0.8, cz + Math.cos(a) * 1.6, 0, a, 0)); }
  return list;
}
