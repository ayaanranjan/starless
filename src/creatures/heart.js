// Heart (Ch.VIII finale): the Harvester's colossal beating heart — boss decor + hazard, not a walker.
// opts: position (cavern floor under the heart), arteries?: [V3 x4] world anchor points (default: ring of opts.radius=24m,
//   1.2m above the floor), height? (heart centre above floor, default 13), yaw?, light? (default true: one non-shadow red light).
// API: heart.arteries[i] (world Vector3, reachable: put the sever interactable here), heart.sever(i) -> bool,
//   heart.slam(pos) -> bool (2s red ring + rising tendril telegraph, then impact; HOST damages players within 3m for 35),
//   heart.severedMask / severedCount / enraged (3+ severed). Beat rate rises with every severed artery.
// Net: [severedMask, nSlams, (id, x, y, z, age) * nSlams]. Safe to call sever/slam on every peer AND sync by net (no doubles).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CreatureBase, mesh, group, damp, clamp, rand, validTarget, localPlayer, wetSkin, r2 } from './common.js';

// ---------- procedural textures ----------
function muscleTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#5c0e13'; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 2600; i++) { // muscle fibres, spiralling
    const x = Math.random() * 512, y = Math.random() * 256, l = 8 + Math.random() * 26, a = 0.5 + Math.sin(y * 0.03) * 0.4;
    const r = 70 + Math.random() * 70 | 0;
    g.strokeStyle = `rgba(${r},${10 + Math.random() * 14 | 0},${14 + Math.random() * 12 | 0},0.35)`; g.lineWidth = 1 + Math.random() * 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  const blot = (col, n, y0, y1, rr) => { for (let i = 0; i < n; i++) { const x = Math.random() * 512, y = y0 + Math.random() * (y1 - y0), r = rr * (0.4 + Math.random()); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } };
  blot('rgba(150,115,60,0.55)', 26, 10, 70, 30);   // fat in the grooves near the top
  blot('rgba(20,2,8,0.6)', 30, 0, 256, 28);        // bruising
  blot('rgba(120,30,40,0.35)', 20, 60, 256, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
function veinTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256);
  g.lineCap = 'round'; g.shadowColor = 'rgba(255,50,20,1)'; g.shadowBlur = 7;
  const branch = (x, y, a, w, depth) => {
    for (let s = 0; s < 18 && w > 0.5; s++) {
      const nx = x + Math.cos(a) * 9, ny = y + Math.sin(a) * 9;
      g.lineWidth = w; g.strokeStyle = `rgba(255,${70 + depth * 30},${30 + depth * 10},${0.45 + 0.55 * Math.min(1, w / 5)})`;
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      x = nx; y = ny; a += rand(-0.35, 0.35); w *= 0.92;
      if (Math.random() < 0.2 && depth < 4) branch(x, y, a + rand(-1.1, 1.1), w * 0.72, depth + 1);
    }
  };
  for (let i = 0; i < 16; i++) branch(Math.random() * 512, rand(10, 120), rand(0.6, 2.5), rand(3, 6), 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
function dropTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

// ---------- geometry ----------
// heart shape on a unit sphere: tapered, tilted apex, two atrial lobes, a ventricular groove, fibre ripples
function deform(v) {
  let { x, y, z } = v;
  if (y < 0) { const k = 1 + y * 0.55; x *= k; z *= k; x += y * y * 0.28; }
  const lobe = (cx, cy, cz, s, a) => a * Math.exp(-(((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (s * s)));
  let r = 1 + lobe(0.5, 0.7, 0.15, 0.4, 0.14) + lobe(-0.45, 0.65, -0.1, 0.42, 0.12) + lobe(0.1, -0.2, -0.6, 0.5, 0.06);
  const groove = x * 0.78 + y * 0.55 + 0.12;
  r -= 0.06 * Math.exp(-((groove / 0.08) ** 2));
  r += Math.sin(x * 13 + y * 7) * Math.sin(z * 11 - y * 5) * 0.012;
  v.set(x * r, y * r, z * r);
  return v;
}
const HSX = 7.2, HSY = 10, HSZ = 6.4;
function heartGeo() {
  const g = new THREE.SphereGeometry(1, 56, 40), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); deform(v); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals();
  return g;
}
// tapered tube (TubeGeometry samples by arc length, ring i at u = i/seg) + per-vertex u attribute 'aU'
function taperTube(curve, seg, radial, rFn) {
  const g = new THREE.TubeGeometry(curve, seg, 1, radial, false);
  const p = g.attributes.position, au = new Float32Array(p.count), P = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const u = i / seg; curve.getPointAt(u, P); const r = rFn(u);
    for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; v.fromBufferAttribute(p, k).sub(P).multiplyScalar(r).add(P); p.setXYZ(k, v.x, v.y, v.z); au[k] = u; }
  }
  g.setAttribute('aU', new THREE.BufferAttribute(au, 1));
  g.computeVertexNormals();
  return g;
}
function fleshMat(extra = {}) {
  return wetSkin(Object.assign({ color: 0x2a050b, roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.45, sheenColor: new THREE.Color(0x7a1a2a),
    emissive: 0xff2010, emissiveIntensity: 0.06, rim: 0xff7060, rimStrength: 0.45, rimPower: 2.6, scale: 3, mottle: 0.35 }, extra));
}
// artery material: pump bulge travelling along the tube, cut-off (discard past uHi) and a whipping loose end
function arteryMat() {
  const m = fleshMat({ side: THREE.DoubleSide });
  const U = { uWave: { value: 0 }, uBulge: { value: 0.25 }, uHi: { value: 1.01 }, uWhip: { value: 0 }, uTime: { value: 0 } };
  m.userData.U = U;
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    base(sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aU;\nvarying float vAU;\nuniform float uWave, uBulge, uHi, uWhip, uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vAU = aU;
  float aw = exp(-pow((aU - uWave) * 9.0, 2.0));
  transformed += normal * (uBulge * aw);
  float tipW = smoothstep(uHi - 0.3, uHi, aU) * uWhip;
  transformed += tipW * vec3(sin(uTime * 7.0 + aU * 9.0), 0.6 * cos(uTime * 5.3 + aU * 7.0), sin(uTime * 6.1 + 1.7 + aU * 8.0));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAU;\nuniform float uHi;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (vAU > uHi) discard;');
  };
  m.customProgramCacheKey = () => 'heart-artery';
  return m;
}

