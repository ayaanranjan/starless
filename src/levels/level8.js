// CHAPTER VIII — THE HEART (finale, owner: L8)
// Phase 1: descend a wet red vein (two sphincter valves: cut the nerve knot, then the two tendons; brood nest + ambush).
// Phase 2: the heart chamber (~116 m flesh dome). The heart wakes; sever its 4 arteries in turn while it slams tendrils
//          at the crew (telegraphed red rings) and spawns brood + wraith waves.
// Phase 3: it dies, the chamber collapses: run the escape tunnel (falling debris, a red collapse front behind you)
//          to the Perihelion's lifeboat LB-2 -> completeLevel -> ending.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  Z_START, HEART_Z, CAV_N, CAV_S, GATES, BAY_Z, section, floorSurf, heightAt, clampX, chamberK, smooth,
  buildWallGeometry, buildFloorGeometry, makeTextures, patchPulse,
} from './l8/cave.js';
import { GlowPoints, makeSpores, mistMaterial, makeShafts, Valves, Debris, makeFront, buildLifeboat } from './l8/fx.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const rnd = (a, b) => a + Math.random() * (b - a);
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const ART_NAME = ['north-east, nearest the vein', 'south-east', 'south-west', 'north-west'];
const ART_ANG = [0, 1, 2, 3].map((i) => Math.PI / 4 + i * Math.PI / 2);
const HEART_H = 14;
const FRONT_SPEED = 3.0;
// creature slots (fixed, identical on every peer)
const S_NEST = [0, 1], S_AMBUSH = [2, 3, 4, 5], S_WAKE = [6, 7], S_W = [[8, 9, 10, 11], [12, 13], [14, 15, 16, 17, 18]];
const NSLOTS = 19;

const INTRO = [
  ['HALE', 'That was not Earth. It was a skin it grew for us. We never left the Harvester.', 5.5],
  ['HALE', 'I hear a heartbeat. Very large, very far down. Every vessel in here runs toward it.', 5.5],
  ['HALE', 'If it has a heart, it can be stopped. Follow the vein down.', 4.5],
];
const SEVER_LINES = [
  [['HALE', 'It felt that! Three arteries left. The next one is south-east.', 4.5]],
  [['HALE', 'Its rhythm is breaking. Two left: south-west. Watch the rings, they are coming faster.', 5]],
  [['HALE', 'Last artery, north-west. It is panicking. So am I.', 4.5]],
];
const LOGS = [
  [['KESTREL · CMDR. VOSS', 'Four hundred meters down the spine and it just... opened. It is warm. Something is beating below me, slow as a tide.', 7],
    ['KESTREL · CMDR. VOSS', 'If Marlow comes after me: don\'t. Go back up. That is an order.', 5]],
  [['KESTREL · ENG. MARLOW', 'Found Voss\'s light. Not Voss. The walls took her. I can hear her in the beat.', 6],
    ['KESTREL · ENG. MARLOW', 'It isn\'t eating us. It\'s keeping us. Everything it takes ends up down here, feeding the heart.', 6.5]],
  [['KESTREL · DR. SATO', 'The arteries carry light. Starlight, crushed down and pumped through the whole ship. That is where the stars went.', 7],
    ['KESTREL · DR. SATO', 'Cut the arteries and it starves. It will not die quietly. Have a way out before you start.', 6]],
  [['CONTROL · DR. OKAFOR', 'Perihelion, if any part of you is still receiving: the Lantern was never a beacon.', 5.5],
    ['CONTROL · DR. OKAFOR', 'It was a lure. We think it has been calling ships for a very long time.', 5],
    ['HALE', 'Timestamp on that message... it has not been sent yet.', 4.5]],
];

export default class Level8 {
  static id = 'l8'; static title = 'CHAPTER VIII'; static subtitle = 'THE HEART';

  constructor(ctx) {
    this.ctx = ctx; this.t = 0; this.clock = 0; this.tl = [];
    this.st = { gA: 0, tn: [0, 0], gB: 0, woke: 0, sev: [0, 0, 0, 0], dead: 0, esc: 0, board: 0, picks: [0, 0, 0] };
    this.creatures = new Array(NSLOTS).fill(null);
    this.disp = []; this.loops = []; this.loopRecs = []; this.loopRetryT = 2; this.trigs = [];
    this.subQ = []; this.subT = 0; this.lastObj = null; this.logT = [-99, -99, -99, -99];
    this.alarm = 0; this.netT = 0; this.tenT = 0; this.ambT = 2; this.creakT = 8; this.growlT = 20;
    this.slamT = 4; this.debrisT = 2; this.visDebT = 1; this.frontDmgT = 0; this.boardStart = -1; this.completed = false;
    this.dieT = -1; this.deadDone = false; this.escT = -1; this.frontZ = 0; this.frontZ0 = -165; this.frontDelay = 9;
    this.hbPrev = 0; this.boardSent = false; this.board1Sent = false; this.wakeSent = false;
    this.U = { uL8Env: { value: 0 }, uL8Ph: { value: 0 }, uL8Rise: { value: 0 }, uL8Alarm: { value: 0 }, uL8Base: { value: 0.25 }, uL8T: { value: 0 },
      uL8Heart: { value: new THREE.Vector3(0, -18, HEART_Z) }, uL8Front: { value: new THREE.Vector3(0, -30, 999) }, uMistCol: { value: new THREE.Color(0x5a1418) } };
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3();
    this._e = new THREE.Euler(); this._c = new THREE.Color(); this._sec = {};
    this.createCreature = null;
  }
  get nSev() { const s = this.st.sev; return s[0] + s[1] + s[2] + s[3]; }
  _keep(o) { this.disp.push(o); return o; }
  _P(x, z, up = 0) { return new THREE.Vector3(x, floorSurf(x, z) + up, z); }

  // ================================================================== build
  async build(save) {
    const ctx = this.ctx;
    ctx.setOxygenDrain?.(0); ctx.footstepSound = 'footstep'; ctx.setGravity?.(-18);
    ctx.scareDirector = { enabled: true, minGap: 70, maxGap: 150 };
    try { const m = await import('../creatures/creatures.js'); this.createCreature = m.createCreature || null; } catch (e) { console.warn('[L8] creatures unavailable', e); }
    if (this._disposed) return;
    this.low = ctx.quality === 'low';
    this.R = mulberry32(0x8EA27);
    this.root = new THREE.Group(); this.root.name = 'L8'; ctx.scene.add(this.root);
    const w = ctx.world;
    if (w) { w.setHeightfield?.(heightAt); w.bounds = { minX: -62, maxX: 62, minZ: -401, maxZ: Z_START + 1 }; w.killY = -90; }
    const steps = ['_buildMaterials', '_buildEnv', '_buildShell', '_buildRibs', '_buildDetails', '_buildNest', '_buildGanglion', '_buildTendons',
      '_buildValves', '_buildRecorders', '_buildHeart', '_buildLifeboat', '_buildObstacles', '_buildFx', '_buildAudio'];
    for (const s of steps) { try { this[s](); } catch (e) { console.error('[L8] build step failed', s, e); } }
    // restore checkpoint
    const sv = save && typeof save === 'object' ? ('gA' in save ? save : (save.levelSave && 'gA' in save.levelSave ? save.levelSave : null)) : null;
    if (sv) {
      if (sv.gA) this._setGA(false);
      if (Array.isArray(sv.tn)) sv.tn.forEach((v, i) => { if (v) this._setTendon(i, false); });
      if (sv.gB) this._setGB(false);
      if (sv.woke) this._setWake(false);
      if (Array.isArray(sv.sev)) for (let i = 0; i < 4; i++) if (sv.sev[i]) this._setSever(i, false);
      if (sv.esc) this._setEscape(false);
      if (Array.isArray(sv.picks)) sv.picks.forEach((v, i) => { if (v) this._take(i, true); });
    }
    for (const s of S_NEST) this._ensureCreature(s);
    this._refreshInteract();
    this._buildTriggers();
    ctx.fx?.setGrade?.({ saturation: 1.06, exposure: 1.0, tint: [1.08, 0.93, 0.93] });
    ctx.audio?.setTension?.(0.2);
    this.subT = 3.5;
    if (this.st.esc) this._queue([['HALE', 'The chamber is coming down. The lifeboat beacon is ahead: RUN.', 4.5]]);
    else if (this.st.woke) this._queue([['HALE', `Back in the chamber. ${this.nSev} of 4 arteries cut. Next: ${ART_NAME[this.nSev]}.`, 5]]);
    else if (this.st.gA) this._queue([['HALE', 'Still in the vein. The heartbeat is louder down here.', 4]]);
    else this._queue(INTRO);
  }

  _buildMaterials() {
    const tx = this.tx = makeTextures(this.R, (t) => this.disp.push(t));
    const U = this.U;
    tx.flesh.repeat.set(1, 1);
    this.wallMat = this._keep(new THREE.MeshStandardMaterial({ map: tx.flesh, emissiveMap: tx.veins, emissive: 0xff2a12, emissiveIntensity: 1.0, roughness: 0.34, metalness: 0.08,
      bumpMap: tx.flesh, bumpScale: 2.6, side: THREE.DoubleSide }));
    patchPulse(this.wallMat, U, 'wall');
    this.floorMat = this._keep(new THREE.MeshStandardMaterial({ map: tx.floor, roughnessMap: tx.floorRough, roughness: 0.55, metalness: 0.1, emissiveMap: tx.veins, emissive: 0xff2010, emissiveIntensity: 0.5,
      bumpMap: tx.floor, bumpScale: 2 }));
    patchPulse(this.floorMat, U, 'floor');
    // matte-ish, darker bone: at roughness 0.42 the flashlight turned every rib into a polished cream tube
    this.boneMat = this._keep(new THREE.MeshStandardMaterial({ map: tx.bone, color: 0x76625a, roughness: 0.74, metalness: 0.0, bumpMap: tx.bone, bumpScale: 2.4 }));
    this.tendrilMat = this._keep(new THREE.MeshStandardMaterial({ color: 0x5a1820, roughness: 0.28, metalness: 0.08, bumpMap: tx.flesh, bumpScale: 1.2, emissive: 0x300404, emissiveIntensity: 0.4 }));
    this.pusMat = this._keep(new THREE.MeshStandardMaterial({ color: 0x200404, emissive: 0xff5a1e, emissiveIntensity: 1.4, roughness: 0.38 })); // 0.15 gave a white flashlight hotspot that bloomed square
    patchPulse(this.pusMat, U, 'pus');
    this.sacMat = this._keep(new THREE.MeshStandardMaterial({ color: 0x7a3a28, emissive: 0xff6a20, emissiveIntensity: 0.35, roughness: 0.12, bumpMap: tx.flesh, bumpScale: 0.6 }));
    this.nerveMat = this._keep(new THREE.MeshStandardMaterial({ color: 0x0c2624, emissive: 0x3affe0, emissiveIntensity: 0.9, roughness: 0.4, bumpMap: tx.flesh, bumpScale: 1 }));
    this.memMat = this._keep(new THREE.MeshStandardMaterial({ map: tx.flesh, color: 0x9a5058, emissiveMap: tx.veins, emissive: 0xff3020, emissiveIntensity: 0.6, side: THREE.DoubleSide, roughness: 0.75 }));
  }