const NPART = 520, SLOTS = 4, TEL = 2.0, END = 3.4;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
function toV3(p) { if (!p) return null; if (p.isVector3) return p.clone(); if (Array.isArray(p)) return new THREE.Vector3(+p[0] || 0, +p[1] || 0, +p[2] || 0); return new THREE.Vector3(+p.x || 0, +p.y || 0, +p.z || 0); }

export class Heart extends CreatureBase {
  constructor(ctx, opts) {
    super('heart', ctx, opts);
    this.cullDist = 0; this.state = 'idle';
    this.H = opts.height ?? 13;
    const R = opts.radius ?? 24, yaw0 = opts.yaw ?? 0;
    this.yaw = 0; this.object.rotation.y = 0;
    const own = this.own = [];   // disposables
    const keep = (x) => { own.push(x); return x; };
    this.tex = { muscle: keep(muscleTexture()), vein: keep(veinTexture()), drop: keep(dropTexture()) };
    // --- heart body ---
    this.bodyG = group(this.object, 0, this.H, 0);
    this.heartMat = keep(wetSkin({ color: 0xffffff, map: this.tex.muscle, roughness: 0.36, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.12, sheen: 0.5,
      sheenColor: new THREE.Color(0x8a2030), emissive: 0xff2a14, emissiveMap: this.tex.vein, emissiveIntensity: 0.8, rim: 0xff6a50, rimStrength: 0.7, rimPower: 2.4, scale: 6, mottle: 0.3 }));
    this.heartM = mesh(keep(heartGeo()), this.heartMat, this.bodyG);
    this.heartM.scale.set(HSX, HSY, HSZ); this.heartM.rotation.set(0.12, 0.4, -0.18); this.heartM.frustumCulled = false;
    this.vesselMat = keep(fleshMat());
    // coronary vessels crawling over the surface + great vessels hanging it from the ceiling
    let parts = []; const hm = this.heartM; hm.updateMatrix();
    for (let k = 0; k < 7; k++) {
      const pts = []; let th = rand(0, Math.PI * 2), ph = rand(0.35, 0.9);
      for (let s = 0; s < 7; s++) {
        _v.set(Math.sin(ph * Math.PI) * Math.cos(th), Math.cos(ph * Math.PI), Math.sin(ph * Math.PI) * Math.sin(th));
        deform(_v).multiplyScalar(1.015).applyMatrix4(hm.matrix); pts.push(_v.clone());
        th += rand(-0.3, 0.3); ph += rand(0.06, 0.12);
      }
      parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, rand(0.18, 0.32), 6, false));
    }
    const mergeAll = (ps) => { const m = mergeGeometries(ps.map((g) => g.toNonIndexed())); ps.forEach((g) => g.dispose()); return keep(m); };
    this.coronary = mesh(mergeAll(parts), this.vesselMat, this.bodyG); this.coronary.frustumCulled = false; // pulses with the muscle
    parts = [];
    for (const [x, z, r] of [[1.6, 0.8, 1.7], [-1.8, 0.4, 1.3], [0.2, -1.6, 1.1]]) {
      const c = new THREE.CatmullRomCurve3([new THREE.Vector3(x * 0.8, 7, z * 0.8), new THREE.Vector3(x * 1.6, 13, z * 1.4), new THREE.Vector3(x * 3.2 + rand(-2, 2), 22, z * 3 + rand(-2, 2)), new THREE.Vector3(x * 5, 34, z * 5)]);
      parts.push(new THREE.TubeGeometry(c, 30, r, 10, false));
    }
    mesh(mergeAll(parts), this.vesselMat, this.bodyG).frustumCulled = false;
    // --- arteries ---
    const given = Array.isArray(opts.arteries) ? opts.arteries.map(toV3).filter(Boolean) : [];
    this.arteries = [];
    this.art = [];
    const ringG = keep(new THREE.TorusGeometry(1.0, 0.36, 8, 18));
    const nodes = [];
    for (let k = 0; k < 6; k++) { const s = new THREE.SphereGeometry(0.22, 7, 5); const a = k / 6 * Math.PI * 2; s.translate(Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0); nodes.push(s.toNonIndexed()); s.dispose(); }
    const nodeG = keep(mergeGeometries(nodes)); nodes.forEach((g) => g.dispose());
    for (let i = 0; i < 4; i++) {
      let A;
      if (given[i]) A = given[i].clone().sub(this.position);
      else { const a = yaw0 + Math.PI / 4 + i * Math.PI / 2; A = new THREE.Vector3(Math.sin(a) * R, 1.2, Math.cos(a) * R); }
      this.arteries.push(A.clone().add(this.position));
      const o = _v.set(A.x, 0, A.z); const dist = Math.max(o.length(), 6); o.multiplyScalar(1 / dist);
      const ox = o.x, oz = o.z, H = this.H;
      const pts = [
        new THREE.Vector3(ox * 4.6, H - 0.8, oz * 4.6), new THREE.Vector3(ox * 8.5, H + 1.2, oz * 8.5),
        new THREE.Vector3(ox * dist * 0.58, Math.max(A.y + 4, H * 0.55 + 2), oz * dist * 0.58),
        new THREE.Vector3(A.x - ox * 1.6, A.y + 2.4, A.z - oz * 1.6), A.clone(),
        new THREE.Vector3(A.x + ox * 1.5, A.y - 1.8, A.z + oz * 1.5),
      ];
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      // u of the anchor on the curve
      let uA = 0.9, bd = Infinity;
      for (let s = 0; s <= 80; s++) { const u = s / 80; curve.getPointAt(u, _w); const d = _w.distanceToSquared(A); if (d < bd) { bd = d; uA = u; } }
      const rFn = (u) => 0.95 - 0.35 * u + 0.25 * Math.exp(-(((u - uA) / 0.03) ** 2));
      const mat = keep(arteryMat());
      const tube = mesh(keep(taperTube(curve, 72, 10, rFn)), mat, this.object); tube.frustumCulled = false;
      // stump left at the wall after the cut (hidden until severed)
      const u0 = Math.max(0, uA - 0.05), sp = [];
      for (let s = 0; s <= 5; s++) sp.push(curve.getPointAt(u0 + (1 - u0) * s / 5));
      const stumpCurve = new THREE.CatmullRomCurve3(sp);
      const stump = mesh(keep(taperTube(stumpCurve, 12, 10, (u) => rFn(u0 + (1 - u0) * u) * 1.03)), this.vesselMat, this.object); stump.visible = false;
      // glowing sphincter ring at the anchor (the thing you cut)
      const tan = curve.getTangentAt(uA, new THREE.Vector3());
      const ringM = mesh(ringG, this.vesselMat, this.object, A.x, A.y, A.z); ringM.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
      const glow = keep(new THREE.MeshStandardMaterial({ color: 0x220400, emissive: 0xff5a1a, emissiveIntensity: 2.2, roughness: 0.3 }));
      const nodeM = mesh(nodeG, glow, this.object, A.x, A.y, A.z); nodeM.quaternion.copy(ringM.quaternion);
      this.art.push({ curve, uA, u0, mat, U: mat.userData.U, tube, stump, ringM, nodeM, glow, severed: false, st: 0, spurt: 0 });
    }
    this.severedMask = 0; this.severedCount = 0; this.enraged = false; this.rage = 0;
    // --- fluid particles (spurts from cut arteries, pumped on every beat) ---
    this.pPos = new Float32Array(NPART * 3).fill(-9999); this.pVel = new Float32Array(NPART * 3); this.pLife = new Float32Array(NPART); this.pCur = 0; this.pAlive = 0;
    const pg = keep(new THREE.BufferGeometry());
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3).setUsage(THREE.DynamicDrawUsage));
    const pc = new Float32Array(NPART * 3);
    for (let i = 0; i < NPART; i++) { const k = Math.random(); pc[i * 3] = 0.18 + k * 0.25; pc[i * 3 + 1] = 0.01 + k * 0.02; pc[i * 3 + 2] = 0.02 + k * 0.03; }
    pg.setAttribute('color', new THREE.BufferAttribute(pc, 3));
    this.pMat = keep(new THREE.PointsMaterial({ size: 0.42, map: this.tex.drop, vertexColors: true, transparent: true, alphaTest: 0.25, depthWrite: false }));
    this.points = new THREE.Points(pg, this.pMat); this.points.frustumCulled = false; this.object.add(this.points);
    // --- slam slots ---
    const ringGeo = keep(new THREE.RingGeometry(2.72, 3.0, 56)); ringGeo.rotateX(-Math.PI / 2);
    const fillGeo = keep(new THREE.CircleGeometry(3, 48)); fillGeo.rotateX(-Math.PI / 2);
    const segGeo = keep((() => { const g = new THREE.CylinderGeometry(0.36, 0.55, 2.6, 9, 3); g.translate(0, 1.3, 0); return g; })());
    const tipGeo = keep((() => { const a = new THREE.CylinderGeometry(0.06, 0.36, 2.2, 9, 2); a.translate(0, 1.1, 0); const b = new THREE.ConeGeometry(0.12, 0.9, 6); b.rotateX(0.5); b.translate(0, 2.3, 0.15); const m = mergeGeometries([a.toNonIndexed(), b.toNonIndexed()]); a.dispose(); b.dispose(); return m; })());
    this.slots = [];
    for (let s = 0; s < SLOTS; s++) {
      const ringMat = keep(new THREE.MeshBasicMaterial({ color: 0xff1a0a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      const fillMat = keep(new THREE.MeshBasicMaterial({ color: 0xff2008, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      const ring = mesh(ringGeo, ringMat, this.object); const fill = mesh(fillGeo, fillMat, this.object);
      ring.renderOrder = fill.renderOrder = 2;
      const root = group(this.object);
      const segs = []; let parent = root;
      for (let k = 0; k < 4; k++) {
        const sg = group(parent, 0, k === 0 ? 0 : 2.5, 0);
        const m = mesh(k === 3 ? tipGeo : segGeo, this.vesselMat, sg); m.scale.setScalar(1 - k * 0.14);
        segs.push(sg); parent = sg;
      }
      ring.visible = fill.visible = root.visible = false;
      this.slots.push({ active: false, id: -1, age: 0, hit: false, pos: new THREE.Vector3(), ring, fill, ringMat, fillMat, root, segs, seed: rand(0, 9) });
    }
    this.slamSeq = 0; this.seenIds = [];
    // --- beat / light / audio ---
    this.beatPh = 0; this.beatEnv = 0; this.convulse = 0; this.jit = new THREE.Vector3();
    this.light = null;
    if (opts.light !== false) { this.light = new THREE.PointLight(0xff2412, 60, 80, 1.2); this.light.position.set(0, this.H, 0); this.object.add(this.light); }
    this.groanT = rand(6, 12);
  }
  disposeOwn() {
    for (const x of this.own) { try { x.dispose(); } catch (e) { /* ignore */ } }
    this.own.length = 0;
    try { this.light?.dispose?.(); } catch (e) { /* ignore */ }
  }
  hearNoise() {}
  get bpm() { return 38 + this.severedCount * 17; }

  // ---------- API ----------
  sever(i) {
    i = i | 0;
    const A = this.art[i];
    if (!A || A.severed) return false;
    A.severed = true; A.st = 0; A.spurt = 1;
    this.severedMask |= (1 << i); this.severedCount++;
    this.enraged = this.severedCount >= 3;
    A.stump.visible = true; A.U.uWhip.value = 1.8;
    A.glow.emissiveIntensity = 0; A.glow.color.setHex(0x0a0202);
    this.convulse = 1;
    for (let k = 0; k < 70; k++) this._spurtFrom(A, k & 1);
    // the whole chamber screams
    this._proxyPlay('screech', 1.0, rand(0.32, 0.4), 14);
    this._proxyPlay('growl', 1.0, rand(0.4, 0.5), 18);
    const d = this.localDist(A);
    try { this.ctx.fx?.shake?.(d < 25 ? 0.9 : 0.5, 1.1); } catch (e) { /* ignore */ }
    return true;
  }
  slam(pos, _id = -1, _age = 0) {
    const p = toV3(pos);
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return false;
    let S = null;
    if (!this.isHost && _id < 0) { // level-triggered on a client after the host's copy already arrived: don't double it
      for (const s of this.slots) if (s.active && s.age < 1.2 && Math.hypot(s.pos.x + this.position.x - p.x, s.pos.z + this.position.z - p.z) < 1.5) return true;
    }
    for (const s of this.slots) if (!s.active) { S = s; break; }
    if (!S) return false;
    // snap to the ground
    let gy = p.y;
    try { const h = this.ctx.world?.groundHeight?.(p.x, p.z, p.y + 2); if (Number.isFinite(h) && Math.abs(h - p.y) < 6) gy = h; } catch (e) { /* ignore */ }
    S.pos.set(p.x - this.position.x, gy - this.position.y + 0.06, p.z - this.position.z);
    S.active = true; S.hit = _age >= TEL; S.age = _age;
    S.id = this.isHost ? ++this.slamSeq : _id;
    if (S.id >= 0) this._markSeen(S.id);
    // tendril bursts out of the floor 4.5m from the ring, on the side away from the heart
    _v.set(S.pos.x, 0, S.pos.z); if (_v.lengthSq() < 0.01) _v.set(0, 0, 1); _v.normalize();
    const a = rand(-0.6, 0.6), c = Math.cos(a), s = Math.sin(a), dx = _v.x * c - _v.z * s, dz = _v.x * s + _v.z * c;
    S.root.position.set(S.pos.x + dx * 4.5, S.pos.y - 0.2, S.pos.z + dz * 4.5);
    S.root.rotation.set(0, Math.atan2(S.pos.x - S.root.position.x, S.pos.z - S.root.position.z), 0, 'YXZ');
    S.ring.position.copy(S.pos); S.fill.position.copy(S.pos);
    S.ring.visible = S.fill.visible = S.root.visible = true;
    if (_age < 0.5) {
      _w.copy(S.root.position).add(this.position);
      this.play('growl', 0.9, rand(0.55, 0.7), _w);
      try { this.ctx.fx?.burst?.(_w, { count: 24, color: 0x2a0508, speed: 4, life: 1, size: 0.18, gravity: -9 }); } catch (e) { /* ignore */ }
    }
    return true;
  }
  _markSeen(id) { this.seenIds.push(id); if (this.seenIds.length > 40) this.seenIds.shift(); }

  // ---------- net ----------
  getNetState() {
    const a = [this.severedMask, 0];
    for (const s of this.slots) if (s.active && s.id >= 0) { a.push(s.id, r2(s.pos.x + this.position.x), r2(s.pos.y + this.position.y), r2(s.pos.z + this.position.z), r2(s.age)); a[1]++; }
    return a;
  }
  setNetState(arr) {
    if (!Array.isArray(arr) || this.isHost) return;
    const mask = arr[0] | 0;
    for (let i = 0; i < 4; i++) if ((mask & (1 << i)) && !this.art[i].severed) this.sever(i);
    const n = arr[1] | 0;
    for (let k = 0; k < n; k++) {
      const o = 2 + k * 5, id = arr[o] | 0;
      if (this.seenIds.includes(id)) continue;
      const x = +arr[o + 1], y = +arr[o + 2], z = +arr[o + 3], age = +arr[o + 4] || 0;
      // a slam the level already started locally on this peer? adopt it instead of doubling
      let adopted = false;
      for (const s of this.slots) {
        if (s.active && s.id < 0 && Math.hypot(s.pos.x + this.position.x - x, s.pos.z + this.position.z - z) < 1.5) { s.id = id; adopted = true; break; }
      }
      this._markSeen(id);
      if (!adopted && age < END - 0.3) this.slam(_t.set(x, y, z), id, age);
    }
  }

  // ---------- helpers ----------
  localDist(A) {
    const lp = localPlayer(this.ctx);
    if (!lp?.position) return Infinity;
    if (A) return _w.copy(A.ringM.position).add(this.position).distanceTo(lp.position);
    return _w.set(this.position.x, this.position.y + this.H, this.position.z).distanceTo(lp.position);
  }
  // play a sound at a proxy point between the listener and the heart (it's too big/far for plain positional falloff)
  _proxyPlay(name, vol, pitch, maxD = 12) {
    const lp = localPlayer(this.ctx);
    if (!lp?.position) { this.play(name, vol, pitch); return; }
    _w.set(this.position.x, this.position.y + this.H * 0.7, this.position.z).sub(lp.position);
    const d = _w.length(); if (d > 0.01) _w.multiplyScalar(Math.min(maxD, d) / d);
    _w.add(lp.position);
    this.play(name, vol, pitch, _w);
  }
  _spurtFrom(A, fromStump) {
    const i = this.pCur; this.pCur = (this.pCur + 1) % NPART;
    let u, dir;
    if (fromStump) { u = A.u0; A.curve.getPointAt(u, _v); A.curve.getTangentAt(u, _t).negate(); }
    else { u = clamp(A.U.uHi.value, 0, 1); A.curve.getPointAt(u, _v); A.curve.getTangentAt(u, _t); }
    dir = _t;
    const sp = rand(3, 8) * (0.5 + 0.5 * A.spurt);
    this.pPos[i * 3] = _v.x + rand(-0.3, 0.3); this.pPos[i * 3 + 1] = _v.y + rand(-0.3, 0.3); this.pPos[i * 3 + 2] = _v.z + rand(-0.3, 0.3);
    this.pVel[i * 3] = dir.x * sp + rand(-1.4, 1.4); this.pVel[i * 3 + 1] = dir.y * sp + rand(0, 2.5); this.pVel[i * 3 + 2] = dir.z * sp + rand(-1.4, 1.4);
    this.pLife[i] = rand(1.6, 3.2);
  }
  _beat() {
    // lub: pump every severed artery + sound
    for (const A of this.art) if (A.severed) { const n = A.st < 6 ? 26 : 8; for (let k = 0; k < n; k++) this._spurtFrom(A, k % 3 === 0); }
    const d = this.localDist();
    if (d < 140) this._proxyPlay('heartbeat', clamp(1.25 - d / 140, 0.25, 1.1), 0.5 + this.severedCount * 0.03, 10);
    if (this.enraged && d < 60) { try { this.ctx.fx?.shake?.(0.18, 0.25); } catch (e) { /* ignore */ } }
  }

  // ---------- frame ----------
  update(dt) {
    if (this.disposed) return;
    dt = Math.min(Math.max(dt || 0, 0), 0.1);
    this.t += dt;
    const t = this.t;
    this.rage = damp(this.rage, this.enraged ? 1 : 0, 1.2, dt);
    // heartbeat: lub-dub envelope
    const prev = this.beatPh;
    this.beatPh += dt * this.bpm / 60;
    if (Math.floor(this.beatPh) !== Math.floor(prev)) { try { this._beat(); } catch (e) { this._warn(e); } }
    const f = this.beatPh % 1;
    const env = Math.exp(-((f / 0.07) ** 2)) + Math.exp(-(((f - 1) / 0.07) ** 2)) + 0.65 * Math.exp(-(((f - 0.22) / 0.07) ** 2));
    this.beatEnv = env;
    this.convulse = Math.max(0, this.convulse - dt * 0.7);
    const cv = this.convulse, R = this.rage;
    const k = 1 + 0.045 * env * (1 + R * 0.6) + cv * 0.06 * Math.sin(t * 31);
    const kx = k + cv * 0.03 * Math.sin(t * 23), ky = 1 + (k - 1) * 0.7;
    this.heartM.scale.set(HSX * kx, HSY * ky, HSZ * k);
    this.coronary.scale.set(kx, ky, k);
    const shakeAmt = cv * 0.5 + R * 0.08;
    if (shakeAmt > 0.01) this.jit.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(shakeAmt); else this.jit.set(0, 0, 0);
    this.bodyG.position.set(this.jit.x, this.H + Math.sin(t * 0.4) * 0.15 + this.jit.y, this.jit.z);
    this.bodyG.rotation.z = Math.sin(t * 0.23) * 0.015 + cv * 0.04 * Math.sin(t * 17);
    const flick = R > 0.3 && Math.random() < 0.06 * R ? 0.5 : 1;
    this.heartMat.emissiveIntensity = (0.45 + env * 1.25 + cv * 2 + R * 0.7) * flick;
    this.heartMat.emissive.setRGB(1, 0.16 + R * 0.18, 0.08);
    this.vesselMat.emissiveIntensity = 0.04 + env * 0.18 + R * 0.12;
    for (const A of this.art) A.mat.emissiveIntensity = this.vesselMat.emissiveIntensity * 1.5;
    if (this.light) this.light.intensity = (40 + env * 90 + cv * 160 + R * 50) * flick;
    // arteries
    for (let i = 0; i < 4; i++) {
      const A = this.art[i], U = A.U;
      U.uTime.value = t;
      U.uWave.value = f * 1.25 - 0.1;
      U.uBulge.value = 0.22 + 0.12 * R + (A.severed ? 0.1 : 0);
      if (A.severed) {
        A.st += dt; A.spurt = Math.max(0.25, 1 - A.st / 8);
        const e = 1 - Math.exp(-A.st * 2.6);
        U.uHi.value = 1.01 - (1.01 - 0.42) * e;
        U.uWhip.value = Math.max(0.35, 1.8 * Math.exp(-A.st * 0.6));
        if (A.st < 1.2 && Math.random() < 0.6) this._spurtFrom(A, Math.random() < 0.5);
      } else {
        A.glow.emissiveIntensity = 1.4 + env * 2.2 + R * 1.2;
      }
    }
    // particles
    const P = this.pPos, V = this.pVel, L = this.pLife;
    let alive = 0;
    for (let i = 0; i < NPART; i++) {
      if (L[i] <= 0) continue;
      L[i] -= dt; const j = i * 3;
      if (L[i] <= 0) { P[j + 1] = -9999; continue; }
      alive++;
      if (P[j + 1] > 0.05) {
        V[j + 1] -= 15 * dt;
        P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
        if (P[j + 1] <= 0.05) { P[j + 1] = 0.05; V[j] = V[j + 1] = V[j + 2] = 0; }
      }
    }
    if (alive || this.pAlive) this.points.geometry.attributes.position.needsUpdate = true;
    this.pAlive = alive;
    // slams
    for (const S of this.slots) if (S.active) { try { this._updSlam(S, dt); } catch (e) { this._warn(e); } }
    // ambient groans
    this.groanT -= dt;
    if (this.groanT <= 0) { this.groanT = this.enraged ? rand(4, 8) : rand(9, 18); this._proxyPlay(Math.random() < 0.5 ? 'metal_groan' : 'growl', 0.6, rand(0.35, 0.5), 16); }
  }
  _updSlam(S, dt) {
    S.age += dt;
    const a = S.age, t = this.t + S.seed;
    // ring: telegraph fill + throb
    if (a < TEL) {
      const p = a / TEL;
      S.fill.scale.setScalar(0.05 + 0.95 * p);
      S.fillMat.opacity = 0.18 + 0.22 * p;
      S.ringMat.opacity = 0.55 + 0.45 * Math.abs(Math.sin(a * (6 + p * 14)));
    } else {
      const q = clamp((a - TEL) / (END - TEL), 0, 1);
      S.fill.scale.setScalar(1);
      S.fillMat.opacity = 0.5 * (1 - q); S.ringMat.opacity = 1 - q;
    }
    // tendril: rises curled like a tail, whips down at TEL, lies twitching, sinks back
    const rise = clamp(a / 0.8, 0, 1), sink = clamp((a - (END - 0.8)) / 0.8, 0, 1);
    S.root.scale.set(1, Math.max(0.01, rise * (1 - sink)), 1);
    const r = S.root.rotation;
    if (a < TEL - 0.12) {
      r.x = -0.35 + Math.sin(t * 2.2) * 0.08;
      for (let k = 1; k < 4; k++) S.segs[k].rotation.x = 0.32 + Math.sin(t * 3 + k) * 0.12 + (a / TEL) * 0.15;
      for (let k = 0; k < 4; k++) S.segs[k].rotation.z = Math.sin(t * 2.6 + k * 1.3) * 0.12;
    } else {
      const w = clamp((a - (TEL - 0.12)) / 0.14, 0, 1), e = w * w;
      r.x = -0.35 + (1.42 + 0.35) * e + (w >= 1 ? Math.sin(t * 25) * 0.02 * (1 - sink) : 0);
      for (let k = 1; k < 4; k++) S.segs[k].rotation.x = (0.4 - 0.4 * e) + (w >= 1 ? Math.sin(t * 19 + k) * 0.03 : 0);
    }
    // impact
    if (!S.hit && a >= TEL) {
      S.hit = true;
      _w.copy(S.pos).add(this.position);
      if (this.isHost && this.ctx.players) {
        for (const p of this.ctx.players.values()) {
          if (!validTarget(p)) continue;
          if (Math.hypot(p.position.x - _w.x, p.position.z - _w.z) <= 3 && Math.abs(p.position.y - _w.y) < 2.5) {
            try { this.ctx.damagePlayer?.(p.id, this.opts.damage ?? 35, _w.clone()); } catch (e) { this._warn(e); }
          }
        }
      }
      const lp = localPlayer(this.ctx);
      const d = lp?.position ? lp.position.distanceTo(_w) : Infinity;
      if (d < 18) { try { this.ctx.fx?.shake?.(clamp(1.25 - d / 14, 0.2, 1.1), 0.55); } catch (e) { /* ignore */ } }
      this.play('explosion', 0.55, rand(1.5, 1.8), _w);
      this.play('growl', 0.8, rand(0.5, 0.6), _w);
      try { this.ctx.fx?.burst?.(_w, { count: 60, color: 0x3a0609, speed: 7, life: 1.3, size: 0.22, gravity: -12 }); } catch (e) { /* ignore */ }
    }
    if (a >= END) { S.active = false; S.ring.visible = S.fill.visible = S.root.visible = false; S.ringMat.opacity = S.fillMat.opacity = 0; }
  }
}