  _buildEnv() {
    const ctx = this.ctx;
    this.fogTun = new THREE.Color(0x0b0204); this.fogCav = new THREE.Color(0x1c0407); this.fogRed = new THREE.Color(0x3a0503);
    this.fog = new THREE.FogExp2(this.fogTun.clone(), 0.045); ctx.scene.fog = this.fog; ctx.scene.background = this.fog.color;
    this.hemi = new THREE.HemisphereLight(0x6a3038, 0x1a0306, 0.4); this.root.add(this.hemi);
  }

  _buildShell() {
    const wg = this._keep(buildWallGeometry());
    const wm = new THREE.Mesh(wg, this.wallMat); wm.frustumCulled = false; wm.receiveShadow = true; this.root.add(wm);
    const fg = this._keep(buildFloorGeometry(0, 48, 1));
    const fm = new THREE.Mesh(fg, this.floorMat); fm.frustumCulled = false; fm.receiveShadow = true; this.root.add(fm);
    const mg = this._keep(buildFloorGeometry(0.55, 20, 2));
    this.mist = new THREE.Mesh(mg, mistMaterial((m) => this._keep(m), this.U)); this.mist.frustumCulled = false; this.mist.renderOrder = 1; this.root.add(this.mist);
  }

  _inst(geo, mat, list, fn) {
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((it, i) => { fn(it, this._m, i); mesh.setMatrixAt(i, this._m); });
    mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere?.(); mesh.frustumCulled = false;
    this.root.add(mesh); this._keep(geo); return mesh;
  }

  // bone arches: a ribcage around the whole route, giant in the chamber
  _buildRibs() {
    const zs = [], s = this._sec;
    const nearGate = (z) => GATES.some((g) => Math.abs(z - g) < 3);
    for (let z = 3; z > CAV_N + 2; z -= 3.6) if (!nearGate(z)) zs.push(z);
    for (let z = CAV_N - 9; z > CAV_S + 8; z -= 11) zs.push(z);
    for (let z = CAV_S - 4; z > -364; z -= 4.2) if (!nearGate(z)) zs.push(z);
    const tor = new THREE.TorusGeometry(1, 0.07, 8, 48, Math.PI);
    this._inst(tor, this.boneMat, zs, (z, m) => {
      section(z, s); const yb = Math.min(floorSurf(s.cx - s.a, z), floorSurf(s.cx + s.a, z)) - 0.15;
      this._q.setFromEuler(this._e.set(0, 0, (this.R() - 0.5) * 0.03));
      m.compose(this._v.set(s.cx, yb, z), this._q, this._s.set(s.a * 0.99, s.hC * 0.99, Math.min(s.a, 30) * 0.9));
    });
  }

  _buildDetails() {
    const R = mulberry32(777), s = this._sec, low = this.low;
    // glowing pustules along the floor/wall seams
    const pus = [];
    for (let z = Z_START - 3; z > -396; z -= 0.8) {
      section(z, s); if (s.a < 1.5) continue;
      for (const side of [-1, 1]) {
        if (R() < (low ? 0.35 : 0.55)) {
          const x = s.cx + side * (s.a - 0.15 - R() * 0.3), y = floorSurf(x, z) + R() * R() * 2.2;
          pus.push([x, y, z + (R() - 0.5) * 0.6, 0.05 + R() * 0.16]);
        }
      }
    }
    const pg = new THREE.SphereGeometry(1, 10, 8); // 8x6 read as flat octagons right next to the camera
    this._inst(pg, this.pusMat, pus, ([x, y, z, r], m) => { m.makeScale(r, r * 0.75, r); m.setPosition(x, y, z); });
    // hanging tendrils (tunnel: short; chamber: long cables from the dome)
    const tubes = [], tips = [];
    for (let z = Z_START - 4; z > -394; z -= 1.6) {
      if (z < CAV_N - 4 && z > CAV_S + 4) continue;
      section(z, s); if (R() > (low ? 0.4 : 0.7)) continue;
      const ph = Math.PI / 2 + (R() - 0.5) * 1.2, x = s.cx - s.a * Math.cos(ph) * 0.9, top = s.fy + s.hC * Math.sin(ph) * 0.92;
      const len = 0.5 + R() * 1.8, a = new THREE.Vector3(x, top + 0.3, z), b = new THREE.Vector3(x + (R() - 0.5) * 0.6, top - len * 0.5, z + (R() - 0.5) * 0.6), e = new THREE.Vector3(x + (R() - 0.5) * 0.3, top - len, z + (R() - 0.5) * 0.3);
      tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, b, e]), 6, 0.03 + R() * 0.05, 6, false)); if (R() < 0.5) tips.push(e);
    }
    for (let k = 0; k < (low ? 30 : 56); k++) {
      const ang = R() * 6.28, rr = 12 + R() * 40, x = Math.sin(ang) * rr, z = HEART_Z + Math.cos(ang) * rr;
      if (Math.hypot(x, z - HEART_Z) < 14) continue;
      section(z, s); const lat = Math.abs(x - s.cx) / s.a; if (lat > 0.85) continue;
      const top = s.fy + s.hC * Math.sqrt(Math.max(0, 1 - lat * lat)) - 2, len = 8 + R() * 26;
      const pts = [new THREE.Vector3(x, top + 2, z)];
      for (let i = 1; i <= 4; i++) pts.push(new THREE.Vector3(x + (R() - 0.5) * 2.5, top - len * i / 4, z + (R() - 0.5) * 2.5));
      tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.18 + R() * 0.35, 6, false)); tips.push(pts[4]);
    }
    if (tubes.length) { const g = this._keep(mergeGeometries(tubes)); tubes.forEach((t) => t.dispose()); const m = new THREE.Mesh(g, this.tendrilMat); m.frustumCulled = false; this.root.add(m); }
    this.tips = tips;
    // bone spires in the chamber (colliders: deterministic layout from R)
    const spires = [];
    for (let k = 0; k < 46; k++) {
      const ang = R() * 6.28, rr = 30 + R() * 24, x = Math.sin(ang) * rr, z = HEART_Z + Math.cos(ang) * rr;
      section(z, s); if (Math.abs(x - s.cx) > s.a - 3) continue;
      if (ART_ANG.some((a) => { const ax = Math.sin(a) * 24, az = HEART_Z + Math.cos(a) * 24; return Math.hypot(ax - x, az - z) < 9; })) continue;
      if (Math.abs(x) < 7 && (z > HEART_Z + 30 || z < HEART_Z - 30)) continue; // keep entry/exit lanes clear
      const hgt = 3 + R() * 11, rad = 0.5 + R() * 1.0;
      spires.push([x, floorSurf(x, z) - 0.3, z, hgt, rad, (R() - 0.5) * 0.4, (R() - 0.5) * 0.4]);
      this.ctx.world?.addBox?.(new THREE.Vector3(x - rad * 0.7, -60, z - rad * 0.7), new THREE.Vector3(x + rad * 0.7, floorSurf(x, z) + hgt * 0.8, z + rad * 0.7));
    }
    const cg = new THREE.ConeGeometry(1, 1, 7, 3); cg.translate(0, 0.5, 0);
    this._inst(cg, this.boneMat, spires, ([x, y, z, h, r, rx, rz], m) => { this._q.setFromEuler(this._e.set(rx * 0.3, 0, rz * 0.3)); m.compose(this._v.set(x, y, z), this._q, this._s.set(r, h, r)); });
  }

  _buildNest() {
    const R = mulberry32(4242), s = section(-66, {}), sacs = [];
    for (let k = 0; k < 70; k++) {
      const z = -66 + (R() - 0.5) * 13, sz = section(z, {}), side = R() < 0.8 ? 1 : -1;
      const x = sz.cx + side * (sz.a - 0.4 - R() * 1.6), y = floorSurf(x, z) + (R() < 0.3 ? R() * 2.5 : 0);
      sacs.push([x, y, z, 0.25 + R() * 0.35, R() * 6.28]);
    }
    const g = new THREE.SphereGeometry(0.5, 12, 9); g.scale(1, 1.35, 1); g.translate(0, 0.55, 0);
    this._inst(g, this.sacMat, sacs, ([x, y, z, r, ry], m) => { this._q.setFromEuler(this._e.set(0, ry, 0)); m.compose(this._v.set(x, y, z), this._q, this._s.set(r * 2, r * 2, r * 2)); });
    this.nestPos = this._P(s.cx + s.a - 3, -66, 0.8);
    // the sac that bursts when you pass
    this.burst = new THREE.Mesh(g, this.sacMat); this.burst.position.set(s.cx + s.a - 2.2, floorSurf(s.cx + s.a - 2.2, -60), -60); this.burst.scale.setScalar(1.5); this.root.add(this.burst);
  }

  _buildGanglion() {
    const s = section(-40, {}), x = s.cx - s.a + 1.3, z = -40, y = floorSurf(x, z) + 1.5;
    const g = new THREE.Group(); g.position.set(x, y, z); this.root.add(g); this.gang = g;
    this.gangCore = new THREE.Mesh(this._keep(new THREE.SphereGeometry(0.62, 20, 14)), this.nerveMat); g.add(this.gangCore);
    const R = mulberry32(31), roots = [];
    for (let k = 0; k < 14; k++) {
      const a = R() * 6.28, d = 2 + R() * 3.5;
      const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.6, Math.sin(a) * d * 0.4, Math.cos(a) * d * 0.4), new THREE.Vector3(-1.2 - R(), Math.sin(a) * d, Math.cos(a) * d)];
      roots.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.07 + R() * 0.08, 5, false));
    }
    const rg = this._keep(mergeGeometries(roots)); roots.forEach((r) => r.dispose()); this.gangRoots = new THREE.Mesh(rg, this.nerveMat); g.add(this.gangRoots);
    this.gangLight = new THREE.PointLight(0x3affe0, 7, 14, 2); this.gangLight.position.set(x + 1.2, y + 0.4, z); this.root.add(this.gangLight);
    this.ctx.interact?.add?.({ id: 'l8_gang', object: this.gangCore, radius: 2.6, prompt: 'Cut the nerve knot', holdTime: 3, enabled: true,
      onInteract: () => { if (!this.st.gA) this.ctx.levelEvent?.('gang', {}); } });
  }

  _buildTendons() {
    this.tendons = [];
    const s = section(-94.5, {}), z = -94.5, cordG = this._keep(new THREE.CylinderGeometry(0.22, 0.3, 1, 10, 6)); cordG.translate(0, 0.5, 0);
    const knotG = this._keep(new THREE.SphereGeometry(0.38, 14, 10));
    [-1, 1].forEach((side, i) => {
      const x = s.cx + side * (s.a - 1.0), y0 = floorSurf(x, z), top = s.fy + s.hC * 0.75;
      const lower = new THREE.Mesh(cordG, this.tendrilMat); lower.position.set(x, y0, z); lower.scale.set(1, 1.3, 1); this.root.add(lower);
      const upper = new THREE.Mesh(cordG, this.tendrilMat); upper.position.set(x, top, z); upper.rotation.x = Math.PI; upper.scale.set(1, top - y0 - 1.3, 1); this.root.add(upper);
      const knot = new THREE.Mesh(knotG, this.nerveMat); knot.position.set(x, y0 + 1.35, z); knot.scale.set(1, 1.3, 1); this.root.add(knot);
      this.ctx.interact?.add?.({ id: 'l8_tend' + i, object: knot, radius: 2.4, prompt: 'Cut the tendon', holdTime: 2, enabled: false,
        onInteract: () => { if (this.st.gA && !this.st.tn[i]) this.ctx.levelEvent?.('tend', { i }); } });
      this.tendons.push({ lower, upper, knot, y0, top, cutT: -1, len: top - y0 - 1.3, pos: new THREE.Vector3(x, y0 + 1.35, z) });
    });
    this.tendLight = new THREE.PointLight(0x3affe0, 5, 12, 2); this.tendLight.position.set(s.cx, s.fy + 2.2, z); this.root.add(this.tendLight);
  }

  _buildValves() {
    const gs = GATES.map((z) => { const s = section(z, {}); return { x: s.cx, y: s.fy + s.hC * 0.48, z, sx: s.a * 1.25, sy: s.hC * 0.62, open: 0, target: 0, pulse: 0 }; });
    this.valves = new Valves((g) => this._keep(g), this.memMat, gs);
    this.root.add(this.valves.mesh);
    this.gateBox = GATES.map((z) => { const s = section(z, {}); return this.ctx.world?.addBox?.(new THREE.Vector3(s.cx - 7, s.fy - 3, z - 0.4), new THREE.Vector3(s.cx + 7, s.fy + 9, z + 0.4)); });
    // fleshy rims around each valve
    const rim = new THREE.TorusGeometry(1, 0.16, 8, 32);
    this._inst(rim, this.tendrilMat, gs, (G, m) => { m.compose(this._v.set(G.x, G.y, G.z), this._q.identity(), this._s.set(G.sx * 0.86, G.sy * 0.86, 1.6)); });
  }
  _openGate(i) {
    const G = this.valves?.gates[i]; if (!G) return;
    G.target = 1;
    if (this.gateBox?.[i] != null) { this.ctx.world?.removeBox?.(this.gateBox[i]); this.gateBox[i] = null; }
  }

  _buildRecorders() {
    const recG = this._keep(new THREE.BoxGeometry(0.34, 0.16, 0.44)), pedG = this._keep(new THREE.CylinderGeometry(0.12, 0.3, 0.9, 7)), ledG = this._keep(new THREE.SphereGeometry(0.035, 6, 4));
    const recM = this._keep(new THREE.MeshStandardMaterial({ color: 0x8a847a, roughness: 0.6, metalness: 0.3 }));
    this.ledM = this._keep(new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffa020, emissiveIntensity: 2 }));
    const spots = [[-22, 1, 2.2], [-77, -1, 1.8], [-121, 1, 2.2]].map(([z, side, inset]) => { const s = section(z, {}); return [s.cx + side * (s.a - inset), z]; });
    spots.push([-47, -205]);
    this.logPos = [];
    spots.forEach(([x, z], i) => {
      const g = new THREE.Group(); g.position.set(x, floorSurf(x, z), z);
      const p = new THREE.Mesh(pedG, this.tendrilMat); p.position.y = 0.45; g.add(p);
      const rec = new THREE.Mesh(recG, recM); rec.position.y = 0.98; rec.rotation.y = 0.5 + i; g.add(rec);
      const led = new THREE.Mesh(ledG, this.ledM); led.position.set(0.1, 1.08, 0.1); g.add(led);
      this.root.add(g); this.logPos.push(g.position.clone().setY(g.position.y + 1));
      this.ctx.interact?.add?.({ id: 'l8_log' + i, object: g, radius: 2.2, prompt: i === 3 ? 'Play intercepted transmission' : 'Play Kestrel recording', holdTime: 0, enabled: true,
        onInteract: () => this.ctx.levelEvent?.('log', { i }) });
    });
    // pickups: battery (R1), battery (chamber NE pocket), medkit (R3)
    const batG = this._keep(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 10)), capG = this._keep(new THREE.CylinderGeometry(0.118, 0.118, 0.08, 10));
    const batM = this._keep(new THREE.MeshStandardMaterial({ color: 0x2a2f33, metalness: 0.7, roughness: 0.35 })), capM = this._keep(new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: 0x6fe8ff, emissiveIntensity: 2.2 }));
    const medM = this._keep(new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.5, emissive: 0xff2020, emissiveIntensity: 0.0 })), crossM = this._keep(new THREE.MeshStandardMaterial({ color: 0x100000, emissive: 0xff3030, emissiveIntensity: 2 }));
    const medG = this._keep(new THREE.BoxGeometry(0.42, 0.26, 0.3)), crossG = this._keep(new THREE.BoxGeometry(0.2, 0.06, 0.31));
    const s1 = section(-25, {}), s3 = section(-118, {});
    const defs = [[s1.cx + s1.a - 1.8, -25.5, 'bat'], [40, -168, 'bat'], [s3.cx + s3.a - 1.6, -117, 'med']];
    this.pickObjs = defs.map(([x, z, k], i) => {
      const g = new THREE.Group(); g.position.set(x, floorSurf(x, z) + 0.9, z);
      if (k === 'bat') { g.add(new THREE.Mesh(batG, batM)); const c = new THREE.Mesh(capG, capM); c.position.y = 0.2; g.add(c); }
      else { g.add(new THREE.Mesh(medG, medM)); const c1 = new THREE.Mesh(crossG, crossM); c1.position.y = 0.13; g.add(c1); const c2 = new THREE.Mesh(crossG, crossM); c2.position.y = 0.13; c2.rotation.y = Math.PI / 2; c2.scale.set(1, 1, 0.68); g.add(c2); }
      this.root.add(g);
      this.ctx.interact?.add?.({ id: 'l8_pick' + i, object: g, radius: 2, prompt: k === 'bat' ? 'Take battery cell' : 'Take medkit', holdTime: 1, enabled: true,
        onInteract: (pid) => { if (this.st.picks[i]) return; this.ctx.givePlayer?.(pid, k === 'bat' ? { battery: 60 } : { health: 60 }); this.ctx.levelEvent?.('pick', { i }); } });
      return g;
    });
  }

  _buildHeart() {
    const y = floorSurf(0, HEART_Z);
    this.heartBase = new THREE.Vector3(0, y, HEART_Z);
    this.arts = ART_ANG.map((a) => { const x = Math.sin(a) * 24, z = HEART_Z + Math.cos(a) * 24; return new THREE.Vector3(x, floorSurf(x, z) + 1.2, z); });
    this.U.uL8Heart.value.set(0, y + HEART_H, HEART_Z);
    this.heart = null;
    if (this.createCreature) {
      try { this.heart = this.createCreature('heart', this.ctx, { position: this.heartBase.clone(), arteries: this.arts.map((v) => v.clone()), height: HEART_H, damage: 30 }); }
      catch (e) { console.error('[L8] heart', e); }
    }
    this.artObjs = this.arts.map((p, i) => {
      const o = new THREE.Object3D(); o.position.copy(p); this.root.add(o);
      this.ctx.interact?.add?.({ id: 'l8_art' + i, object: o, radius: 3.2, prompt: 'Sever the artery', holdTime: 3, enabled: false,
        onInteract: () => { if (this.st.woke && !this.st.dead && !this.st.sev[i] && i === this.nSev) this.ctx.levelEvent?.('sever', { i }); } });
      return o;
    });
  }

  _buildLifeboat() {
    const s = section(BAY_Z - 3, {});
    const lb = this.lb = buildLifeboat((x) => this._keep(x), this.tendrilMat);
    const x = s.cx, z = BAY_Z - 4, y = floorSurf(x, z);
    lb.group.position.set(x, y, z); this.root.add(lb.group);
    lb.group.updateMatrixWorld(true);
    this.hatch = lb.hatchLocal.clone().applyMatrix4(lb.group.matrixWorld); this.hatch.y = floorSurf(this.hatch.x, this.hatch.z);
    this.ctx.world?.addBox?.(new THREE.Vector3(x - 6.6, y - 1, z - 2.1), new THREE.Vector3(x + 5.4, y + 4.4, z + 1.9));
    this.lbLight = new THREE.PointLight(0xffc890, 10, 24, 1.6); this.lbLight.position.set(this.hatch.x, this.hatch.y + 2.2, this.hatch.z - 0.6); this.root.add(this.lbLight);
  }

  // escape tunnel: collapsed ribs / bone columns to weave around (deterministic colliders)
  _buildObstacles() {
    const list = [];
    [[-276, 0.55], [-292, -0.5], [-311, 0.45], [-327, -0.6], [-344, 0.5]].forEach(([z, f]) => {
      const s = section(z, {}), x = s.cx + f * s.a * 0.9, w = 1.6, y = floorSurf(x, z);
      list.push([x, y, z, w]);
      this.ctx.world?.addBox?.(new THREE.Vector3(x - w, y - 2, z - 0.9), new THREE.Vector3(x + w, y + 6, z + 0.9));
    });
    const g = new THREE.CylinderGeometry(0.9, 1.4, 1, 8, 4); g.translate(0, 0.5, 0);
    this._inst(g, this.boneMat, list, ([x, y, z, w], m) => { this._q.setFromEuler(this._e.set(0.15, 0, (x > 0 ? 1 : -1) * 0.25)); m.compose(this._v.set(x, y - 0.5, z), this._q, this._s.set(w, 7, 0.9)); });
    const gl = new THREE.SphereGeometry(1, 10, 8);
    this._inst(gl, this.tendrilMat, list, ([x, y, z, w], m) => { m.makeScale(w * 1.6, 0.8, 1.5); m.setPosition(x, y, z); });
  }

  _buildFx() {
    const glows = [];
    this.gi = {};
    this.gi.gang = glows.length; glows.push({ x: this.gang.position.x + 0.2, y: this.gang.position.y, z: this.gang.position.z, color: 0x3affe0, i: 0.55, size: 2.4 });
    this.gi.tend = glows.length; for (const t of this.tendons) glows.push({ x: t.pos.x, y: t.pos.y, z: t.pos.z, color: 0x3affe0, i: 1.1, size: 2.6 });
    this.gi.art = glows.length; for (const p of this.arts) glows.push({ x: p.x, y: p.y, z: p.z, color: 0xff6a20, i: 1.2, size: 6 });
    this.gi.valve = glows.length; for (const G of this.valves.gates) glows.push({ x: G.x, y: G.y, z: G.z + 0.8, color: 0xff3020, i: 0.5, size: 6 });
    this.gi.lb = glows.length; glows.push({ x: this.hatch.x, y: this.hatch.y + 1.6, z: this.hatch.z - 0.5, color: 0xffd49a, i: 0.6, size: 3.5 });
    this.gi.beacon = glows.length; glows.push({ x: this.lb.group.position.x + 0.4, y: this.lb.group.position.y + 4.45, z: this.lb.group.position.z, color: 0xff2010, i: 1.5, size: 2.5 });
    this.gi.heart = glows.length; glows.push({ x: 0, y: this.heartBase.y + HEART_H, z: HEART_Z, color: 0xff2010, i: 0.6, size: 70 });
    this.gi.tips = glows.length; for (const p of (this.tips || []).slice(0, 120)) glows.push({ x: p.x, y: p.y, z: p.z, color: 0xff7a3a, i: 0.55, size: 0.5 });
    for (const lp of this.logPos) glows.push({ x: lp.x, y: lp.y + 0.1, z: lp.z, color: 0xffa020, i: 0.4, size: 1.2 });
    this.glow = new GlowPoints(glows, (x) => this._keep(x)); this.root.add(this.glow.points);
    // light shafts: chamber ceiling vents + a few in the vein, and a beacon shaft over each artery (only the next one shows)
    const R = mulberry32(99), shafts = [], s = this._sec;
    for (let k = 0; k < 10; k++) {
      const ang = R() * 6.28, rr = 18 + R() * 30, x = Math.sin(ang) * rr, z = HEART_Z + Math.cos(ang) * rr; section(z, s);
      const lat = Math.abs(x - s.cx) / s.a; const top = s.fy + s.hC * Math.sqrt(Math.max(0, 1 - lat * lat)) - 1;
      shafts.push({ x, y: top, z, r: 3 + R() * 3, len: top - s.fy + 1, color: 0xff6a5a, i: 0.12, tx: (R() - 0.5) * 0.15, tz: (R() - 0.5) * 0.15 });
    }
    for (const z of [-14, -33, -58, -86, -110, -130, -270, -318, -350]) { section(z, s); shafts.push({ x: s.cx + (R() - 0.5) * s.a * 0.6, y: s.fy + s.hC - 0.2, z, r: 1.0, len: s.hC, color: 0xff7a6a, i: 0.16 }); }
    this.shafts = makeShafts((x) => this._keep(x), shafts); this.root.add(this.shafts.mesh);
    this.artShafts = makeShafts((x) => this._keep(x), this.arts.map((p) => ({ x: p.x, y: p.y + 40, z: p.z, r: 2.6, len: 42, color: 0xff8a30, i: 0.5 })));
    this.root.add(this.artShafts.mesh); this._artShaftN = -1;
    this.spores = makeSpores((x) => this._keep(x), this.low ? 350 : 700); this.root.add(this.spores.points);
    this.debris = new Debris((x) => this._keep(x), this.root, this.tendrilMat, this.boneMat, 14);
    this.front = makeFront((x) => this._keep(x)); this.root.add(this.front.mesh);
    this.frontLight = new THREE.PointLight(0xff2a10, 0, 40, 1.5); this.root.add(this.frontLight);
  }

  // positional loop behind a proxy (audio may not be initialised yet -> retry from update)
  _loop(name, pos, vol, extra) {
    // opts object is kept and reused across retries: audio's heart_beat loop re-reads opts.bpm every beat
    const rec = { name, pos, vol, h: null, stopped: false, opts: Object.assign({}, extra || {}) };
    const proxy = {
      setVolume: (v) => { rec.vol = v; try { rec.h?.setVolume?.(v); } catch (e) { /* */ } },
      setPosition: (p) => { rec.pos = p; try { rec.h?.setPosition?.(p); } catch (e) { /* */ } },
      stop: (f) => { if (rec.stopped) return; rec.stopped = true; try { rec.h?.stop?.(f); } catch (e) { /* */ } rec.h = null; },
    };
    this.loopRecs.push(rec); this.loops.push(proxy); this._tryLoop(rec); return proxy;
  }
  _tryLoop(rec) {
    if (rec.stopped || rec.h) return;
    try {
      rec.opts.position = rec.pos; rec.opts.volume = rec.vol;
      const h = this.ctx.audio?.loop?.(rec.name, rec.opts);
      const inert = !h || typeof h.setVolume !== 'function' || String(h.setVolume).replace(/\s/g, '').length < 40;
      if (inert) { try { h?.stop?.(0); } catch (e) { /* */ } rec.h = null; } else rec.h = h;
    } catch (e) { rec.h = null; }
  }
  _retryLoops(dt) { this.loopRetryT -= dt; if (this.loopRetryT > 0) return; this.loopRetryT = 2; for (const rec of this.loopRecs) if (!rec.h && !rec.stopped) this._tryLoop(rec); }

  _buildAudio() {
    this.heartPos = new THREE.Vector3(0, this.heartBase.y + HEART_H, HEART_Z);
    this.heartLoopPos = this.heartPos.clone(); this.frontLoopPos = new THREE.Vector3(0, -30, 999);
    this.heartLoop = this._loop('heart_beat', this.heartLoopPos, 0.5, { bpm: this.heart?.bpm || 38 });
    this.heartLoopOpts = this.loopRecs[this.loopRecs.length - 1].opts;
    this.windLoop = this._loop('wind', new THREE.Vector3(0, this.heartBase.y + 30, HEART_Z), 0.35);
    this.nestLoop = this._loop('creature_breath', this.nestPos.clone(), 0.35);
    this.gangLoop = this._loop('warp_core', this.gang.position.clone(), 0.3);
    this.valveLoops = this.valves.gates.map((G) => this._loop('steam', new THREE.Vector3(G.x, G.y, G.z), 0.22));
    this.frontLoop = this._loop('fire', this.frontLoopPos, 0);
    this.beaconLoop = this._loop('beacon', this.hatch.clone(), 0);
  }

  // ================================================================== creatures
  _route(z0, z1, step = 4) {
    const out = [];
    for (let z = z0; z >= z1; z -= step) { const s = section(z, this._sec); out.push(this._P(s.xc, z)); }
    return out.concat(out.slice(1, -1).reverse());
  }
  _ring(r = 32, n = 8, a0 = 0) { const out = []; for (let k = 0; k < n; k++) { const a = a0 + k / n * Math.PI * 2, x = Math.sin(a) * r, z = HEART_Z + Math.cos(a) * r; out.push(this._P(x, z)); } return out; }
  _spec(slot) {
    if (S_NEST.includes(slot)) { const k = slot; return { type: 'brood', pos: this._P(section(-66, {}).cx + 2 + k, -64 - k * 3), patrol: this._route(-56, -76, 4), opts: {} }; }
    if (S_AMBUSH.includes(slot)) { const k = slot - S_AMBUSH[0], z = -33 - k * 3.2, s = section(z, {}); return { type: 'brood', pos: this._P(s.cx + (k % 2 ? 1 : -1) * (s.a - 1.2), z), patrol: this._route(-14, -48, 4), opts: {} }; }
    if (S_WAKE.includes(slot)) { const k = slot - S_WAKE[0], a = Math.PI + (k - 0.5) * 0.4; return { type: 'brood', pos: this._P(Math.sin(a) * 42, HEART_Z + Math.cos(a) * 42), patrol: this._ring(34, 8, a), opts: {} }; }
    for (let w = 0; w < 3; w++) {
      const L = S_W[w], k = L.indexOf(slot); if (k < 0) continue;
      const a = ART_ANG[w] + (k - (L.length - 1) / 2) * 0.22, x = Math.sin(a) * 42, z = HEART_Z + Math.cos(a) * 42;
      const type = w === 1 ? 'wraith' : (w === 2 && k >= 3 ? 'wraith' : 'brood');
      return { type, pos: this._P(x, z), patrol: this._ring(type === 'wraith' ? 26 : 34, 8, a), opts: type === 'wraith' ? { speed: 3.1 } : { speed: 6.8 } };
    }
    return null;
  }
  _ensureCreature(slot) {
    if (slot < 0 || slot >= NSLOTS || this.creatures[slot] || !this.createCreature) return this.creatures[slot] || null;
    let c = null;
    try { const s = this._spec(slot); if (s) c = this.createCreature(s.type, this.ctx, Object.assign({ position: s.pos.clone(), patrol: s.patrol.map((p) => p.clone()) }, s.opts)); } catch (e) { console.warn('[L8] creature spawn failed', slot, e); }
    this.creatures[slot] = c;
    return c;
  }
  _spawnGroup(slots, fx) {
    for (const slot of slots) {
      const fresh = !this.creatures[slot], c = this._ensureCreature(slot);
      if (!fresh || !c || !fx) continue;
      const p = c.position.clone(); p.y = floorSurf(p.x, p.z) + 0.6;
      this.ctx.fx?.burst?.(p, { count: 28, color: c.type === 'wraith' ? 0x6a5a8a : 0x8a1a22, speed: 4, life: 1, size: 0.1 });
      this.ctx.audio?.play?.(c.type === 'wraith' ? 'wraith_hum' : 'squelch', { position: p, volume: 0.9 });
      if (this.ctx.isHost) { const tgt = this._nearestPlayer(p); if (tgt) { try { c.hearNoise?.(tgt.position, 8); } catch (e) { /* */ } } }
    }
  }
  _nearestPlayer(p) {
    let best = null, bd = Infinity;
    for (const pl of this.ctx.players?.values?.() || []) { if (!pl || pl.downed || !pl.position) continue; const d = pl.position.distanceToSquared(p); if (d < bd) { bd = d; best = pl; } }
    return best;
  }
  _living() { const out = []; for (const p of this.ctx.players?.values?.() || []) if (p && !p.downed && p.position) out.push(p); return out; }
  onNoise(pos, loudness) { if (!this.ctx.isHost) return; for (const c of this.creatures) if (c) try { c.hearNoise?.(pos, loudness); } catch (e) { /* */ } }

  // ================================================================== state transitions (idempotent; fx=false for checkpoint restore)
  _refreshInteract() {
    const ix = this.ctx.interact, st = this.st, n = this.nSev;
    ix?.setEnabled?.('l8_gang', !st.gA);
    for (let i = 0; i < 2; i++) ix?.setEnabled?.('l8_tend' + i, !!st.gA && !st.tn[i]);
    for (let i = 0; i < 4; i++) ix?.setEnabled?.('l8_art' + i, !!st.woke && !st.dead && !st.sev[i] && i === n);
    for (let i = 0; i < 4; i++) ix?.setEnabled?.('l8_log' + i, !st.dead);
    for (let i = 0; i < 3; i++) if (!st.picks[i]) ix?.setEnabled?.('l8_pick' + i, !st.dead);
  }
  _setGA(fx) {
    if (this.st.gA) return false;
    this.st.gA = 1; this._openGate(0);
    this.gangLoop?.setVolume?.(0);
    this.gangCut = fx ? 0 : 9;
    if (!fx) { this.gangCore.scale.setScalar(0.35); this.gangLight.intensity = 0; this.glow?.set(this.gi.gang, 0x401010, 0.15); }
    this._spawnGroup(S_AMBUSH, fx);
    if (fx) {
      const ctx = this.ctx, p = this.gang.position;
      ctx.fx?.burst?.(p, { count: 60, color: 0x3affe0, speed: 5, life: 1, size: 0.1 }); ctx.fx?.burst?.(p, { count: 40, color: 0x7a1018, speed: 3, life: 1.3, size: 0.12 });
      ctx.audio?.play?.('squelch', { position: p, volume: 1 }); ctx.audio?.play?.('screech', { position: p, volume: 0.9, pitch: 0.6 });
      ctx.fx?.shake?.(0.5, 1.2); ctx.fx?.pulseGlitch?.(0.35, 0.8);
      this.alarm = 0.6;
      const G = this.valves.gates[0]; this._at(0.4, () => { ctx.audio?.play?.('door', { position: new THREE.Vector3(G.x, G.y, G.z), volume: 0.8, pitch: 0.55 }); ctx.audio?.play?.('creak', { position: new THREE.Vector3(G.x, G.y, G.z), volume: 0.8 }); });
      // the walls split: brood pour out around whoever is near the knot
      this._at(1.6, () => {
        const lp = ctx.getLocalPlayer?.();
        if (lp?.position && lp.position.distanceTo(p) < 12) { if (ctx.scare?.('lunge', { style: 'brood', force: true })) ctx.fx?.shake?.(0.5, 0.5); }
        for (let k = 0; k < 4; k++) this._at(k * 0.25, () => { const q = lp?.position; if (q) ctx.audio?.play?.('screech', { position: new THREE.Vector3(q.x + rnd(-6, 6), q.y + 1, q.z + rnd(-6, 6)), volume: 0.7, pitch: rnd(1.8, 2.6) }); });
      });
      this.subQ.length = 0; this.subT = 0.8;
      this._queue([['HALE', 'The valve is opening... and something heard that. Movement in the walls!', 4.5], ['HALE', 'Light them up. The small ones hate the light.', 3.5]]);
      ctx.ui?.notify?.('VALVE OPEN', 2.5);
    }
    this._refreshInteract();
    return true;
  }
  _setTendon(i, fx) {
    if (this.st.tn[i] || !(i === 0 || i === 1)) return false;
    this.st.tn[i] = 1;
    const T = this.tendons[i];
    T.cutT = fx ? 0 : 9; this.glow?.set(this.gi.tend + i, 0x401010, 0.1);
    if (!fx) { T.upper.scale.y = T.len * 0.15; T.lower.scale.y = 0.6; T.knot.visible = false; }
    if (fx) {
      const ctx = this.ctx;
      ctx.fx?.burst?.(T.pos, { count: 50, color: 0x6a0c12, speed: 4, life: 1.2, size: 0.12 }); ctx.audio?.play?.('squelch', { position: T.pos, volume: 1 });
      ctx.audio?.play?.('metal_groan', { position: T.pos, volume: 0.7, pitch: 0.5 }); ctx.fx?.shake?.(0.4, 0.8);
      if (!(this.st.tn[0] && this.st.tn[1])) { this.subQ.length = 0; this.subT = 0.5; this._queue([['HALE', 'One tendon down. The other side of the valve.', 3.5]]); ctx.ui?.notify?.('TENDON CUT  1/2', 2.5); }
    }
    if (this.st.tn[0] && this.st.tn[1]) this._setGB(fx);
    this._refreshInteract();
    return true;
  }
  _setGB(fx) {
    if (this.st.gB) return false;
    this.st.gB = 1; this._openGate(1);
    if (!this.st.tn[0] || !this.st.tn[1]) { this.st.tn = [1, 1]; for (let i = 0; i < 2; i++) { const T = this.tendons[i]; T.upper.scale.y = T.len * 0.15; T.lower.scale.y = 0.6; T.knot.visible = false; } }
    this.tendLight.intensity = 0;
    if (fx) {
      const ctx = this.ctx, G = this.valves.gates[1], p = new THREE.Vector3(G.x, G.y, G.z);
      ctx.audio?.play?.('door', { position: p, volume: 1, pitch: 0.45 }); ctx.audio?.play?.('squelch', { position: p, volume: 1 });
      ctx.fx?.burst?.(p, { count: 90, color: 0x5a0a10, speed: 6, life: 1.5, size: 0.14 });
      ctx.fx?.shake?.(0.6, 1.4);
      this._at(1.2, () => { ctx.audio?.play?.('heartbeat', { volume: 1, pitch: 0.45 }); ctx.scare?.('whisper', { force: true }); });
      this.subQ.length = 0; this.subT = 0.8; this._queue([['HALE', 'It is open. The heartbeat... it is right below us.', 4]]);
      ctx.ui?.notify?.('VALVE OPEN', 2.5);
    }
    this._refreshInteract();
    return true;
  }
  _setWake(fx) {
    if (this.st.woke) return false;
    this.st.woke = 1; this.slamT = 4.5;
    this.ctx.scareDirector = { enabled: false, minGap: 90, maxGap: 200 };
    this._spawnGroup(S_WAKE, fx);
    if (fx) {
      const ctx = this.ctx;
      if (this.heart) this.heart.convulse = 1;
      ctx.strobe?.({ duration: 1.6, hz: 7, color: 0xff1a0c, intensity: 0.5 });
      ctx.fx?.shake?.(0.9, 2.2); ctx.fx?.pulseGlitch?.(0.4, 1);
      ctx.audio?.play?.('stinger', { volume: 0.9 });
      const lp = ctx.getLocalPlayer?.();
      for (let k = 0; k < 3; k++) this._at(k * 0.35, () => { const q = lp?.position; const p = q ? this._v.copy(this.heartPos).sub(q).setLength(12).add(q).clone() : this.heartPos; ctx.audio?.play?.(k === 1 ? 'growl' : 'screech', { position: p, volume: 1, pitch: 0.3 + k * 0.08 }); });
      this.alarm = 1;
      this.subQ.length = 0; this.subT = 1.5;
      this._queue([['HALE', 'It knows we are here. Four arteries feed it. Cut them.', 4.5], ['HALE', 'And stay out of the red rings. That is where it strikes.', 4]]);
    }
    this._refreshInteract();
    return true;
  }
  _setSever(i, fx) {
    if (!(i >= 0 && i < 4) || this.st.sev[i]) return false;
    this.st.sev[i] = 1;
    try { if (fx) this.heart?.sever?.(i); else this._silentSever(i); } catch (e) { console.warn('[L8] sever', e); }
    if (!fx && this.heart) this.heart.convulse = 0;
    this.glow?.set(this.gi.art + i, 0x200404, 0.05);
    const n = this.nSev;
    if (n <= 3) this._spawnGroup(S_W[n - 1], fx);
    if (fx && n < 4) {
      const ctx = this.ctx, A = this.arts[i];
      ctx.strobe?.({ duration: 2.2, hz: 7 + n, color: 0xff2010, intensity: 0.55 });
      ctx.fx?.shake?.(0.8, 1.8); ctx.fx?.pulseGlitch?.(0.5, 1.1);
      ctx.audio?.play?.('stinger', { volume: 0.9 });
      ctx.fx?.burst?.(A, { count: 80, color: 0xff6a20, speed: 6, life: 1.2, size: 0.12 });
      this.alarm = 1;
      // a different jump scare for every cut
      if (n === 1) this._at(1.4, () => { if (ctx.scare?.('lunge', { style: 'brood', force: true })) ctx.fx?.shake?.(0.5, 0.4); });
      if (n === 2) this._at(1.8, () => { ctx.scare?.('blackout', { force: true }); ctx.audio?.play?.('heartbeat', { volume: 1, pitch: 0.5 }); });
      if (n === 3) this._at(2.2, () => ctx.scare?.('face', { force: true }));
      this.subQ.length = 0; this.subT = 2; this._queue(SEVER_LINES[n - 1]);
      ctx.ui?.notify?.(`ARTERY SEVERED  ${n}/4`, 3);
    }
    if (n >= 4) {
      this.st.dead = 1;
      if (fx) this._startDying(); else this._deadInstant();
    }
    this._refreshInteract();
    return true;
  }
  // checkpoint restore: sever the artery visually without the heart's screech/growl + camera shake
  _silentSever(i) {
    const H = this.heart; if (!H) return;
    const fx = this.ctx.fx, sh = fx?.shake, ownPP = Object.prototype.hasOwnProperty.call(H, '_proxyPlay'), pp = H._proxyPlay;
    H._proxyPlay = () => {}; if (sh) fx.shake = () => {};
    try { H.sever(i); } finally { if (ownPP) H._proxyPlay = pp; else delete H._proxyPlay; if (sh) fx.shake = sh; }
    H.convulse = 0;
  }
  _startDying() {
    if (this.dieT >= 0 || this.deadDone) return;
    const ctx = this.ctx;
    this.dieT = 0;
    if (this.heart) this.heart.convulse = 1;
    ctx.strobe?.({ duration: 3.2, hz: 9, color: 0xff2010, intensity: 0.65 });
    ctx.fx?.shake?.(1.2, 3); ctx.fx?.pulseGlitch?.(0.7, 2);
    ctx.audio?.play?.('stinger', { volume: 1 }); ctx.audio?.setTension?.(1);
    const lp = ctx.getLocalPlayer?.();
    for (let k = 0; k < 6; k++) this._at(0.1 + k * 0.4, () => { const q = lp?.position; const p = q ? this._v.copy(this.heartPos).sub(q).setLength(10).add(q).clone() : this.heartPos; ctx.audio?.play?.(k % 2 ? 'growl' : 'screech', { position: p, volume: 1, pitch: 0.25 + Math.random() * 0.2 }); });
    this._at(2.3, () => ctx.scare?.('face', { force: true }));
    this._at(3.3, () => { ctx.fx?.flash?.(0xff3010, 0.9, 1.4); ctx.audio?.play?.('explosion', { volume: 1, pitch: 0.5 }); ctx.fx?.shake?.(1.4, 2); });
    this._at(4.6, () => { ctx.strobe?.({ duration: 1.3, hz: 12, color: 0xffffff, intensity: 0.5 }); ctx.audio?.play?.('explosion', { volume: 1, pitch: 0.35 }); ctx.fx?.shake?.(1.5, 2.2); ctx.fx?.burst?.(this.heartBase.clone().setY(this.heartBase.y + 2), { count: 160, color: 0x5a0810, speed: 12, life: 2, size: 0.25 }); });
    this.subQ.length = 0; this.subT = 0.6;
    this._queue([['HALE', 'Cardiac arrest... it is dying. And it is taking this chamber with it.', 4.5], ['HALE', 'A passage just tore open to the south. I read a human beacon beyond it. RUN!', 4.5]]);
    ctx.ui?.notify?.('ARTERY SEVERED  4/4', 3);
    if (ctx.isHost) this._at(5.6, () => { if (!this.st.esc) ctx.levelEvent?.('escape', {}); });
  }
  _deadInstant() {
    this.dieT = 99; this._heartDeadVisuals(1);
  }
  _heartDeadVisuals(k) {
    const H = this.heart; if (!H) return;
    const e = k * k;
    H.object.position.set(this.heartBase.x, this.heartBase.y - 9.5 * e, this.heartBase.z);
    H.object.rotation.set(0.32 * e, 0, -0.22 * e);
    if (k >= 1 && !this.deadDone) {
      this.deadDone = true;
      try { H.heartMat.emissiveIntensity = 0.06; H.vesselMat.emissiveIntensity = 0; if (H.light) H.light.intensity = 0; if (H.points) H.points.visible = false; for (const S of H.slots || []) { S.active = false; S.ring.visible = S.fill.visible = S.root.visible = false; } } catch (e2) { /* */ }
      this.heartLoop?.setVolume?.(0);
      this.glow?.set(this.gi.heart, 0x200202, 0.1);
    }
  }
  _setEscape(fx) {
    if (this.st.esc) return false;
    if (!this.st.dead) { this.st.dead = 1; for (let i = 0; i < 4; i++) if (!this.st.sev[i]) { this.st.sev[i] = 1; try { if (fx) this.heart?.sever?.(i); else this._silentSever(i); } catch (e) { /* */ } } }
    if (!this.deadDone && (this.dieT < 0 || !fx)) this._deadInstant();
    this.st.esc = 1; this._openGate(2);
    this.escT = 0; this.frontZ0 = fx ? HEART_Z + 30 : -215; this.frontDelay = fx ? 9 : 6; this.frontZ = this.frontZ0;
    this.debrisT = fx ? 1.5 : 3;
    this.ctx.scareDirector = { enabled: false, minGap: 90, maxGap: 200 };
    this.beaconLoop?.setVolume?.(0.6); this.frontLoop?.setVolume?.(0.8);
    for (const l of this.valveLoops || []) l.setVolume?.(0);
    if (fx) {
      const ctx = this.ctx, G = this.valves.gates[2];
      ctx.audio?.play?.('door', { position: new THREE.Vector3(G.x, G.y, G.z), volume: 1, pitch: 0.4 });
      ctx.audio?.play?.('metal_groan', { volume: 0.9, pitch: 0.4 }); ctx.fx?.shake?.(0.7, 2);
      ctx.ui?.notify?.('ESCAPE', 3);
    }
    this._refreshInteract();
    return true;
  }
  _take(i, silent) {
    if (this.st.picks[i] && !silent) return; this.st.picks[i] = 1;
    const g = this.pickObjs?.[i]; if (g) { g.visible = false; if (!silent) this.ctx.audio?.play?.('pickup', { position: g.position, volume: 0.8 }); }
    this.ctx.interact?.remove?.('l8_pick' + i);
  }
  _queue(lines) { for (const l of lines) this.subQ.push(l); }
  _at(delay, fn) { this.tl.push({ at: this.clock + delay, fn }); }

  _buildTriggers() {
    const ctx = this.ctx, add = (def) => { try { const rm = ctx.addTrigger?.(def); if (typeof rm === 'function') this.trigs.push(rm); } catch (e) { /* */ } };
    const T = (z, dx = 0) => { const s = section(z, {}); return this._P(s.xc + dx, z); };
    add({ id: 'l8_whisper', pos: T(-10), radius: 3.2, onEnter: () => { ctx.scare?.('whisper', { force: true }); ctx.audio?.play?.('heartbeat', { volume: 0.5, pitch: 0.4 }); } });
    add({ id: 'l8_shadow', pos: T(-30), radius: 3.5, onEnter: () => { ctx.scare?.('shadow', { force: true }); ctx.audio?.play?.('creak', { volume: 0.6 }); } });
    if (!this.st.gA) add({ id: 'l8_valveA', pos: T(-45), radius: 3.6, onEnter: () => { if (!this.st.gA) { this.subQ.length = 0; this.subT = 0; this._queue([['HALE', 'A valve, clenched shut. Nerve tissue in the chamber to the left is holding it closed.', 5]]); } } });
    add({ id: 'l8_nest', pos: T(-60, 1.5), radius: 3.4, onEnter: () => ctx.levelEvent?.('nest', {}) });
    add({ id: 'l8_blackout', pos: T(-82), radius: 2.6, onEnter: () => { ctx.scare?.('blackout', { force: true }); ctx.audio?.play?.('squelch', { volume: 0.6 }); } });
    if (!this.st.gB) add({ id: 'l8_valveB', pos: T(-91), radius: 3.4, onEnter: () => { if (!this.st.gB && this.st.gA) { this.subQ.length = 0; this.subT = 0; this._queue([['HALE', 'A second valve. Two tendons hold it shut, one on each side. Cut both.', 5]]); } } });
    if (!this.st.woke) add({ id: 'l8_mouth', pos: T(-128), radius: 4, onEnter: () => {
      ctx.audio?.play?.('heartbeat', { volume: 1, pitch: 0.4 }); ctx.fx?.shake?.(0.3, 1.2);
      if (!this.st.woke) { this.subQ.length = 0; this.subT = 0; this._queue([['HALE', 'There. Look at the size of it.', 3], ['HALE', 'Every artery in this ship ends here. Quietly now.', 4]]); }
    } });
    add({ id: 'l8_esc1', pos: T(-285), radius: 5, onEnter: () => { if (this.st.esc) { this.subQ.length = 0; this.subT = 0; this._queue([['HALE', 'That beacon... it is LB-2. The Perihelion\'s lifeboat. It kept it.', 4.5]]); } } });
    add({ id: 'l8_esc2', pos: T(-335), radius: 5, onEnter: () => { if (this.st.esc) { ctx.scare?.('shadow', { force: true }); ctx.audio?.play?.('screech', { volume: 0.8, pitch: 0.5 }); } } });
  }

  // ================================================================== events (every peer)
  onEvent(type, data) {
    if (this._disposed) return;
    if (!data || typeof data !== 'object') data = {};
    const ctx = this.ctx;
    try {
      if (type === 'gang') { if (this._setGA(true) && ctx.isHost) ctx.checkpoint?.(); }
      else if (type === 'tend') { const i = data.i | 0; if (this.st.gA && this._setTendon(i, true) && ctx.isHost) ctx.checkpoint?.(); }
      else if (type === 'wake') { if (this.st.gB && this._setWake(true) && ctx.isHost) ctx.checkpoint?.(); }
      else if (type === 'sever') {
        const i = data.i | 0; if (!this.st.woke || i !== this.nSev) return;
        if (this._setSever(i, true) && ctx.isHost && this.nSev < 4) ctx.checkpoint?.();
      } else if (type === 'escape') { if (this._setEscape(true) && ctx.isHost) ctx.checkpoint?.(); }
      else if (type === 'slam') { if (this.st.woke && !this.st.dead) this.heart?.slam?.(new THREE.Vector3(+data.x || 0, +data.y || 0, +data.z || 0)); }
      else if (type === 'debris') { if (this.st.esc) this.debris?.spawn(+data.x || 0, +data.z || 0); }
      else if (type === 'nest') {
        if (this.burstDone) return; this.burstDone = true;
        const p = this.burst.position.clone().setY(this.burst.position.y + 0.8); this.burst.visible = false;
        ctx.fx?.burst?.(p, { count: 60, color: 0xd09040, speed: 4.5, life: 1, size: 0.1 }); ctx.fx?.burst?.(p, { count: 30, color: 0x6a1a10, speed: 2.5, life: 1.3, size: 0.14 });
        ctx.audio?.play?.('squelch', { position: p, volume: 1 }); ctx.audio?.play?.('screech', { position: p, volume: 0.9, pitch: 2.6 });
        const lp = ctx.getLocalPlayer?.(); if (lp?.position && lp.position.distanceTo(p) < 7) { if (ctx.scare?.('lunge', { style: 'brood', force: true })) ctx.fx?.shake?.(0.5, 0.5); }
        if (ctx.isHost) for (const s of S_NEST) { try { this.creatures[s]?.hearNoise?.(p, 6); } catch (e) { /* */ } }
      } else if (type === 'board1') {
        if (this.st.board) return; this.boarding = true;
        ctx.ui?.notify?.('LIFEBOAT LAUNCHING — EVERYONE IN!', 4); ctx.audio?.play?.('beep', { volume: 0.8 }); ctx.audio?.play?.('alarm', { position: this.hatch, volume: 0.6 });
      } else if (type === 'board') {
        if (this.st.board) return; this.st.board = 1;
        this.subQ.length = 0; this.subT = 0.2; this._queue([['HALE', 'Hatch sealed. Thrusters hot. Hold on to something.', 4]]);
        ctx.audio?.play?.('door', { position: this.hatch, volume: 1 }); ctx.audio?.play?.('rocket_charge', { volume: 0.8 });
        this.engineLoop = this._loop('engine_hum', this.hatch.clone(), 0.8);
        ctx.fx?.shake?.(0.6, 3); ctx.audio?.setTension?.(0.5);
        this._at(2.4, () => { ctx.audio?.play?.('rocket_launch', { volume: 1 }); ctx.fx?.shake?.(1.2, 2); ctx.fx?.flash?.(0xffd0a0, 0.6, 1.2); });
        if (ctx.isHost) this._at(4.2, () => { if (!this.completed) { this.completed = true; ctx.fx?.flash?.(0xffffff, 0.8, 1); ctx.completeLevel?.(); } });
      } else if (type === 'pick') { const i = data.i | 0; if (i >= 0 && i < 3) this._take(i, false); }
      else if (type === 'log') {
        const i = data.i | 0; if (!LOGS[i] || this.t - this.logT[i] < 10) return;
        this.logT[i] = this.t; this.subQ.length = 0; this.subT = 0.3; this._queue(LOGS[i]);
        ctx.audio?.play?.('radio', { volume: 0.6 }); ctx.audio?.play?.('static', { volume: 0.3 });
      }
    } catch (e) { console.error('[L8] onEvent', type, e); }
  }

  spawnPoints() {
    const st = this.st;
    const z = st.esc ? -246 : st.woke ? -141 : st.gB ? -106 : (st.tn[0] || st.tn[1]) ? -90 : st.gA ? -46 : 1.5;
    const s = section(z, {}), out = [];
    for (let k = 0; k < 4; k++) { const x = clampX(s.xc + (k - 1.5) * 1.1, z, 1), zz = z - (k % 2) * 1.2; out.push({ x, y: floorSurf(x, zz) + 0.05, z: zz, yaw: 0 }); }
    return out;
  }
  autoplayTarget() {
    const st = this.st;
    if (st.esc && !st.board) return this.hatch ? new THREE.Vector3(this.hatch.x, this.hatch.y + 0.05, this.hatch.z + 0.5) : null;
    if (st.gB && !st.woke) return this._P(0, CAV_N - 13, 0.05);
    return null;
  }

  // ================================================================== frame
  update(dt) {
    const ctx = this.ctx; if (!this.root) return;
    dt = Math.min(dt, 0.1); this.t += dt; this.clock += dt; const t = this.t;
    if (this.tl.length) { for (let i = this.tl.length - 1; i >= 0; i--) { const e = this.tl[i]; if (this.clock >= e.at) { this.tl.splice(i, 1); try { e.fn(); } catch (err) { console.warn('[L8] timeline', err); } } } }
    const lp = ctx.getLocalPlayer?.(), me = lp?.position;
    try {
      this._retryLoops(dt);
      const H = this.heart, U = this.U, rf = !!ctx.settings?.reduceFlashing;
      // heart beat drives every wall in the ship
      const alive = H && !this.deadDone;
      const env = alive ? (H.beatEnv || 0) : 0;
      this.alarm = Math.max(0, this.alarm - dt / 6);
      U.uL8T.value = t; U.uL8Env.value = env * (this.st.dead ? 1.6 : 1); U.uL8Ph.value = alive ? (H.beatPh || 0) : 0; U.uL8Alarm.value = this.alarm * 0.8;
      U.uL8Base.value = this.deadDone ? 0.15 : 0.25;
      // local heartbeat thump in the vein (the heart's own sound only reaches ~140 m)
      if (alive) {
        const ph = Math.floor(H.beatPh || 0);
        if (ph !== this.hbPrev) { this.hbPrev = ph; if (me && me.distanceTo(this.heartPos) > 130) ctx.audio?.play?.('heartbeat', { volume: 0.32, pitch: 0.42 }); }
        if (me) { const d = me.distanceTo(this.heartPos); this.heartLoop?.setPosition?.(this.heartLoopPos.copy(this.heartPos).sub(me).setLength(Math.min(d, 12)).add(me)); this.heartLoop?.setVolume?.(0.25 + 0.6 * clamp01(1 - d / 230)); }
        if (this.heartLoopOpts) this.heartLoopOpts.bpm = H.bpm || 38; // the loop's tempo follows the boss (rises with every cut)
      }
      // fog: dark choking vein -> red haze in the chamber -> red front behind you
      const zc = me ? me.z : 0, kc = chamberK(zc);
      // thin the fog over the last ~25 m of the vein so the heart is revealed from the chamber mouth
      // (with tunnel fog all the way to the lip it was a black silhouette until you stepped inside, then popped in)
      const kf = zc < -112 && zc > CAV_N - 8 ? Math.max(kc, 0.85 * smooth((-112 - zc) / 22)) : kc;
      const dFront = this.st.esc && me ? Math.max(0, me.z - this.frontZ) : 0;
      const fr = this.st.esc && me ? clamp01(1 - (this.frontZ - me.z) / 45) : 0;
      this.fog.color.copy(this.fogTun).lerp(this.fogCav, kf).lerp(this.fogRed, Math.max(fr * 0.8, this.alarm * 0.4));
      this.fog.density = (this.low ? 0.05 : 0.045) * (1 - kf) + 0.0098 * kf + fr * 0.01 + (dFront > 0 ? 0.03 : 0);
      this.hemi.intensity = 0.35 + 0.55 * kc + env * (0.12 + 0.3 * kc) * (1 - this.st.dead);
      this.hemi.color.setRGB(0.42 + fr * 0.4, 0.19 - fr * 0.1, 0.22 - fr * 0.1);
      // spores, mist, shafts
      if (this.spores && ctx.camera) { this.spores.U.uT.value = t; this.spores.U.uCam.value.copy(ctx.camera.position); }
      if (this.shafts) { this.shafts.U.uT.value = t; this.shafts.U.uMul.value = (0.7 + env * 0.5) * (this.deadDone ? 0.5 : 1); }
      if (this.artShafts) {
        const n = this.st.woke && !this.st.dead ? this.nSev : -1;
        this.artShafts.U.uT.value = t; this.artShafts.U.uMul.value = 0.8 + 0.4 * Math.sin(t * 3);
        if (n !== this._artShaftN) { this._artShaftN = n; this.artShafts.mesh.visible = n >= 0; for (let i = 0; i < 4; i++) { const p = this.arts[i]; this._m.compose(this._v.set(p.x, p.y + 40, p.z), this._q.identity(), this._s.set(i === n ? 2.6 : 0.0001, i === n ? 42 : 0.0001, i === n ? 2.6 : 0.0001)); this.artShafts.mesh.setMatrixAt(i, this._m); } this.artShafts.mesh.instanceMatrix.needsUpdate = true; }
      }
      // glows
      if (this.glow) {
        const g = this.glow, gi = this.gi;
        if (!this.st.gA) g.set(gi.gang, null, 1 + 0.4 * Math.sin(t * 4));
        for (let i = 0; i < 2; i++) if (!this.st.tn[i]) g.set(gi.tend + i, null, this.st.gA ? 1 + 0.5 * Math.sin(t * 5 + i) : 0.4);
        for (let i = 0; i < 4; i++) if (!this.st.sev[i]) g.set(gi.art + i, null, (this.st.woke && i === this.nSev ? 1.6 + Math.sin(t * 6) * 0.6 : 0.5) + env * 0.6);
        for (let i = 0; i < 3; i++) g.set(gi.valve + i, null, this.valves.gates[i].target ? 0.1 : 0.4 + env * 0.8);
        g.set(gi.lb, null, this.st.esc ? 1.4 + 0.3 * Math.sin(t * 2) : 0.6);
        g.set(gi.beacon, null, (Math.sin(t * 5) > 0 ? 1.6 : 0.1) * (this.st.esc ? 1.4 : 0.4));
        if (!this.deadDone) g.set(gi.heart, null, 0.35 + env * 0.7 + this.alarm * 0.4);
        this.ledM.emissiveIntensity = Math.sin(t * 5) > 0 ? 2.5 : 0.2;
      }
      if (this.lb) { this.lb.beaconM.emissiveIntensity = Math.sin(t * 5) > 0 ? 4 : 0.2; this.lbLight.intensity = this.st.esc ? 9 + (rf ? 0 : Math.random() * 1.5) : 5; }
      // valves breathe with the beat
      for (const G of this.valves?.gates || []) G.pulse = env;
      this.valves?.update(dt, t);
      // ganglion + tendons
      if (!this.st.gA) { const k = 1 + 0.08 * Math.sin(t * 3.2) + 0.1 * env; this.gangCore.scale.set(k, k * 1.1, k); this.gangLight.intensity = 3 + 1.5 * Math.sin(t * 2.6) + env * 2; this.nerveMat.emissiveIntensity = 0.8 + 0.3 * Math.sin(t * 4); }
      else if (this.gangCut < 3) { this.gangCut += dt; const k = smooth(this.gangCut / 1.5); this.gangCore.scale.setScalar(1 - 0.65 * k); this.gangLight.color.setHex(0xff2010); this.gangLight.intensity = 25 * (1 - k); this.glow?.set(this.gi.gang, 0xff2010, 1.5 * (1 - k)); }
      for (const T of this.tendons || []) if (T.cutT >= 0 && T.cutT < 3) { T.cutT += dt; const k = smooth(T.cutT / 0.8); T.upper.scale.y = T.len * (1 - 0.85 * k); T.lower.scale.y = 1.3 - 0.7 * k; T.knot.visible = k < 0.5; }
      if (this.burst?.visible) { const k = 1 + 0.07 * Math.sin(t * 5.5) + 0.05 * Math.sin(t * 13); this.burst.scale.set(1.5 * k, 1.5 * (2 - k), 1.5 * k); }
      for (let i = 0; i < (this.pickObjs?.length || 0); i++) { const g = this.pickObjs[i]; if (g.visible) g.rotation.y += dt * 1.4; }
      // heart death
      if (this.dieT >= 0 && this.dieT < 99 && !this.deadDone) {
        this.dieT += dt;
        if (this.heart && this.dieT < 3.3) this.heart.convulse = Math.max(this.heart.convulse, 0.8);
        if (this.dieT > 3.3) this._heartDeadVisuals(clamp01((this.dieT - 3.3) / 1.3));
      }
      // escape: front, rising red light, debris
      if (this.st.esc) this._updateEscape(dt, me);
      this.debris?.update(dt, (S) => this._debrisImpact(S));
      if (me) this._ambient(dt, me);
    } catch (e) { if (!this._warned) { this._warned = true; console.error('[L8] update visuals', e); } }

    try {
      const H = this.heart;
      if (H && !this.deadDone) {
        H.update(dt);
        // the enraged heart randomly halves its chamber light for single frames: steady it under Reduce flashing
        if (ctx.settings?.reduceFlashing) {
          const env = H.beatEnv || 0, cv = H.convulse || 0, R = H.rage || 0;
          if (H.light) H.light.intensity = 40 + env * 90 + cv * 160 + R * 50;
          if (H.heartMat) H.heartMat.emissiveIntensity = 0.45 + env * 1.25 + cv * 2 + R * 0.7;
        }
      }
    } catch (e) { if (!this._hw) { this._hw = true; console.error('[L8] heart update', e); } }
    for (let i = 0; i < this.creatures.length; i++) { const c = this.creatures[i]; if (!c) continue; try { c.update?.(dt); } catch (e) { if (!this._cw) { this._cw = true; console.error('[L8] creature update', e); } } }

    try {
      if (ctx.isHost) this._hostLogic(dt);
      this.tenT -= dt;
      if (this.tenT <= 0 && me) {
        this.tenT = 0.25; let ten = 0.15 + this.alarm * 0.4 + (this.st.woke && !this.st.dead ? 0.35 : 0) + (this.st.esc ? 0.55 : 0);
        for (const c of this.creatures) {
          if (!c?.position) continue;
          const s = c.state, w = (s === 'chase' || s === 'attack') ? 1 : s === 'investigate' ? 0.55 : 0.18;
          ten = Math.max(ten, w * Math.max(0, 1 - c.position.distanceTo(me) / 26));
        }
        ctx.audio?.setTension?.(Math.min(1, ten));
      }
      const st = this.st, n = this.nSev;
      let obj;
      if (st.board) obj = 'Hold on.';
      else if (this.boarding) obj = 'Get into the lifeboat!';
      else if (st.esc) obj = 'ESCAPE — reach the Perihelion\'s lifeboat';
      else if (st.dead) obj = 'Get clear!';
      else if (st.woke) obj = `Sever the heart's arteries (${n}/4) — ${ART_NAME[n]}. Stay out of the red rings`;
      else if (st.gB) obj = 'Follow the heartbeat down';
      else if (st.gA) obj = `Cut the tendons holding the second valve shut (${st.tn[0] + st.tn[1]}/2)`;
      else obj = 'Descend the vein — cut the nerve knot that holds the valve shut';
      if (obj !== this.lastObj) { this.lastObj = obj; ctx.ui?.setObjective?.(obj); }
      if (this.subT > 0) this.subT -= dt;
      else if (this.subQ.length) { const [who, text, sec] = this.subQ.shift(); ctx.ui?.subtitle?.(who, text, sec); ctx.audio?.speak?.(sec * 0.7); this.subT = sec + 0.35; }
    } catch (e) { if (!this._lw) { this._lw = true; console.error('[L8] update logic', e); } }
  }

  _updateEscape(dt, me) {
    const ctx = this.ctx, U = this.U;
    this.escT += dt;
    if (ctx.isHost) this.frontZ = Math.max(-362, this.frontZ0 - Math.max(0, this.escT - this.frontDelay) * FRONT_SPEED);
    else if (this.netFZ != null) this.frontZ += (this.netFZ - this.frontZ) * Math.min(1, dt * 4);
    const s = section(this.frontZ, this._sec), fz = this.frontZ;
    U.uL8Rise.value = smooth(this.escT / 4);
    U.uL8Front.value.set(s.cx, s.fy, fz);
    const F = this.front, on = this.escT > this.frontDelay - 2;
    F.mesh.visible = on;
    if (on) {
      const hgt = Math.max(8, s.hC + 6), wid = Math.max(10, s.a * 2 + 6);
      F.mesh.position.set(s.cx, s.fy + hgt / 2 - 1.5, fz); F.mesh.scale.set(wid, hgt, 1);
      F.U.uT.value = this.t; F.U.uA.value = clamp01((this.escT - this.frontDelay + 2) / 2);
      this.frontLight.position.set(s.cx, s.fy + 3, fz - 3); this.frontLight.intensity = 35 * F.U.uA.value;
      this.frontLoop?.setPosition?.(this.frontLoopPos.set(s.cx, s.fy + 2, fz));
      if (Math.random() < dt * 8) ctx.fx?.burst?.(this._v.set(s.cx + rnd(-s.a, s.a) * 0.8, s.fy + rnd(0, s.hC), fz + rnd(-1, 1)).clone(), { count: 8, color: 0x8a1008, speed: 3, life: 1, size: 0.2, gravity: -9 });
      if (me) { const d = me.z - fz; if (d > -14 && Math.random() < dt * 3) ctx.fx?.shake?.(0.25 + clamp01((d + 14) / 14) * 0.4, 0.3); }
    }
    // cosmetic collapse in the chamber while anyone local is still in it
    if (me && chamberK(me.z) > 0.2) {
      this.visDebT -= dt;
      if (this.visDebT <= 0) {
        this.visDebT = rnd(0.25, 0.6);
        const a = Math.random() * 6.28, r = 18 + Math.random() * 34, x = Math.sin(a) * r, z = HEART_Z + Math.cos(a) * r;
        if (Math.hypot(x - me.x, z - me.z) > 9) ctx.fx?.burst?.(this._P(x, z, 0.5), { count: 30, color: 0x4a0a0e, speed: 6, life: 1.4, size: 0.3, gravity: -12 });
        if (Math.random() < 0.4) ctx.audio?.play?.(Math.random() < 0.5 ? 'explosion' : 'metal_groan', { position: this._P(x, z, 4), volume: 0.7, pitch: rnd(0.3, 0.5) });
      }
    }
  }
  _debrisImpact(S) {
    const ctx = this.ctx, p = new THREE.Vector3(S.x, S.y + 0.4, S.z);
    ctx.audio?.play?.('explosion', { position: p, volume: 0.7, pitch: rnd(1.3, 1.7) }); ctx.audio?.play?.('squelch', { position: p, volume: 0.8 });
    ctx.fx?.burst?.(p, { count: 50, color: 0x4a080c, speed: 6, life: 1.2, size: 0.18, gravity: -12 });
    const me = ctx.getLocalPlayer?.()?.position; if (me) { const d = me.distanceTo(p); if (d < 14) ctx.fx?.shake?.(Math.max(0.15, 1 - d / 12), 0.5); }
    if (ctx.isHost) for (const pl of this._living()) if (Math.hypot(pl.position.x - S.x, pl.position.z - S.z) <= 2.3 && Math.abs(pl.position.y - S.y) < 3) { try { ctx.damagePlayer?.(pl.id, 22, p); } catch (e) { /* */ } }
  }

  _hostLogic(dt) {
    const ctx = this.ctx, st = this.st, living = this._living();
    // creatures hear noisy players
    this.netT -= dt;
    if (this.netT <= 0) { this.netT = 0.2; for (const p of living) if (p.noise > 0.3) this.onNoise(p.position, p.noise); }
    // wake the heart when someone steps into the chamber
    if (st.gB && !st.woke && !this.wakeSent && living.some((p) => p.position.z < CAV_N - 4)) { this.wakeSent = true; ctx.levelEvent?.('wake', {}); }
    // tendril slams at players in the chamber
    if (st.woke && !st.dead && this.heart) {
      this.slamT -= dt;
      if (this.slamT <= 0) {
        const n = this.nSev, inCh = living.filter((p) => chamberK(p.position.z) > 0.15 && Math.hypot(p.position.x, p.position.z - HEART_Z) < 56);
        if (!inCh.length) this.slamT = 1;
        else {
          this.slamT = rnd(Math.max(1.6, 3 - 0.45 * n), Math.max(3.2, 7 - 1.2 * n));
          const p = inCh[(Math.random() * inCh.length) | 0].position, a = Math.random() * 6.28, r = Math.random() * 1.3;
          ctx.levelEvent?.('slam', { x: +(p.x + Math.cos(a) * r).toFixed(2), y: +p.y.toFixed(2), z: +(p.z + Math.sin(a) * r).toFixed(2) });
          if (n >= 2 && Math.random() < 0.45) {
            const q = inCh[(Math.random() * inCh.length) | 0].position, b = Math.random() * 6.28;
            ctx.levelEvent?.('slam', { x: +(q.x + Math.cos(b) * 4.5).toFixed(2), y: +q.y.toFixed(2), z: +(q.z + Math.sin(b) * 4.5).toFixed(2) });
          }
        }
      }
    }
    if (st.esc && !st.board) {
      // debris ahead of the runners
      this.debrisT -= dt;
      if (this.debrisT <= 0) {
        this.debrisT = rnd(0.8, 1.5) / Math.max(1, living.length * 0.7);
        const runners = living.filter((p) => p.position.z < CAV_N && p.position.z > BAY_Z + 14);
        if (runners.length) {
          const p = runners[(Math.random() * runners.length) | 0].position, z = p.z - rnd(2, 7), x = clampX(p.x + rnd(-2.5, 2.5), z, 1.2);
          ctx.levelEvent?.('debris', { x: +x.toFixed(2), z: +z.toFixed(2) });
        }
      }
      // the collapse front hurts
      this.frontDmgT -= dt;
      if (this.frontDmgT <= 0) { this.frontDmgT = 0.5; for (const p of living) if (p.position.z > this.frontZ - 0.5 && this.escT > this.frontDelay) { try { ctx.damagePlayer?.(p.id, 10, new THREE.Vector3(p.position.x, p.position.y + 1, this.frontZ)); } catch (e) { /* */ } } }
      // boarding
      const H = this.hatch, inZone = living.filter((p) => Math.hypot(p.position.x - H.x, p.position.z - H.z) < 3.4);
      if (inZone.length && this.boardStart < 0) { this.boardStart = this.clock; if (!this.board1Sent) { this.board1Sent = true; ctx.levelEvent?.('board1', {}); } }
      if (this.boardStart >= 0 && !this.boardSent) {
        const all = inZone.length >= living.length, w = this.clock - this.boardStart;
        if ((all && w > 1.2) || w > 10) { this.boardSent = true; ctx.levelEvent?.('board', {}); }
        else if (!all && Math.floor(w) !== this._bcd) { this._bcd = Math.floor(w); ctx.ui?.notify?.(`LIFEBOAT LAUNCHING IN ${10 - this._bcd}`, 1); }
      }
    }
  }

  _ambient(dt, p) {
    const a = this.ctx.audio; if (!a) return;
    this.ambT -= dt;
    if (this.ambT <= 0) { this.ambT = 1.2 + Math.random() * 2.6; const an = Math.random() * 6.28, d = 3 + Math.random() * 9; a.play?.('drip', { position: new THREE.Vector3(p.x + Math.cos(an) * d, p.y + 2.5, p.z + Math.sin(an) * d), volume: 0.3 + Math.random() * 0.4, pitch: 0.7 + Math.random() * 0.5 }); }
    this.creakT -= dt;
    if (this.creakT <= 0) { this.creakT = 6 + Math.random() * 12; const an = Math.random() * 6.28; a.play?.(Math.random() < 0.5 ? 'creak' : 'squelch', { position: new THREE.Vector3(p.x + Math.cos(an) * 8, p.y + 2, p.z + Math.sin(an) * 8), volume: 0.45, pitch: 0.45 + Math.random() * 0.3 }); }
    this.growlT -= dt;
    if (this.growlT <= 0) { this.growlT = 18 + Math.random() * 25; const an = Math.random() * 6.28; a.play?.(Math.random() < 0.5 ? 'screech' : 'whisper', { position: new THREE.Vector3(p.x + Math.cos(an) * 22, p.y + 2, p.z + Math.sin(an) * 22), volume: 0.4, pitch: 0.4 + Math.random() * 0.3 }); }
  }

  // ================================================================== net / save
  getState() {
    const st = this.st;
    return {
      gA: st.gA, tn: st.tn.slice(), gB: st.gB, woke: st.woke, sev: st.sev.slice(), esc: st.esc, board: st.board, pk: st.picks.slice(), nest: this.burstDone ? 1 : 0,
      fz: st.esc ? Math.round(this.frontZ * 10) / 10 : 0,
      hr: (() => { try { return this.heart && !this.deadDone ? this.heart.getNetState() : null; } catch (e) { return null; } })(),
      cr: this.creatures.map((c) => { try { return c?.getNetState?.() ?? null; } catch (e) { return null; } }),
    };
  }
  applyState(s) {
    if (!s) return;
    try {
      if (s.gA) this._setGA(true);
      if (Array.isArray(s.tn)) s.tn.forEach((v, i) => { if (v && this.st.gA) this._setTendon(i, true); });
      if (s.gB) this._setGB(true);
      if (s.woke) this._setWake(true);
      if (Array.isArray(s.sev)) for (let i = 0; i < 4; i++) if (s.sev[i] && !this.st.sev[i] && i === this.nSev) this._setSever(i, true);
      if (s.esc) this._setEscape(true);
      if (s.esc && Number.isFinite(+s.fz)) this.netFZ = +s.fz;
      if (Array.isArray(s.pk)) s.pk.forEach((v, i) => { if (v && !this.st.picks[i]) this._take(i, true); });
      if (s.nest && !this.burstDone) this.onEvent('nest', {});
      if (s.hr && this.heart && !this.deadDone) { try { this.heart.setNetState(s.hr); } catch (e) { /* */ } }
      if (Array.isArray(s.cr)) s.cr.forEach((cs, i) => { if (cs == null || i >= NSLOTS) return; const c = this.creatures[i] || this._ensureCreature(i); if (c) { try { c.setNetState?.(cs); } catch (e) { /* */ } } });
    } catch (e) { console.error('[L8] applyState', e); }
  }
  getSaveData() { const st = this.st; return { gA: st.gA, tn: st.tn.slice(), gB: st.gB, woke: st.woke, sev: st.sev.slice(), esc: st.esc, picks: st.picks.slice() }; }

  dispose() {
    this._disposed = true;
    for (const rm of this.trigs) { try { rm(); } catch (e) { /* */ } }
    this.trigs.length = 0; this.tl.length = 0;
    for (const l of this.loops) { try { l?.stop?.(0.5); } catch (e) { /* */ } }
    this.loops.length = 0; this.loopRecs.length = 0;
    for (const c of this.creatures) { try { c?.dispose?.(); } catch (e) { /* */ } }
    this.creatures.fill(null);
    try { this.heart?.dispose?.(); } catch (e) { /* */ }
    this.heart = null;
    try { this.ctx.world?.setHeightfield?.(null); this.ctx.fx?.setGrade?.({ saturation: 1, exposure: 1, tint: [1, 1, 1] }); this.ctx.audio?.setTension?.(0); } catch (e) { /* */ }
    try { if (this.ctx.scene) { if (this.ctx.scene.fog === this.fog) this.ctx.scene.fog = null; if (this.ctx.scene.background === this.fog?.color) this.ctx.scene.background = null; } } catch (e) { /* */ }
    if (this.root) {
      this.root.parent?.remove(this.root);
      try { this.root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); } catch (e) { /* */ }
    }
    for (const d of this.disp) { try { d?.dispose?.(); } catch (e) { /* */ } }
    this.disp.length = 0; this.root = null;
  }
}
