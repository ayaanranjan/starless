// CHAPTER IV — THE LONG NIGHT  (owner: L5)
// TETHYS STATION: the Kestrel expedition's frozen research station in orbit around a black hole ("the Maw").
// Tile-map interior (3 m cells). Phase 1: station dark — find 3 fuses (quarters, lab, medbay; medbay door frozen shut).
// Phase 2: install them at the reactor (hold E each) and restart it (red STROBE + alarm, power returns, hangar unseals).
// Phase 3: prep the warp skiff at 2 consoles (fuel, navigation) while husks converge, then launch (hold E 4 s).
// Husks move only while nobody is looking at them. Cold: oxygen drains; warm air-scrubber alcoves refill it.
import * as THREE from 'three';
import { buildMaw, SHAFT_VS, SHAFT_FS, MIST_VS, MIST_FS, GLOW_VS, GLOW_FS, GLASS_FS, patchShell } from './l5/sky.js';
import { mulberry32, canvas, tex, wallTextures, floorTextures, ceilTextures, spriteTex, signTexture, scrawlTexture, lockerTexture, hullTexture, mirrorTexture, clockCanvas, drawClocks, SIGNS, SCRAWL } from './l5/tex.js';
import { Batch, G, placer, bunk, table, chair, labBench, medBed, cabinet, crates, console_, heater, shelf, iceCluster, icicles, doorFrame } from './l5/props.js';

const CELL = 3, GW = 36, GH = 31, OX = 17, OZ = 16;
const cx = (c) => (c - OX) * CELL, cz = (r) => (r - OZ) * CELL;
const toC = (x) => Math.round(x / CELL + OX), toR = (z) => Math.round(z / CELL + OZ);
// rooms: [name, char, c0, r0, c1, r1]
const ROOMS = [
  ['dock', 'd', 14, 25, 19, 29], ['hub', 'u', 13, 12, 19, 16], ['quarters', 'q', 1, 11, 7, 18], ['lab', 'l', 25, 11, 31, 16],
  ['medbay', 'm', 25, 20, 31, 24], ['wash', 'm', 32, 22, 33, 23], ['obs', 'o', 9, 2, 23, 7], ['reactor', 'x', 1, 1, 6, 8],
  ['hangar', 'h', 27, 1, 34, 9], ['galley', 'g', 9, 19, 11, 21], ['comms', 'c', 19, 9, 21, 10], ['closet', 's', 21, 17, 23, 18],
];
const CORRS = [[16, 17, 16, 24], [8, 14, 12, 14], [4, 9, 4, 10], [20, 14, 24, 14], [28, 17, 28, 19], [16, 8, 16, 11], [7, 4, 8, 4], [24, 4, 26, 4], [12, 20, 15, 20], [17, 9, 18, 9], [22, 15, 22, 16]];
const HT = { d: 6, u: 4.5, q: 3.4, l: 3.8, m: 3.4, o: 8, x: 10, h: 11, g: 3.2, c: 3.0, s: 3.0, '.': 3.0, D: 3.0 };
const SIGN_OF = { d: 0, q: 1, l: 2, m: 3, o: 4, x: 5, h: 6, c: 7 };
const MAP = (() => {
  const g = Array.from({ length: GH }, () => Array(GW).fill('#'));
  for (const [, ch, c0, r0, c1, r1] of ROOMS) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = ch;
  for (const [c0, r0, c1, r1] of CORRS) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (g[r][c] === '#') g[r][c] = '.';
  g[18][28] = 'D'; g[4][25] = 'D';
  for (let c = 9; c <= 23; c++) g[1][c] = 'W';
  for (let r = 26; r <= 28; r++) g[r][20] = 'W';
  for (let c = 28; c <= 33; c++) g[0][c] = 'B';
  return g;
})();
const ch = (c, r) => (r < 0 || r >= GH || c < 0 || c >= GW) ? '#' : MAP[r][c];
const isWalk = (c, r) => { const k = ch(c, r); return k !== '#' && k !== 'W' && k !== 'B'; };
const isSolid = (c, r) => !isWalk(c, r);
const isCorr = (c, r) => { const k = ch(c, r); return k === '.' || k === 'D'; };
const hOf = (c, r) => HT[ch(c, r)] || 3;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// --- gameplay placements (world coords) ---
const FUSES = [{ x: -47.2, y: 1.0, z: 5.6, room: 'crew quarters' }, { x: 39.4, y: 0.98, z: -12.8, room: 'lab' }, { x: 23.0, y: 1.28, z: 14.0, room: 'medbay' }];
const CORE = { x: -40.5, z: -34.5 };
const SLOTS = [-0.62, 0, 0.62].map((o) => ({ x: CORE.x + o, y: 1.35, z: CORE.z + 2.36 }));
const RESTART = { x: -36.5, z: -29.0 };
const SKIFF = { x: 41, z: -33 };
const CONSOLES = [{ x: 34.5, z: -33, ry: -Math.PI / 2, name: 'fuel' }, { x: 47.5, z: -33, ry: Math.PI / 2, name: 'navigation' }];
const HATCH = { x: 38.9, y: 1.4, z: -35.2 };
const MED_DOOR = { x: cx(28), z: cz(18), ns: true };
const BLAST_DOOR = { x: cx(25), z: cz(4), ns: false };
const MIRROR = { x: 49.42, y: 1.65, z: 19.5 };
const LOCKER = { x: -43.1, z: -16.2 };
const HEATERS = [[-10.15, 30, Math.PI / 2], [3, -13.15, 0], [-9, 1.15, Math.PI], [-36, 7.15, Math.PI], [43.15, -6, -Math.PI / 2],
  [33, 25.15, Math.PI], [-20, -25.85, Math.PI], [-49.15, -27, Math.PI / 2], [52.15, -24, -Math.PI / 2]];
const BATTERIES = [{ x: -22.6, y: 1.0, z: 9.6 }, { x: 11.2, y: 1.0, z: -20.4 }, { x: 17.2, y: 1.0, z: 5.4 }];
// husks: x, z, yaw, pose, activation ('always' | 'fuse0' | 'power' | 'converge'), hunt range, speed, damage
const HUSKS = [
  [45, -45.4, 0, 0, 'fuse0', 11, 4.6, 22], [-30.2, 6.8, -2.36, 0, 'always', 9, 4.6, 22], [42.4, 0.6, -2.36, 5, 'always', 11, 4.6, 22],
  [41.8, 11.6, -0.79, 0, 'always', 10, 4.6, 22], [9, -41.7, 0, 0, 'always', 16, 4.6, 22], [-48.4, -45.4, 0.79, 6, 'always', 12, 4.6, 22],
  [51.6, -20.6, -2.36, 0, 'power', 26, 4.2, 20], [29.6, -45.4, 0.79, 2, 'power', 26, 4.2, 20], [6.6, -12.9, -0.79, 0, 'power', 14, 4.6, 22],
];
const LOGS = [
  { x: -3, y: 1.05, z: -5.4, lines: [['KESTREL · CMDR. VOSS', 'Tethys log, day one. Stamp: 14 March 2063. The Harvester dropped our station here, in orbit around... that.', 6.5],
    ['KESTREL · CMDR. VOSS', 'We call it the Maw. One orbit takes nine minutes. Every orbit, a year goes by out there.', 6],
    ['HALE', 'Recorder timestamp reads 2063. The station clock disagrees. So does every other clock aboard.', 5.5]] },
  { x: -35.2, y: 0.88, z: -0.9, lines: [['KESTREL · DR. SATO', 'Stamp: 2 November 2071. Marlow froze solid in the corridor. I went to fetch a blanket.', 6],
    ['KESTREL · DR. SATO', 'When I looked back, he was standing at my door. They only move when nobody is watching them.', 6],
    ['KESTREL · DR. SATO', 'Never sleep alone. Never turn your back. Watch each other.', 4.5]] },
  { x: -6.6, y: 0.98, z: -35.5, ped: 1, lines: [['KESTREL · DR. OKONJO', 'Stamp: 19 June 2098. My watch says three weeks. The station says thirty-five years.', 6],
    ['KESTREL · DR. OKONJO', "The disk is so bright tonight. If you stare long enough the light bends around and you can see the back of your own head.", 6.5],
    ['HALE', 'Time dilation. Close to the Maw, time runs slow. Do not stay longer than you must.', 5]] },
  { x: -34.0, y: 0.98, z: -31.5, ped: 1, lines: [['KESTREL · ENG. MARLOW', "Pulled the three fuses so the core couldn't cook us while we slept. Quarters, lab, medbay.", 6],
    ['KESTREL · ENG. MARLOW', 'If you are hearing this, put them back and restart her. Then get to the skiff. Do not wait for us.', 6]] },
  { x: 37.5, y: 0.95, z: 13.2, lines: [['KESTREL · DR. REYES', 'Stamp: 30 August 2114. Patient has no pulse, no breath, core temperature minus forty. He blinked at me.', 6.5],
    ['KESTREL · DR. REYES', 'I covered the mirror. Something keeps standing behind me in it.', 5]] },
  { x: 32.6, y: 0.98, z: -24.6, ped: 1, lines: [['KESTREL · PILOT HARUKI', 'Stamp: 31 December 2131. Skiff is fuelled for one jump. Prime fuel, lock navigation, then launch.', 6.5],
    ['KESTREL · PILOT HARUKI', "Nav will only take one heading: straight into the Maw. Dee swears there's a way through. I believe her. I have to.", 7]] },
];
const HALE_INTRO = [['HALE', 'Pod docked. Kestrel registry: TETHYS STATION. No power. Life support on reserve.', 5.5],
  ['HALE', 'It is very cold. Your air will not last out here. Warm scrubber alcoves will refill your tanks.', 5.5],
  ['HALE', 'The reactor is dark. Its three fuses were pulled. Find them. And keep your lights on.', 5]];
const CLOCKS = [ // x, y, z, ry (faces), label kind
  [-6, 3.6, 25.62, 0, 0], [-8, 3.3, -13.38, 0, 1], [-28.62, 2.6, -12, -Math.PI / 2, 2], [30, 2.9, -16.38, 0, 3],
  [27, 2.6, 10.62, 0, 4], [8, 4.6, -25.62, Math.PI, 5], [-31.62, 4.2, -42, -Math.PI / 2, 6], [28.62, 4.6, -27, Math.PI / 2, 7],
];
const SCRAWLS = [[-41, 1.8, 7.38, Math.PI, 1], [22.62, 1.9, 21.2, Math.PI / 2, 0], [-8, 2.6, -25.62, Math.PI, 2], [43.38, 1.9, -11, -Math.PI / 2, 3],
  [28.62, 2.2, -40, Math.PI / 2, 4], [-49.38, 2.0, -38, Math.PI / 2, 5]];
const GRADE0 = { saturation: 0.74, exposure: 1.06, tint: [0.9, 0.97, 1.1] };
const GRADE1 = { saturation: 0.86, exposure: 1.1, tint: [0.97, 0.99, 1.04] };
const inertLoop = (h) => !h || typeof h.setVolume !== 'function' || String(h.setVolume).replace(/\s/g, '').length < 40;
const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;

export default class Level5 {
  static id = 'l5'; static title = 'CHAPTER IV'; static subtitle = 'THE LONG NIGHT';
  // Read by player.js every frame. Tight frosted interiors: when the beam's centre reaches far down a corridor the
  // engine's adaptive throw boosts it up to 2.6x, which blew props at the beam's edge (door frames, chairs) out to white.
  // Cap the combined boost here so far walls stay visible but near frost doesn't clip.
  get flashlightScale() { const b = this.ctx?.localPlayer?._beamBoost; return (typeof b === 'number' && b > 1.5) ? 0.55 * 1.5 / b : 0.55; }

  constructor(ctx) {
    this.ctx = ctx; this.t = 0;
    this.fuses = [false, false, false]; this.ins = [false, false, false]; this.medOpen = false;
    this.pw = 0; this.powK = 0; this.restartT = -1; this.cons = [false, false]; this.launched = false; this.launchT = -1; this.completed = false;
    this.bats = BATTERIES.map(() => false); this.fired = new Set(); this.fxDone = new Set(); this.logT = LOGS.map(() => -99);
    this.creatures = []; this.huskAct = []; this.loops = []; this.loopRecs = []; this.loopRetryT = 2; this.disp = []; this.trigs = [];
    this.subQ = []; this.subT = 0; this.lastObj = null; this.netT = 0; this.tenT = 0; this.clockT = 0; this.ambT = 9; this.lightT = 0;
    this.pending = []; this.husk0At = -1; this.medDoorK = 0; this.blastK = 0; this.bayK = 0; this.lockerT = -1; this.mirrorT = -1;
    this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3(); this._m = new THREE.Matrix4(); this._c = new THREE.Color();
  }

  // ------------------------------------------------------------------ build
  async build(save) {
    const ctx = this.ctx;
    ctx.setOxygenDrain?.(0.3); ctx.footstepSound = 'footstep_metal'; ctx.setGravity?.(-18);
    ctx.scareDirector = { enabled: true, minGap: 70, maxGap: 150 };
    try { const m = await import('../creatures/creatures.js'); this.createCreature = m.createCreature || null; } catch (e) { console.warn('[L5] creatures unavailable', e); }
    if (this._disposed) return;
    this.low = ctx.quality === 'low';
    this.R = mulberry32(0x7E7475);
    this.root = new THREE.Group(); this.root.name = 'L5'; ctx.scene.add(this.root);
    const steps = ['_buildMaterials', '_buildEnv', '_buildShell', '_buildWindows', '_buildFixtures', '_buildProps', '_buildReactor', '_buildSkiff',
      '_buildDoors', '_buildPickups', '_buildDecals', '_buildFx', '_buildColliders', '_buildCreatures', '_buildTriggers', '_buildAudio'];
    for (const s of steps) { try { this[s](); } catch (e) { console.error('[L5] build step failed', s, e); } }
    const sv = save && typeof save === 'object' ? (Array.isArray(save.f) ? save : (save.levelSave && Array.isArray(save.levelSave.f) ? save.levelSave : null)) : null;
    if (sv) {
      sv.f.forEach((v, i) => { if (v) this._takeFuse(i, true); });
      if (sv.md) this._openMed(true);
      (sv.ins || []).forEach((v, i) => { if (v) this._install(i, true); });
      if (sv.pw >= 2) this._powerOn(true);
      (sv.c || []).forEach((v, i) => { if (v) this._console(i, true); });
      (sv.b || []).forEach((v, i) => { if (v) this._takeBat(i, true); });
    }
    this._syncInteract();
    this._setPowerVisuals(this.pw >= 2 ? 1 : 0);
    ctx.fx?.setGrade?.(this.pw >= 2 ? GRADE1 : GRADE0);
    this.subT = 5;
    const nf = this.fuses.filter(Boolean).length;
    if (!sv) this._queue(HALE_INTRO);
    else if (this.pw >= 2) this._queue([['HALE', 'Systems restored. Reactor online. The skiff is waiting in the hangar.', 4.5]]);
    else this._queue([['HALE', `Systems restored. ${nf} of 3 fuses recovered.`, 4]]);
  }

  _keep(o) { this.disp.push(o); return o; }
  _buildMaterials() {
    const R = this.R;
    this.U = { uL5T: { value: 0 }, uL5Frost: { value: 1 }, uL5Pow: { value: 0 }, uL5Emg: { value: new THREE.Color(1, 0.08, 0.04) }, uL5Ceil: { value: 3.0 } };
    const W = wallTextures(R), F = floorTextures(R), C = ceilTextures(R);
    for (const t of [W.map, W.emi, W.bump, F.map, F.bump, C.map, C.bump]) this._keep(t);
    this.wallMat = this._keep(new THREE.MeshStandardMaterial({ color: 0x5c636b, map: W.map, emissiveMap: W.emi, emissive: new THREE.Color(0xff2a10), emissiveIntensity: 0.6, bumpMap: W.bump, bumpScale: 1.4, roughness: 0.66, metalness: 0.3 }));
    this.floorMat = this._keep(new THREE.MeshStandardMaterial({ color: 0x8a9096, map: F.map, bumpMap: F.bump, bumpScale: 2.2, roughness: 0.55, metalness: 0.35 }));
    this.ceilMat = this._keep(new THREE.MeshStandardMaterial({ map: C.map, bumpMap: C.bump, bumpScale: 1.2, roughness: 0.8, metalness: 0.3, color: 0x5a6068 }));
    patchShell(this.wallMat, 0, this.U); patchShell(this.floorMat, 1, this.U); patchShell(this.ceilMat, 2, this.U);
    const prop = (o) => { const m = this._keep(new THREE.MeshStandardMaterial(o)); patchShell(m, 3, this.U); return m; };
    this.M = {
      metal: prop({ color: 0x2a2f35, roughness: 0.55, metalness: 0.55 }),
      steel: prop({ color: 0x4e555c, roughness: 0.4, metalness: 0.7 }),
      fabric: prop({ color: 0x3c4a5a, roughness: 0.95, metalness: 0 }),
      white: prop({ color: 0x4a4e53, roughness: 0.6, metalness: 0.05 }),
      sheet: prop({ color: 0x575e64, roughness: 0.9, metalness: 0 }),
      orange: prop({ color: 0x9a4a1a, roughness: 0.6, metalness: 0.2 }),
      rubber: prop({ color: 0x111214, roughness: 0.9, metalness: 0 }),
      screen: this._keep(new THREE.MeshStandardMaterial({ color: 0x050708, emissive: new THREE.Color(0x3aa8c8), emissiveIntensity: 0.25, roughness: 0.2, metalness: 0.1 })),
      heat: this._keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.36, 0.08).multiplyScalar(2.2) })),
      glass: this._keep(new THREE.MeshStandardMaterial({ color: 0x9fc0d0, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.5, depthWrite: false })),
      ice: this._keep(new THREE.MeshPhysicalMaterial({ color: 0x5a7e96, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.82, emissive: 0x16344c, emissiveIntensity: 0.6, flatShading: true })),
      frost: this._keep(new THREE.MeshStandardMaterial({ color: 0x7e8e9a, roughness: 0.25, metalness: 0, emissive: 0x0c1a26, flatShading: true })),
    };
    const LT = this._keep(lockerTexture(R));
    this.M.locker = prop({ map: LT, roughness: 0.55, metalness: 0.5 });
    this.spriteT = this._keep(spriteTex());
  }

  _buildEnv() {
    const ctx = this.ctx;
    this.fog = new THREE.FogExp2(0x04060a, 0.034); ctx.scene.fog = this.fog; ctx.scene.background = new THREE.Color(0x000000);
    this.hemi = new THREE.HemisphereLight(0x5a7a9a, 0x0c1014, 0.05); this.root.add(this.hemi);
    this.maw = buildMaw(this.low); this._keep(this.maw.geo); this._keep(this.maw.mat); this.root.add(this.maw.mesh);
    // the disk's light spilling into the observatory
    this.obsLight = new THREE.PointLight(0xff9a50, 70, 46, 1.6); this.obsLight.position.set(-3, 6.5, -41); this.root.add(this.obsLight);
    this.reactorLight = new THREE.PointLight(0xff2a14, 10, 22, 1.8); this.reactorLight.position.set(CORE.x, 4, CORE.z + 3.5); this.root.add(this.reactorLight);
    this.hangarLight = new THREE.PointLight(0xcfe2ff, 0, 34, 1.4); this.hangarLight.position.set(SKIFF.x, 9, SKIFF.z + 4); this.root.add(this.hangarLight);
    this.roam = [0, 1].map(() => { const l = new THREE.PointLight(0xff2a14, 0, 10, 1.8); this.root.add(l); return { l, a: -1, k: 0, want: -1 }; });
  }

  _inst(geo, mat, list, fn, opts = {}) {
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((it, i) => { fn(it, this._m); mesh.setMatrixAt(i, this._m); });
    mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere?.();
    mesh.receiveShadow = opts.receive !== false; mesh.castShadow = !!opts.cast;
    this.root.add(mesh); this._keep(geo); return mesh;
  }

  _buildShell() {
    const walls = [], floors = [], ceils = [];
    for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) {
      const k = ch(c, r);
      if (isWalk(c, r)) {
        const h = hOf(c, r); floors.push([c, r]); ceils.push([c, r, h]);
        let H = h; for (const [a, b] of DIRS) if (isWalk(c + a, r + b)) H = Math.max(H, hOf(c + a, r + b));
        if (H > h) walls.push([cx(c), cz(r), h, H - h + 0.05]); // lintel over the low side of a tall room
      } else if (k === '#') {
        let H = 0; for (const [a, b] of DIRS) if (isWalk(c + a, r + b)) H = Math.max(H, hOf(c + a, r + b));
        if (H > 0) walls.push([cx(c), cz(r), 0, H + 0.1]);
      }
    }
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    this._inst(box, this.wallMat, walls, ([x, z, y0, h], m) => { m.makeScale(CELL, h, CELL); m.setPosition(x, y0, z); }, { cast: true });
    const pf = new THREE.PlaneGeometry(CELL, CELL); pf.rotateX(-Math.PI / 2);
    this._inst(pf, this.floorMat, floors, ([c, r], m) => m.makeTranslation(cx(c), 0, cz(r)));
    const pc = new THREE.PlaneGeometry(CELL, CELL); pc.rotateX(Math.PI / 2);
    this._inst(pc, this.ceilMat, ceils, ([c, r, h], m) => m.makeTranslation(cx(c), h, cz(r)));
    this.floorCells = floors;
    // corridor ribs + pipes (narrow the 3 m tubes into claustrophobic ducts)
    const ribs = [], pipes = [];
    for (const [c, r] of floors) {
      if (!isCorr(c, r) || ch(c, r) === 'D') continue;
      const ns = isWalk(c, r - 1) && isWalk(c, r + 1), ew = isWalk(c - 1, r) && isWalk(c + 1, r);
      if (ns === ew) continue;
      ribs.push([cx(c), cz(r), ns ? 0 : Math.PI / 2]);
      pipes.push([cx(c), cz(r), ns]);
    }
    const rp = [];
    const b1 = new THREE.BoxGeometry(0.22, 3.0, 0.3); b1.translate(-1.39, 1.5, 0); rp.push(b1);
    const b2 = new THREE.BoxGeometry(0.22, 3.0, 0.3); b2.translate(1.39, 1.5, 0); rp.push(b2);
    const b3 = new THREE.BoxGeometry(3.0, 0.25, 0.3); b3.translate(0, 2.88, 0); rp.push(b3);
    for (const s of [-1, 1]) { const k = new THREE.BoxGeometry(0.4, 0.4, 0.3); k.rotateZ(Math.PI / 4); k.translate(s * 1.3, 2.74, 0); rp.push(k); }
    const ribG = this._merge(rp);
    this._inst(ribG, this.M.metal, ribs, ([x, z, ry], m) => { m.makeRotationY(ry); m.setPosition(x, 0, z); }, { cast: true });
    const pp = [];
    for (const [y, rad, off] of [[2.55, 0.09, 1.25], [2.3, 0.06, 1.3], [0.35, 0.12, -1.22]]) { const g = new THREE.CylinderGeometry(rad, rad, CELL, 8); g.rotateX(Math.PI / 2); g.translate(off, y, 0); pp.push(g); }
    const pipeG = this._merge(pp);
    this._inst(pipeG, this.M.steel, pipes, ([x, z, ns], m) => { m.makeRotationY(ns ? 0 : Math.PI / 2); m.setPosition(x, 0, z); });
  }
  _merge(list) {
    const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
    let n = 0; for (const g of parts) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
    for (const g of parts) { const c = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2); o += c; }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.computeBoundingSphere(); list.forEach((g) => g.dispose()); return out;
  }

  _buildWindows() {
    const B = new Batch();
    this.glassMat = this._keep(new THREE.ShaderMaterial({ vertexShader: SHAFT_VS, fragmentShader: GLASS_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uT: this.U.uL5T, uTint: { value: new THREE.Color(1.0, 0.6, 0.3) } } }));
    // observatory: one huge pane (north), mullions per cell, sill + header + transom
    const x0 = cx(9) - 1.5, x1 = cx(23) + 1.5, zf = cz(1) + 1.5;
    const og = new THREE.PlaneGeometry(x1 - x0, 6.6); og.translate((x0 + x1) / 2, 0.9 + 3.3, zf - 0.05);
    const glassO = new THREE.Mesh(this._keep(og), this.glassMat); glassO.renderOrder = 3; this.root.add(glassO);
    B.add('metal', G.box, (x0 + x1) / 2, 0.45, zf + 0.15, 0, x1 - x0, 0.9, 0.6);
    B.add('metal', G.box, (x0 + x1) / 2, 7.75, zf + 0.15, 0, x1 - x0, 0.5, 0.6);
    B.add('metal', G.box, (x0 + x1) / 2, 4.3, zf + 0.08, 0, x1 - x0, 0.12, 0.25);
    for (let c = 9; c <= 24; c++) B.add('metal', G.box, cx(c) - 1.5, 4.0, zf + 0.12, 0, 0.28, 8, 0.5);
    B.add('steel', G.box, (x0 + x1) / 2, 1.05, zf + 1.1, 0, x1 - x0 - 1, 0.06, 0.06); // railing
    for (let c = 9; c <= 23; c++) B.add('steel', G.box, cx(c), 0.53, zf + 1.1, 0, 0.06, 1.05, 0.06);
    this.ctx.world?.addBox?.(new THREE.Vector3(x0, 0, zf - 1), new THREE.Vector3(x1, 1.1, zf + 1.15));
    // dock: east window
    const xd = cx(20) - 1.5, z0 = cz(26) - 1.5, z1 = cz(28) + 1.5;
    const dg = new THREE.PlaneGeometry(z1 - z0, 4.2); dg.rotateY(-Math.PI / 2); dg.translate(xd + 0.05, 1.0 + 2.1, (z0 + z1) / 2);
    const glassD = new THREE.Mesh(this._keep(dg), this.glassMat); glassD.renderOrder = 3; this.root.add(glassD);
    B.add('metal', G.box, xd - 0.15, 0.5, (z0 + z1) / 2, 0, 0.6, 1.0, z1 - z0);
    B.add('metal', G.box, xd - 0.15, 5.6, (z0 + z1) / 2, 0, 0.6, 0.8, z1 - z0);
    for (let r = 26; r <= 29; r++) B.add('metal', G.box, xd - 0.12, 3, cz(r) - 1.5, 0, 0.5, 6, 0.28);
    B.build(this.M, this.root, this.disp);
  }

  _buildFixtures() {
    const R = mulberry32(5150);
    const fix = [], lamps = [];
    for (const [c, r] of this.floorCells) {
      const h = hOf(c, r), k = ch(c, r), x = cx(c), z = cz(r);
      const corr = isCorr(c, r), tall = h > 5;
      let put = corr ? (k !== 'D') : tall ? (c % 2 === 0 && r % 2 === 0) : ((c + r) % 2 === 0);
      if (put) {
        const ns = corr ? (isWalk(c, r - 1) && isWalk(c, r + 1)) : (r % 2 === 0);
        const roll = R();
        fix.push({ x, y: h - (tall ? 0.8 : 0.08), z, ns, tall, dead: roll < 0.16, flick: roll > 0.8 ? 1 : 0, ph: R() * 100 });
      }
      if ((c * 3 + r * 5) % 4 === 0) {
        for (const [a, b] of DIRS) if (isSolid(c + a, r + b) && ch(c + a, r + b) === '#') {
          const y = tall ? 3.4 : Math.min(2.45, h - 0.5);
          lamps.push({ x: x + a * 1.38, y, z: z + b * 1.38, a, b }); break;
        }
      }
    }
    this.fixtures = fix; this.lamps = lamps;
    const hous = new THREE.BoxGeometry(1.4, 0.1, 0.32); hous.translate(0, 0.05, 0);
    this._inst(hous, this.M.metal, fix, (f, m) => { m.makeRotationY(f.ns ? Math.PI / 2 : 0); if (f.tall) m.scale(new THREE.Vector3(1.5, 1, 1.6)); m.setPosition(f.x, f.y, f.z); });
    // hanging cables for the tall-room floods
    const cab = new THREE.CylinderGeometry(0.015, 0.015, 1, 4); cab.translate(0, 0.5, 0);
    const tallF = fix.filter((f) => f.tall);
    this._inst(cab, this.M.rubber, tallF, (f, m) => { m.makeScale(1, 0.8, 1); m.setPosition(f.x, f.y + 0.05, f.z); });
    const tube = new THREE.CylinderGeometry(0.045, 0.045, 1.25, 6); tube.rotateZ(Math.PI / 2);
    this.tubeMat = this._keep(new THREE.MeshBasicMaterial({ color: 0x0d0e10 }));
    this.tubeFlMat = this._keep(new THREE.MeshBasicMaterial({ color: 0x0d0e10 }));
    const alive = fix.filter((f) => !f.dead);
    this._inst(tube, this.tubeMat, alive.filter((f) => !f.flick), (f, m) => { m.makeRotationY(f.ns ? Math.PI / 2 : 0); if (f.tall) m.scale(new THREE.Vector3(1.4, 2, 2)); m.setPosition(f.x, f.y - 0.03, f.z); }, { receive: false });
    this._inst(tube.clone(), this.tubeFlMat, alive.filter((f) => f.flick), (f, m) => { m.makeRotationY(f.ns ? Math.PI / 2 : 0); if (f.tall) m.scale(new THREE.Vector3(1.4, 2, 2)); m.setPosition(f.x, f.y - 0.03, f.z); }, { receive: false });
    const deadM = this._keep(new THREE.MeshStandardMaterial({ color: 0x202326, roughness: 0.4 }));
    this._inst(tube.clone(), deadM, fix.filter((f) => f.dead), (f, m) => { m.makeRotationY(f.ns ? Math.PI / 2 : 0); m.multiply(this._m.clone().makeRotationZ(0.35)); m.setPosition(f.x, f.y - 0.25, f.z); });
    // emergency lamps: housing + red lens
    const lh = new THREE.BoxGeometry(0.3, 0.16, 0.16);
    this._inst(lh, this.M.metal, lamps, (l, m) => { m.makeRotationY(l.a ? Math.PI / 2 : 0); m.setPosition(l.x, l.y, l.z); });
    const lens = new THREE.SphereGeometry(0.09, 8, 6); lens.scale(1.4, 0.8, 1);
    this.lensMat = this._keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.08, 0.03).multiplyScalar(3) }));
    this._inst(lens, this.lensMat, lamps, (l, m) => { m.makeRotationY(l.a ? Math.PI / 2 : 0); m.setPosition(l.x - l.a * 0.1, l.y, l.z - l.b * 0.1); }, { receive: false });
    // roaming-light anchors
    this.anchorsEmg = lamps.map((l) => new THREE.Vector3(l.x - l.a * 0.6, l.y, l.z - l.b * 0.6));
    this.anchorsPow = alive.map((f) => Object.assign(new THREE.Vector3(f.x, f.y - 0.35, f.z), { flick: f.flick, ph: f.ph, tall: f.tall }));
  }

  _buildProps() {
    const B = new Batch(), R = mulberry32(9311), w = this.ctx.world;
    const col = (x0, y0, z0, x1, y1, z1) => { try { w?.addBox?.(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)); } catch (e) { /* */ } };
    this.col = col;
    // ---------- door frames + signs at room openings ----------
    const signs = [];
    for (const [c, r] of this.floorCells) {
      if (!isCorr(c, r)) continue;
      for (const [a, b] of DIRS) {
        const k2 = ch(c + a, r + b);
        if (!isWalk(c + a, r + b) || isCorr(c + a, r + b)) continue;
        const ex = cx(c) + a * 1.5, ez = cz(r) + b * 1.5, ns = b !== 0;
        doorFrame(B, ex, ez, ns);
        if (ns) { col(ex - 1.5, 0, ez - 0.25, ex - 1.1, 3, ez + 0.25); col(ex + 1.1, 0, ez - 0.25, ex + 1.5, 3, ez + 0.25); }
        else { col(ex - 0.25, 0, ez - 1.5, ex + 0.25, 3, ez - 1.1); col(ex - 0.25, 0, ez + 1.1, ex + 0.25, 3, ez + 1.5); }
        if (SIGN_OF[k2] != null) signs.push({ x: ex - a * 0.45, z: ez - b * 0.45, ry: Math.atan2(-a, -b), i: SIGN_OF[k2] });
      }
    }
    this.signs = signs;
    // ---------- heaters (oxygen alcoves) ----------
    this.heaterPos = [];
    for (const [x, z, ry] of HEATERS) {
      heater(B, col, x, z, ry);
      const fx = Math.sin(ry), fz = Math.cos(ry);
      const p = new THREE.Vector3(x + fx * 1.1, 1.0, z + fz * 1.1);
      this.heaterPos.push({ p, g: new THREE.Vector3(x + fx * 0.3, 1.25, z + fz * 0.3) });
      try { this.ctx.addOxygenZone?.(p, 2.4); } catch (e) { /* */ }
    }
    // ---------- dock ----------
    crates(B, col, -8.6, 27.4, 0.2, R, 3); crates(B, col, 5.8, 27.2, -0.3, R, 2); crates(B, col, 5.6, 38.6, 0.1, R, 3); crates(B, col, -8.8, 37.6, 0.4, R, 2);
    shelf(B, col, -9.9, 33.5, Math.PI / 2, R);
    // escape pod (the one they arrived in) nosed into the airlock collar on the south wall
    const pod = placer(B, -1.5, 37.6, 0);
    pod('white', G.cap, 0, 1.45, 0, 2.6, 2.6, 2.6, 0, Math.PI / 2); pod('white', G.cyl, 0, 1.45, 0.0, 2.7, 3.0, 2.7, 0, Math.PI / 2);
    pod('orange', G.cyl, 0, 1.45, -0.6, 2.75, 0.35, 2.75, 0, Math.PI / 2); pod('metal', G.cyl, 0, 1.45, 2.4, 3.2, 0.6, 3.2, 0, Math.PI / 2);
    pod('metal', G.box, 0, 1.45, 2.9, 4.2, 4.2, 0.4); pod('glass', G.sph, 0, 1.9, -1.9, 1.0, 0.7, 0.4);
    pod('metal', G.box, 0, 0.25, 0, 2.2, 0.5, 2.6);
    col(-3.0, 0, 35.2, 0, 2.9, 40.5);
    iceCluster(B, 0.5, 2.6, 36.4, R, 6, 1.2); iceCluster(B, -3.2, 0, 34.6, R, 5, 1);
    // ---------- hub ----------
    const hubT = placer(B, -3, -6, 0);
    hubT('metal', G.cyl, 0, 0.45, 0, 2.6, 0.9, 2.6); hubT('steel', G.cyl, 0, 0.93, 0, 3.0, 0.08, 3.0); hubT('screen', G.cyl, 0, 0.98, 0, 1.6, 0.02, 1.6);
    col(-4.5, 0, -7.5, -1.5, 0.98, -4.5);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; chair(B, -3 + Math.cos(a) * 2.2, -6 + Math.sin(a) * 2.2, -a - Math.PI / 2, i === 2); }
    for (const [x, z] of [[-10, -11.5], [4.5, -2], [-10.5, -1]]) { iceCluster(B, x, 0, z, R, 7, 1.3); }
    // dead hydroponics racks
    for (const z of [-10, -1.5]) shelf(B, col, -13.2, z, Math.PI / 2, R);
    // ---------- crew quarters ----------
    for (const z of [-11, -6.5, -2, 2.5]) bunk(B, col, -48.4, z, 0, R);
    for (const z of [-11, -6.5, 2.5]) bunk(B, col, -42.2, z, 0, R);
    table(B, col, -35.5, -1, 0, 2.2, 1.1); chair(B, -36.6, -0.1, Math.PI); chair(B, -34.4, -2.2, 0.3, true); chair(B, -36.2, -2.1, 0.1);
    shelf(B, col, -47.2, 6.8, Math.PI, R);
    table(B, col, -47.2, 5.6, 0, 1.4, 0.7, 0.95, 'metal');
    crates(B, col, -30.4, -14.8, 0.2, R, 2); crates(B, col, -33.2, 6.4, 0.5, R, 2);
    // locker banks (north wall) + the scare locker is built in _buildDoors
    for (const x of [-47.6, -45.0]) { B.add('locker', G.box, x, 1.0, -16.22, 0, 2.48, 2.0, 0.56); col(x - 1.24, 0, -16.5, x + 1.24, 2.0, -15.94); }
    B.add('metal', G.box, LOCKER.x, 1.0, LOCKER.z - 0.02, 0, 0.66, 2.04, 0.56); col(LOCKER.x - 0.33, 0, -16.5, LOCKER.x + 0.33, 2.0, -15.94);
    iceCluster(B, -49, 0, 7, R, 8, 1.4); iceCluster(B, -29.2, 0, -15.6, R, 6, 1.2);
    // ---------- lab ----------
    labBench(B, col, 27.5, -12.2, 0, R); labBench(B, col, 39.4, -12.9, Math.PI, R); labBench(B, col, 31, -6.2, 0, R); labBench(B, col, 37.5, -6.2, 0, R);
    labBench(B, col, 41.8, -2, Math.PI / 2, R);
    cabinet(B, col, 25.2, -15.9, 0, 2.2, 1.2); cabinet(B, col, 26.6, -15.9, 0, 2.2, 1.2);
    // cryo specimen tank with something frozen inside
    const tk = placer(B, 26, -1.5, 0);
    tk('metal', G.cyl, 0, 0.25, 0, 2.2, 0.5, 2.2); tk('metal', G.cyl, 0, 3.45, 0, 2.2, 0.5, 2.2); tk('glass', G.cyl, 0, 1.85, 0, 1.9, 2.7, 1.9);
    tk('frost', G.ico, 0, 1.6, 0, 1.2, 2.2, 1.0); tk('ice', G.ico, 0.2, 1.1, 0.3, 1.4, 1.6, 1.3);
    col(24.9, 0, -2.6, 27.1, 3.7, -0.4);
    iceCluster(B, 42.8, 0, -15.8, R, 8, 1.4); iceCluster(B, 23.4, 0, 0.8, R, 6, 1.1);
    // ---------- medbay ----------
    medBed(B, col, 26.2, 23.6, Math.PI, false, R); medBed(B, col, 29.6, 23.6, Math.PI, true, R); medBed(B, col, 36.4, 23.6, Math.PI, false, R); medBed(B, col, 39.8, 23.6, Math.PI, true, R);
    cabinet(B, col, 22.8, 14.0, Math.PI / 2, 2.0, 1.4); cabinet(B, col, 22.8, 17.6, Math.PI / 2, 2.0, 1.4);
    table(B, col, 37.5, 13.2, 0, 1.8, 0.9, 0.85, 'white'); chair(B, 37.5, 14.3, Math.PI);
    // surgical lamp
    B.add('metal', G.cyl, 33, 3.2, 19, 0, 0.08, 0.5, 0.08); B.add('white', G.sph, 33, 2.85, 19, 0, 1.0, 0.35, 1.0);
    // washroom: sink + mirror frame
    B.add('white', G.box, 48.9, 0.85, 19.5, 0, 0.9, 0.2, 1.0); B.add('metal', G.box, 49.2, 0.4, 19.5, 0, 0.3, 0.8, 0.3);
    B.add('steel', G.box, 49.46, 1.65, 19.5, 0, 0.04, 1.12, 0.92);
    col(48.4, 0, 18.9, 49.5, 0.95, 20.1);
    iceCluster(B, 43, 0, 11, R, 6, 1.2); iceCluster(B, 47.8, 0, 22, R, 5, 1);
    // ---------- galley / comms / closet ----------
    table(B, col, -21, 12, 0, 2.4, 1.0); chair(B, -22, 13, Math.PI); chair(B, -20, 11, 0, true);
    shelf(B, col, -24.6, 12, Math.PI / 2, R); crates(B, col, -18.6, 14.4, 0.3, R, 2);
    console_(B, col, 9, -21.6, 0); console_(B, col, 7, -19, Math.PI / 2); shelf(B, col, 12.6, -19.5, -Math.PI / 2, R);
    shelf(B, col, 14, 6.6, Math.PI, R); crates(B, col, 18.2, 3.2, 0.1, R, 3);
    // ---------- observatory ----------
    // telescope: pedestal + tilted barrel aimed at the Maw
    const ts = placer(B, -3, -34, 0);
    ts('metal', G.cyl, 0, 0.6, 0, 2.4, 1.2, 2.4); ts('steel', G.cyl, 0, 1.6, 0, 0.8, 1.2, 0.8);
    ts('white', G.cyl, 0, 2.9, -1.2, 1.3, 5.2, 1.3, 0, -1.05); ts('metal', G.cyl, 0, 4.15, -3.35, 1.5, 0.5, 1.5, 0, -1.05);
    ts('glass', G.cyl, 0, 4.3, -3.6, 1.2, 0.05, 1.2, 0, -1.05);
    col(-4.3, 0, -35.3, -1.7, 2.2, -32.7);
    for (let i = 0; i < 6; i++) for (const z of [-30.5, -28.5]) chair(B, -12 + i * 2.6 + (z > -29 ? 1.3 : 0), z, 0);
    console_(B, col, -6.8, -32.4, Math.PI / 2); console_(B, col, 7, -32.4, -Math.PI / 2);
    iceCluster(B, -24.8, 0, -42.8, R, 9, 1.6); iceCluster(B, 18.8, 0, -42.8, R, 9, 1.6); iceCluster(B, 18.6, 0, -26.4, R, 6, 1.2);
    // ---------- reactor (static) ----------
    console_(B, col, RESTART.x, RESTART.z, 0);
    for (let i = 0; i < 5; i++) { const z = -45 + i * 4; B.add('steel', G.cyl, -49.1, 5, z, 0, 0.5, 10, 0.5); B.add('steel', G.cyl, -32, 5, z + 3, 0, 0.35, 10, 0.35); }
    for (let i = 0; i < 5; i++) B.add('steel', G.cyl, CORE.x, 7.5, -45 + i * 5, 0, 0.3, 4, 0.3, 0, Math.PI / 2);
    crates(B, col, -47.6, -24.2, 0.2, R, 3); crates(B, col, -33, -45, -0.2, R, 2);
    iceCluster(B, -49, 0, -30, R, 8, 1.4); iceCluster(B, -32.2, 0, -24, R, 6, 1.2);
    // ---------- hangar ----------
    for (const c of CONSOLES) console_(B, col, c.x, c.z, c.ry);
    crates(B, col, 30.2, -21.2, 0.1, R, 3); crates(B, col, 51.2, -44.6, 0.3, R, 3); crates(B, col, 51.2, -28, 0.0, R, 2); crates(B, col, 31.8, -44.8, 0.2, R, 2);
    // fuel lines snaking to the skiff
    for (let i = 0; i < 6; i++) B.add('rubber', G.cyl6, 36.5 + i * 0.4, 0.1, -33 + Math.sin(i) * 0.4, 0.6, 0.18, 0.4, 0.4 + i * 0.3, 0, Math.PI / 2);
    // floor markings: hazard border around the launch pad
    for (let i = 0; i < 16; i++) { B.add('orange', G.box, 33 + i * 1.0, 0.005, -42.5, 0, 0.5, 0.01, 0.25, 0, 0); B.add('orange', G.box, 33 + i * 1.0, 0.005, -23.5, 0, 0.5, 0.01, 0.25); }
    // gantry crane beams
    for (const x of [33, 49]) B.add('metal', G.box, x, 9.6, -33, 0, 0.5, 0.6, 26);
    B.add('metal', G.box, 41, 9.6, -36, 0, 16, 0.5, 0.5);
    iceCluster(B, 52, 0, -46, R, 9, 1.6); iceCluster(B, 29, 0, -20, R, 7, 1.3);
    // ---------- icicles along corridor ceilings, frost clusters at wall bases ----------
    const R2 = mulberry32(4401);
    for (const [c, r] of this.floorCells) {
      const h = hOf(c, r);
      if (h <= 4.5 && R2() < 0.32) icicles(B, cx(c) + (R2() - 0.5) * 1.6, h, cz(r) + (R2() - 0.5) * 1.6, R2, 3 + ((R2() * 4) | 0));
      if (R2() < 0.22) for (const [a, b] of DIRS) if (isSolid(c + a, r + b)) { iceCluster(B, cx(c) + a * 1.3 + (R2() - 0.5) * 1.5 * b, 0, cz(r) + b * 1.3 + (R2() - 0.5) * 1.5 * a, R2, 3 + ((R2() * 3) | 0), 0.8); break; }
    }
    for (const l of LOGS) if (l.ped) { B.add('metal', G.cyl6, l.x, 0.45, l.z, 0, 0.32, 0.9, 0.32); B.add('steel', G.cyl6, l.x, 0.9, l.z, 0, 0.5, 0.04, 0.5); col(l.x - 0.2, 0, l.z - 0.2, l.x + 0.2, 0.9, l.z + 0.2); }
    this.batch = B.build(this.M, this.root, this.disp);
  }

  _buildReactor() {
    const g = new THREE.Group(); g.position.set(CORE.x, 0, CORE.z); this.root.add(g); this.reactor = g;
    this.coreMat = this._keep(new THREE.MeshStandardMaterial({ color: 0x0a0c0e, emissive: new THREE.Color(0xff2010), emissiveIntensity: 0.4, roughness: 0.25, metalness: 0.3 }));
    const base = this._keep(new THREE.CylinderGeometry(2.1, 2.4, 1.0, 24)); const mb = new THREE.Mesh(base, this.M.metal); mb.position.y = 0.5; g.add(mb);
    const colG = this._keep(new THREE.CylinderGeometry(1.0, 1.0, 8.2, 24, 1, true)); this.coreCol = new THREE.Mesh(colG, this.coreMat); this.coreCol.position.y = 5.1; g.add(this.coreCol);
    const cage = [];
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; const b = new THREE.BoxGeometry(0.16, 8.6, 0.16); b.translate(Math.cos(a) * 1.55, 5.0, Math.sin(a) * 1.55); cage.push(b); }
    for (let k = 0; k < 4; k++) { const t = new THREE.TorusGeometry(1.6, 0.12, 6, 28); t.rotateX(Math.PI / 2); t.translate(0, 1.4 + k * 2.6, 0); cage.push(t); }
    const top = new THREE.CylinderGeometry(2.0, 1.6, 0.8, 24); top.translate(0, 9.6, 0); cage.push(top);
    const cg = this._keep(this._merge(cage)); const cm = new THREE.Mesh(cg, this.M.steel); cm.castShadow = true; g.add(cm);
    this.coreRings = [];
    for (let i = 0; i < 3; i++) {
      const tg = this._keep(new THREE.TorusGeometry(2.05 + i * 0.25, 0.07, 6, 40)); const tm = new THREE.Mesh(tg, this.coreMat);
      tm.position.y = 3 + i * 2.2; tm.rotation.x = Math.PI / 2 + 0.2 * (i - 1); g.add(tm); this.coreRings.push(tm);
    }
    // fuse panel on the south face
    const pg = this._keep(new THREE.BoxGeometry(2.2, 1.2, 0.3)); const panel = new THREE.Mesh(pg, this.M.metal); panel.position.set(0, 1.35, 2.2); g.add(panel);
    this.slotMat = this._keep(new THREE.MeshStandardMaterial({ color: 0x050505, emissive: new THREE.Color(0xff3010), emissiveIntensity: 1.2 }));
    this.slotObjs = SLOTS.map((s, i) => {
      const o = new THREE.Group(); o.position.set(s.x, s.y, s.z); this.root.add(o);
      const sock = new THREE.Mesh(this._keep(new THREE.BoxGeometry(0.34, 0.6, 0.12)), this.slotMat); o.add(sock);
      const fz = this._fuseMesh(); fz.visible = false; fz.position.z = 0.08; o.add(fz);
      return { o, fz };
    });
    this.ctx.world?.addBox?.(new THREE.Vector3(CORE.x - 2.4, 0, CORE.z - 2.4), new THREE.Vector3(CORE.x + 2.4, 10, CORE.z + 2.4));
    this.restartObj = new THREE.Object3D(); this.restartObj.position.set(RESTART.x, 1.2, RESTART.z); this.root.add(this.restartObj);
  }
  _fuseMesh() {
    if (!this.fuseGeo) {
      this.fuseGeo = { body: this._keep(new THREE.CylinderGeometry(0.09, 0.09, 0.42, 12)), cap: this._keep(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 12)), core: this._keep(new THREE.CylinderGeometry(0.035, 0.035, 0.36, 6)) };
      this.fuseGlass = this._keep(new THREE.MeshStandardMaterial({ color: 0x8090a0, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.3 }));
      this.fuseCore = this._keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.45, 0.1).multiplyScalar(2.5) }));
    }
    const g = new THREE.Group();
    g.add(new THREE.Mesh(this.fuseGeo.body, this.fuseGlass)); g.add(new THREE.Mesh(this.fuseGeo.core, this.fuseCore));
    for (const y of [-0.24, 0.24]) { const c = new THREE.Mesh(this.fuseGeo.cap, this.M.steel); c.position.y = y; g.add(c); }
    return g;
  }

  _buildSkiff() {
    const g = new THREE.Group(); g.position.set(SKIFF.x, 0, SKIFF.z); this.root.add(g); this.skiff = g;
    const hull = this._keep(new THREE.MeshStandardMaterial({ color: 0x7a7a7a, map: this._keep(hullTexture(mulberry32(77))), roughness: 0.62, metalness: 0.25 }));
    patchShell(hull, 3, this.U);
    const parts = [];
    const fus = new THREE.CapsuleGeometry(1.45, 9, 6, 18); fus.rotateX(Math.PI / 2); fus.scale(1, 0.85, 1); fus.translate(0, 2.2, 0); parts.push(fus);
    for (const s of [-1, 1]) {
      const wing = new THREE.BoxGeometry(5.2, 0.18, 3.2); wing.translate(s * 3.6, 1.9, 1.8); const p = wing.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); if (Math.abs(x) > 4) p.setZ(i, z + 1.4); }
      wing.computeVertexNormals(); parts.push(wing);
      const fin = new THREE.BoxGeometry(0.16, 2.2, 2.2); fin.rotateZ(s * 0.35); fin.translate(s * 1.2, 3.6, 5.0); parts.push(fin);
      const nac = new THREE.CylinderGeometry(0.6, 0.7, 4.2, 14); nac.rotateX(Math.PI / 2); nac.translate(s * 2.3, 1.7, 3.6); parts.push(nac);
    }
    const hm = new THREE.Mesh(this._keep(this._merge(parts)), hull); hm.castShadow = true; hm.receiveShadow = true; g.add(hm);
    const struts = [];
    for (const [x, z] of [[-1.6, -3], [1.6, -3], [-2.3, 3.6], [2.3, 3.6]]) { const s = new THREE.CylinderGeometry(0.1, 0.12, 1.4, 6); s.translate(x, 0.7, z); struts.push(s); const f = new THREE.CylinderGeometry(0.35, 0.4, 0.12, 10); f.translate(x, 0.06, z); struts.push(f); }
    g.add(new THREE.Mesh(this._keep(this._merge(struts)), this.M.metal));
    this.canopyMat = this._keep(new THREE.MeshStandardMaterial({ color: 0x0a1418, emissive: new THREE.Color(0x2a6a80), emissiveIntensity: 0.15, roughness: 0.05, metalness: 0.8 }));
    const can = this._keep(new THREE.SphereGeometry(1.1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2)); const cm = new THREE.Mesh(can, this.canopyMat);
    cm.scale.set(0.95, 0.7, 2.0); cm.position.set(0, 3.15, -2.6); g.add(cm);
    this.engMat = this._keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.8, 1.0), transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }));
    const eg = this._keep(new THREE.CircleGeometry(0.55, 20));
    this.engines = [-1, 1].map((s) => { const m = new THREE.Mesh(eg, this.engMat); m.position.set(s * 2.3, 1.7, 5.75); g.add(m); return m; });
    const plume = this._keep(new THREE.ConeGeometry(0.6, 5, 16, 1, true)); plume.rotateX(-Math.PI / 2); plume.translate(0, 0, 2.5);
    this.plumes = [-1, 1].map((s) => { const m = new THREE.Mesh(plume, this.engMat); m.position.set(s * 2.3, 1.7, 5.8); m.scale.set(1, 1, 0.01); g.add(m); return m; });
    // hatch ladder + light
    this.hatchMat = this._keep(new THREE.MeshStandardMaterial({ color: 0x050505, emissive: new THREE.Color(0xff8020), emissiveIntensity: 0.3 }));
    const hg = this._keep(new THREE.BoxGeometry(0.06, 1.3, 1.0)); const hatch = new THREE.Mesh(hg, this.hatchMat);
    hatch.position.set(HATCH.x - SKIFF.x + 0.38, 2.2, HATCH.z - SKIFF.z); g.add(hatch);
    this.hatchObj = new THREE.Object3D(); this.hatchObj.position.set(HATCH.x, HATCH.y, HATCH.z); this.root.add(this.hatchObj);
    const w = this.ctx.world;
    w?.addBox?.(new THREE.Vector3(SKIFF.x - 1.5, 0, SKIFF.z - 6.3), new THREE.Vector3(SKIFF.x + 1.5, 3.4, SKIFF.z + 6.3));
    for (const s of [-1, 1]) w?.addBox?.(new THREE.Vector3(SKIFF.x + (s < 0 ? -6.2 : 1.5), 0, SKIFF.z + 0.2), new THREE.Vector3(SKIFF.x + (s < 0 ? -1.5 : 6.2), 2.0, SKIFF.z + 4.8));
    for (const s of [-1, 1]) w?.addBox?.(new THREE.Vector3(SKIFF.x + s * 2.3 - 0.75, 0, SKIFF.z + 1.4), new THREE.Vector3(SKIFF.x + s * 2.3 + 0.75, 2.4, SKIFF.z + 5.9));
    // bay doors (north wall of the hangar): two leaves that part at launch + a viewing slit across the top
    const bx0 = cx(28) - 1.5, bx1 = cx(33) + 1.5, bz = cz(0) + 1.5, half = (bx1 - bx0) / 2;
    const dm = this._keep(new THREE.MeshStandardMaterial({ map: this.wallMat.map, color: 0x8a8f96, roughness: 0.5, metalness: 0.6 }));
    patchShell(dm, 0, this.U);
    const lg = this._keep(new THREE.BoxGeometry(half, 8.4, 0.6)); lg.translate(0, 4.2, 0);
    this.bay = [-1, 1].map((s) => { const m = new THREE.Mesh(lg, dm); m.position.set(bx0 + half * (s < 0 ? 0.5 : 1.5), 0, bz - 0.35); m.castShadow = true; this.root.add(m); return { m, x0: m.position.x, s }; });
    const stripe = this._keep(new THREE.BoxGeometry(bx1 - bx0, 0.4, 0.05)); const sm = new THREE.Mesh(stripe, this.M.orange); sm.position.set((bx0 + bx1) / 2, 1.0, bz - 0.02); this.root.add(sm); this.bayStripe = sm;
    const slit = this._keep(new THREE.PlaneGeometry(bx1 - bx0, 2.7)); const sl = new THREE.Mesh(slit, this.glassMat); sl.position.set((bx0 + bx1) / 2, 9.85, bz - 0.3); sl.renderOrder = 3; this.root.add(sl);
    const hdr = this._keep(new THREE.BoxGeometry(bx1 - bx0, 0.4, 0.7)); const hm2 = new THREE.Mesh(hdr, this.M.metal); hm2.position.set((bx0 + bx1) / 2, 8.5, bz - 0.35); this.root.add(hm2);
    this.forceMat = this._keep(new THREE.MeshBasicMaterial({ color: 0x3a8cff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const ff = new THREE.Mesh(this._keep(new THREE.PlaneGeometry(bx1 - bx0, 8.4)), this.forceMat); ff.position.set((bx0 + bx1) / 2, 4.2, bz - 0.9); this.root.add(ff);
  }

  _buildDoors() {
    const dm = this._keep(new THREE.MeshStandardMaterial({ color: 0x5c636b, roughness: 0.45, metalness: 0.65 }));
    patchShell(dm, 3, this.U);
    const mk = (D) => {
      const leaves = [-1, 1].map((s) => {
        const g = new THREE.Group(); this.root.add(g);
        const m = new THREE.Mesh(this._keep(new THREE.BoxGeometry(1.5, 3.0, 0.22)), dm); m.position.y = 1.5; m.castShadow = true; g.add(m);
        const st = new THREE.Mesh(this._keep(new THREE.BoxGeometry(0.2, 2.6, 0.24)), this.M.orange); st.position.set(-s * 0.65, 1.4, 0); g.add(st);
        if (!D.ns) g.rotation.y = Math.PI / 2;
        return g;
      });
      const id = this.ctx.world?.addBox?.(new THREE.Vector3(D.x - (D.ns ? 1.5 : 0.3), 0, D.z - (D.ns ? 0.3 : 1.5)), new THREE.Vector3(D.x + (D.ns ? 1.5 : 0.3), 3.0, D.z + (D.ns ? 0.3 : 1.5)));
      return { D, leaves, col: id };
    };
    this.medDoor = mk(MED_DOOR); this.blastDoor = mk(BLAST_DOOR);
    // frost on the medbay door
    const R = mulberry32(31), B = new Batch();
    for (let i = 0; i < 4; i++) iceCluster(B, MED_DOOR.x - 1 + i * 0.6, 0, MED_DOOR.z - 0.3, R, 3, 0.9);
    icicles(B, MED_DOOR.x, 3.0, MED_DOOR.z - 0.2, R, 6);
    this.medIce = B.build({ ice: this.M.ice }, this.root, this.disp).ice;
    this._layDoor(this.medDoor, 0); this._layDoor(this.blastDoor, 0);
    this.medObj = new THREE.Object3D(); this.medObj.position.set(MED_DOOR.x, 1.3, MED_DOOR.z - 0.6); this.root.add(this.medObj);
    // scare locker: hinged door + frozen corpse inside
    const lt = this.M.locker.map.clone(); lt.repeat.set(0.25, 1); lt.offset.set(0.25, 0); lt.needsUpdate = true; this._keep(lt);
    const ldm = this._keep(new THREE.MeshStandardMaterial({ map: lt, roughness: 0.55, metalness: 0.5 }));
    this.lockerHinge = new THREE.Group(); this.lockerHinge.position.set(LOCKER.x - 0.31, 0, LOCKER.z + 0.29); this.root.add(this.lockerHinge);
    const ld = new THREE.Mesh(this._keep(new THREE.BoxGeometry(0.62, 1.98, 0.04)), ldm); ld.position.set(0.31, 1.0, 0); ld.castShadow = true; this.lockerHinge.add(ld);
    this.corpse = this._buildCorpse(); this.corpse.position.set(LOCKER.x, 0.02, LOCKER.z - 0.02); this.root.add(this.corpse);
  }
  _buildCorpse() {
    const g = new THREE.Group(), suit = this._keep(new THREE.MeshStandardMaterial({ color: 0x6e6a62, roughness: 0.85 }));
    patchShell(suit, 3, this.U);
    const visor = this._keep(new THREE.MeshStandardMaterial({ color: 0x0a0d10, roughness: 0.05, metalness: 0.8, emissive: 0x0a1822 }));
    const add = (geo, mat, x, y, z, sx, sy, sz, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, 0, rz); m.castShadow = true; g.add(m); return m; };
    add(G.cap, suit, 0, 1.25, 0, 0.42, 0.42, 0.3); add(G.sph, suit, 0, 1.78, 0.02, 0.4, 0.42, 0.4); add(G.sph, visor, 0, 1.78, 0.14, 0.3, 0.24, 0.2);
    add(G.cap, suit, -0.27, 1.15, 0.05, 0.13, 0.5, 0.13, 0.2, 0.15); add(G.cap, suit, 0.27, 1.15, 0.05, 0.13, 0.5, 0.13, -0.1, -0.15);
    add(G.cap, suit, -0.11, 0.45, 0, 0.16, 0.6, 0.16); add(G.cap, suit, 0.11, 0.45, 0, 0.16, 0.6, 0.16);
    add(G.ico, this.M.ice, 0.05, 1.5, 0.1, 0.4, 0.25, 0.3); add(G.ico, this.M.ice, -0.1, 0.7, 0.08, 0.3, 0.4, 0.25);
    return g;
  }
  _layDoor(d, k) {
    const D = d.D, o = 0.75 + k * 1.45;
    d.leaves.forEach((g, i) => {
      const s = i ? 1 : -1;
      if (D.ns) g.position.set(D.x + s * o, 0, D.z); else g.position.set(D.x, 0, D.z + s * o);
    });
  }

  _buildPickups() {
    const ia = this.ctx.interact;
    this.fuseObjs = FUSES.map((f, i) => {
      const g = this._fuseMesh(); g.position.set(f.x, f.y + 0.12, f.z); g.rotation.z = Math.PI / 2; this.root.add(g);
      ia?.add?.({ id: 'l5_fuse' + i, object: g, radius: 2.2, prompt: 'Take reactor fuse', holdTime: 0.6, enabled: i < 2,
        onInteract: (pid) => { if (this.fuses[i]) return; const p = this.ctx.players?.get?.(pid); this.ctx.levelEvent?.('fuse', { i, pid, p: p ? [p.position.x, p.position.z, p.yaw || 0] : null }); } });
      return g;
    });
    ia?.add?.({ id: 'l5_meddoor', object: this.medObj, radius: 2.4, prompt: 'Force the frozen door', holdTime: 3, enabled: true,
      onInteract: () => { if (!this.medOpen) this.ctx.levelEvent?.('meddoor', {}); } });
    this.slotObjs.forEach((s, i) => ia?.add?.({ id: 'l5_slot' + i, object: s.o, radius: 2.3, prompt: 'Install fuse', holdTime: 2, enabled: false,
      onInteract: () => { if (this.fuses[i] && !this.ins[i]) this.ctx.levelEvent?.('install', { i }); } }));
    ia?.add?.({ id: 'l5_restart', object: this.restartObj, radius: 2.4, prompt: 'Restart the reactor', holdTime: 4, enabled: false,
      onInteract: () => { if (this.pw === 0 && this.ins.every(Boolean)) this.ctx.levelEvent?.('restart', {}); } });
    this.conObjs = CONSOLES.map((c, i) => {
      const o = new THREE.Object3D(); o.position.set(c.x, 1.2, c.z); this.root.add(o);
      ia?.add?.({ id: 'l5_con' + i, object: o, radius: 2.4, prompt: i ? 'Lock navigation' : 'Prime the fuel cells', holdTime: 3.5, enabled: false,
        onInteract: () => { if (this.pw >= 2 && !this.cons[i]) this.ctx.levelEvent?.('console', { i }); } });
      return o;
    });
    ia?.add?.({ id: 'l5_launch', object: this.hatchObj, radius: 2.6, prompt: 'Launch the skiff', holdTime: 4, enabled: false,
      onInteract: () => { if (this.cons.every(Boolean) && !this.launched) this.ctx.levelEvent?.('launch', {}); } });
    // batteries
    const bodyG = this._keep(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 10)), capG = this._keep(new THREE.CylinderGeometry(0.108, 0.108, 0.07, 10));
    const capM = this._keep(new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: 0x6fe8ff, emissiveIntensity: 2.0 }));
    this.batObjs = BATTERIES.map((b, i) => {
      const g = new THREE.Group(); g.position.set(b.x, b.y, b.z); g.add(new THREE.Mesh(bodyG, this.M.metal)); const c = new THREE.Mesh(capG, capM); c.position.y = 0.18; g.add(c); this.root.add(g);
      ia?.add?.({ id: 'l5_bat' + i, object: g, radius: 2.0, prompt: 'Take battery cell', holdTime: 0.6, enabled: true,
        onInteract: (pid) => { if (this.bats[i]) return; this.ctx.givePlayer?.(pid, { battery: 60 }); this.ctx.levelEvent?.('bat', { i }); } });
      return g;
    });
    // log recorders
    const recG = this._keep(new THREE.BoxGeometry(0.3, 0.14, 0.4)), ledG = this._keep(new THREE.SphereGeometry(0.03, 6, 4));
    this.recLed = this._keep(new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffa020, emissiveIntensity: 2 }));
    const recM = this._keep(new THREE.MeshStandardMaterial({ color: 0xbdb6a6, roughness: 0.6 }));
    LOGS.forEach((l, i) => {
      const g = new THREE.Group(); g.position.set(l.x, l.y, l.z); g.rotation.y = i * 0.7;
      g.add(new THREE.Mesh(recG, recM)); const led = new THREE.Mesh(ledG, this.recLed); led.position.set(0.09, 0.08, 0.12); g.add(led); this.root.add(g);
      ia?.add?.({ id: 'l5_log' + i, object: g, radius: 2.2, prompt: 'Play Kestrel recording', holdTime: 0, enabled: true, onInteract: () => this.ctx.levelEvent?.('log', { i }) });
    });
  }

  _buildDecals() {
    // clocks (one merged mesh, atlas redrawn ~2 Hz)
    this.clockCv = clockCanvas(); this.clockTex = this._keep(tex(this.clockCv, { wrap: false }));
    this.clockVals = CLOCKS.map(() => ({ time: '--:--', date: '', glitch: false }));
    const parts = [], hous = new Batch();
    CLOCKS.forEach(([x, y, z, ry], i) => {
      const p = new THREE.PlaneGeometry(0.9, 0.66); const uv = p.attributes.uv;
      const u0 = (i % 4) / 4, v0 = 1 - (((i / 4) | 0) + 1) * 0.5;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * 0.25, v0 + uv.getY(k) * 0.5);
      p.rotateY(ry); p.translate(x + Math.sin(ry) * 0.06, y, z + Math.cos(ry) * 0.06); parts.push(p);
      hous.add('metal', G.box, x, y, z, ry, 1.05, 0.8, 0.1);
    });
    hous.build(this.M, this.root, this.disp);
    this.clockMat = this._keep(new THREE.MeshBasicMaterial({ map: this.clockTex, color: new THREE.Color(1.6, 1.6, 1.6) }));
    this.root.add(new THREE.Mesh(this._keep(this._merge(parts)), this.clockMat));
    // signs above room openings (faces the corridor)
    const st = this._keep(signTexture()), sp = [];
    for (const s of this.signs) {
      const p = new THREE.PlaneGeometry(1.7, 0.22); const uv = p.attributes.uv; const n = SIGNS.length;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k), 1 - (s.i + 1) / n + uv.getY(k) / n);
      p.rotateY(s.ry); p.translate(s.x, 2.72, s.z); sp.push(p);
    }
    this.signMat = this._keep(new THREE.MeshStandardMaterial({ map: st, emissiveMap: st, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0.12, roughness: 0.5, side: THREE.DoubleSide }));
    if (sp.length) this.root.add(new THREE.Mesh(this._keep(this._merge(sp)), this.signMat));
    // blood-scrawled warnings
    const sc = this._keep(scrawlTexture(mulberry32(66))), scp = [];
    for (const [x, y, z, ry, i] of SCRAWLS) {
      const p = new THREE.PlaneGeometry(3.4, 0.425); const uv = p.attributes.uv; const n = SCRAWL.length;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k), 1 - (i + 1) / n + uv.getY(k) / n);
      p.rotateY(ry); p.translate(x, y, z); scp.push(p);
    }
    const scm = this._keep(new THREE.MeshStandardMaterial({ map: sc, transparent: true, roughness: 0.4, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.root.add(new THREE.Mesh(this._keep(this._merge(scp)), scm));
    // mirror (washroom)
    this.mirrorTex = this._keep(mirrorTexture(mulberry32(8)));
    this.mirrorMat = this._keep(new THREE.MeshStandardMaterial({ map: this.mirrorTex, roughness: 0.08, metalness: 0.9, color: 0xb0b8c0 }));
    const mg = this._keep(new THREE.PlaneGeometry(0.85, 1.05)); const mm = new THREE.Mesh(mg, this.mirrorMat);
    mm.position.set(MIRROR.x - 0.03, MIRROR.y, MIRROR.z); mm.rotation.y = -Math.PI / 2; this.root.add(mm);
    try {
      const fc = this.ctx.scares?.drawFace?.('frost', 256, 320, 4242, true);
      if (fc) {
        const t = this._keep(new THREE.CanvasTexture(fc)); t.colorSpace = THREE.SRGBColorSpace;
        this.mirrorFaceMat = this._keep(new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false, color: 0x9aa4b0 }));
        const f = new THREE.Mesh(this._keep(new THREE.PlaneGeometry(0.5, 0.62)), this.mirrorFaceMat); f.position.set(MIRROR.x - 0.05, MIRROR.y + 0.05, MIRROR.z + 0.08); f.rotation.y = -Math.PI / 2; this.root.add(f);
      }
    } catch (e) { /* */ }
  }

  _buildFx() {
    const low = this.low, T = this.U.uL5T;
    const sm = (o) => this._keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, ...o }));
    // ---- light shafts: disk light slanting through the observatory window; reactor uplight; hangar floods (power)
    this.shaftMat = sm({ vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS, side: THREE.DoubleSide, uniforms: { uT: T, uCol: { value: new THREE.Color(1.0, 0.5, 0.18) }, uI: { value: 0.22 } } });
    const sg = [];
    const zf = cz(1) + 1.5;
    for (let i = 0; i < (low ? 5 : 8); i++) {
      const x = -22 + i * 5.6 + (i % 2) * 1.3, top = new THREE.Vector3(x, 7.2, zf + 0.2), bot = new THREE.Vector3(x + 1.2, 0, zf + 9 + (i % 3) * 1.6);
      const dir = bot.clone().sub(top), len = dir.length();
      const geo = new THREE.CylinderGeometry(1.1, 2.0, len, 14, 1, true); geo.translate(0, -len / 2, 0);
      geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize())); geo.translate(top.x, top.y, top.z);
      const uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k)); sg.push(geo);
    }
    const sMesh = new THREE.Mesh(this._keep(this._merge(sg)), this.shaftMat); sMesh.renderOrder = 6; sMesh.frustumCulled = false; this.root.add(sMesh);
    this.flShaftMat = sm({ vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS, side: THREE.DoubleSide, uniforms: { uT: T, uCol: { value: new THREE.Color(0.7, 0.85, 1.0) }, uI: { value: 0 } } });
    const fsg = [];
    for (const f of this.fixtures) if (f.tall && !f.dead) { const h = f.y; const geo = new THREE.CylinderGeometry(0.5, 2.0, h, 12, 1, true); geo.translate(f.x, h / 2, f.z); fsg.push(geo); }
    if (fsg.length) { const m = new THREE.Mesh(this._keep(this._merge(fsg)), this.flShaftMat); m.renderOrder = 6; m.frustumCulled = false; this.root.add(m); }
    // disk light pool on the observatory floor
    const pc = canvas(256, 128), pg = pc.getContext('2d'), grd = pg.createRadialGradient(128, 0, 10, 128, 0, 140);
    grd.addColorStop(0, 'rgba(255,150,70,0.9)'); grd.addColorStop(0.5, 'rgba(255,110,40,0.35)'); grd.addColorStop(1, 'rgba(0,0,0,0)'); pg.fillStyle = grd; pg.fillRect(0, 0, 256, 128);
    const poolT = this._keep(tex(pc, { wrap: false }));
    const poolM = this._keep(new THREE.MeshBasicMaterial({ map: poolT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.22 }));
    const pool = new THREE.Mesh(this._keep(new THREE.PlaneGeometry(46, 14)), poolM); pool.rotation.x = -Math.PI / 2; pool.position.set(-3, 0.02, zf + 7); pool.renderOrder = 2; this.root.add(pool);
    // ---- floor mist
    this.mistMat = this._keep(new THREE.ShaderMaterial({ vertexShader: MIST_VS, fragmentShader: MIST_FS, transparent: true, depthWrite: false, fog: false,
      uniforms: { uT: T, uCol: { value: new THREE.Color(0.13, 0.16, 0.21) }, uA: { value: 0.22 } } }));
    const layers = low ? [0.28] : [0.2, 0.62];
    const mg = this._keep(new THREE.PlaneGeometry(CELL, CELL)); mg.rotateX(-Math.PI / 2);
    const mist = new THREE.InstancedMesh(mg, this.mistMat, this.floorCells.length * layers.length); let k = 0;
    for (const y of layers) for (const [c, r] of this.floorCells) { this._m.makeTranslation(cx(c), y, cz(r)); mist.setMatrixAt(k++, this._m); }
    mist.count = k; mist.instanceMatrix.needsUpdate = true; mist.frustumCulled = false; mist.renderOrder = 4; this.root.add(mist);
    // ---- glow billboards
    const glows = [];
    for (const l of this.lamps) glows.push([l.x - l.a * 0.15, l.y, l.z - l.b * 0.15, 1.1, 1.1, (l.x + l.z) * 0.3, 0]);
    for (const h of this.heaterPos) glows.push([h.g.x, h.g.y, h.g.z, 2.6, 2.4, h.g.x, 1]);
    for (const f of this.fixtures) if (!f.dead) glows.push([f.x, f.y - 0.12, f.z, f.tall ? 3.2 : 1.9, f.tall ? 1.6 : 0.8, f.ph + (f.flick ? 1000 : 0), 2]);
    for (const f of FUSES) glows.push([f.x, f.y + 0.12, f.z, 0.8, 0.8, f.x, 3]);
    const bg = this._keep(new THREE.PlaneGeometry(1, 1));
    this.glowMat = sm({ vertexShader: GLOW_VS, fragmentShader: GLOW_FS, uniforms: { uT: T, uPow: { value: 0 }, uFlick: { value: 1 }, uC0: { value: new THREE.Color(1, 0.07, 0.03) }, uC1: { value: new THREE.Color(1, 0.4, 0.1).multiplyScalar(0.7) }, uC2: { value: new THREE.Color(0.75, 0.88, 1.0).multiplyScalar(0.5) }, uC3: { value: new THREE.Color(1, 0.45, 0.1).multiplyScalar(0.55) } } });
    const gm = new THREE.InstancedMesh(bg, this.glowMat, glows.length);
    const aG = new Float32Array(glows.length * 4);
    glows.forEach(([x, y, z, w, h, ph, kind], i) => { this._m.makeTranslation(x, y, z); gm.setMatrixAt(i, this._m); aG.set([w, h, ph, kind], i * 4); });
    bg.setAttribute('aG', new THREE.InstancedBufferAttribute(aG, 4));
    gm.instanceMatrix.needsUpdate = true; gm.frustumCulled = false; gm.renderOrder = 7; this.root.add(gm);
    this.fuseGlowIdx = glows.length - FUSES.length; this.glows = gm;
    // ---- drifting ice motes in the tall rooms
    const R = mulberry32(919), N = low ? 500 : 1100, pos = new Float32Array(N * 3), tall = this.floorCells.filter(([c, r]) => hOf(c, r) > 4);
    for (let i = 0; i < N; i++) { const [c, r] = tall[(R() * tall.length) | 0]; pos[i * 3] = cx(c) + (R() - 0.5) * 3; pos[i * 3 + 1] = R() * hOf(c, r); pos[i * 3 + 2] = cz(r) + (R() - 0.5) * 3; }
    const pgeo = this._keep(new THREE.BufferGeometry()); pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.moteMat = this._keep(new THREE.PointsMaterial({ map: this.spriteT, color: 0x9fb8d0, size: 0.06, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.motes = new THREE.Points(pgeo, this.moteMat); this.motes.frustumCulled = false; this.root.add(this.motes);
  }

  _buildColliders() {
    const w = this.ctx.world; if (!w) return;
    for (let r = 0; r < GH; r++) {
      let c = 0;
      while (c < GW) {
        if (!isSolid(c, r)) { c++; continue; }
        const s = c; while (c < GW && isSolid(c, r)) c++;
        w.addBox(new THREE.Vector3(cx(s) - 1.5, 0, cz(r) - 1.5), new THREE.Vector3(cx(c - 1) + 1.5, 12, cz(r) + 1.5));
      }
    }
    w.addBox(new THREE.Vector3(cx(0) - 2, -2, cz(0) - 2), new THREE.Vector3(cx(GW - 1) + 2, 0, cz(GH - 1) + 2));
    w.bounds = { minX: cx(0) - 1.5, maxX: cx(GW - 1) + 1.5, minZ: cz(0) - 1.5, maxZ: cz(GH - 1) + 1.5 };
  }

  _buildCreatures() {
    if (!this.createCreature) return;
    HUSKS.forEach(([x, z, yaw, pose, act, range, speed, dmg], i) => {
      let c = null;
      try { c = this.createCreature('husk', this.ctx, { position: new THREE.Vector3(x, 0, z), yaw, pose, speed, damage: dmg, range, cullDist: 36 }); } catch (e) { console.warn('[L5] husk spawn failed', e); }
      if (c) { c.yaw = yaw; c.l5range = range; c.huntR = 0; }
      this.creatures.push(c); this.huskAct.push(act);
    });
  }
  _huskActive(i) {
    const a = this.huskAct[i];
    if (a === 'always') return true;
    if (a === 'fuse0') return this.husk0At >= 0 && this.t >= this.husk0At;
    if (a === 'power') return this.pw >= 2;
    return false;
  }

  _buildTriggers() {
    const ctx = this.ctx, add = (d) => { try { const rm = ctx.addTrigger?.(d); if (rm) this.trigs.push(rm); } catch (e) { /* */ } };
    const V = (x, z) => new THREE.Vector3(x, 0, z);
    const co = (k) => () => { if (!this.fired.has(k)) ctx.levelEvent?.('scare', { k }); };
    add({ id: 'l5_lab', pos: V(33, -8), radius: 3.6, onEnter: co('labout') });
    add({ id: 'l5_locker', pos: V(LOCKER.x + 0.6, LOCKER.z + 2.2), radius: 2.4, onEnter: co('locker') });
    add({ id: 'l5_ice', pos: V(-3, -19.5), radius: 2.0, onEnter: () => this._iceCrack() });
    add({ id: 'l5_obs', pos: V(-3, -27.2), radius: 2.2, onEnter: () => { ctx.scare?.('shadow', { force: true }); ctx.audio?.play?.('whisper', { position: new THREE.Vector3(-3, 2, -40), volume: 0.6 }); } });
    add({ id: 'l5_reac', pos: V(-31, -36), radius: 2.0, onEnter: () => { ctx.audio?.play?.('metal_groan', { position: new THREE.Vector3(CORE.x, 6, CORE.z), volume: 0.9 }); ctx.fx?.shake?.(0.25, 1.2); } });
    add({ id: 'l5_galley', pos: V(-21, 12), radius: 2.2, onEnter: () => { ctx.scare?.('whisper'); } });
    add({ id: 'l5_blast', pos: V(BLAST_DOOR.x - 1.6, BLAST_DOOR.z), radius: 1.8, once: false, onEnter: () => { if (this.pw < 2) { ctx.audio?.play?.('deny', { volume: 0.6 }); ctx.ui?.notify?.('HANGAR BLAST DOOR — NO POWER', 2.5); } } });
  }
  _iceCrack() {
    const ctx = this.ctx, p = new THREE.Vector3(-1.6, 1.6, -19.5);
    ctx.audio?.play?.('ice', { position: p, volume: 1 }); ctx.audio?.play?.('creak', { position: p, volume: 0.9, pitch: 0.7 });
    ctx.fx?.burst?.(p, { count: 30, color: 0xd8ecff, speed: 2.5, life: 1.2, size: 0.05 });
    setTimeout(() => { if (!this._disposed) ctx.scare?.('whisper', { force: true }); }, 650);
  }

  _buildAudio() {
    this.coreLoop = this._loop('engine_hum', new THREE.Vector3(CORE.x, 3, CORE.z), 0.08);
    this.heatLoop = this._loop('fire', this.heaterPos[0].g.clone(), 0.16);
    this.fluLoop = this._loop('fluorescent', new THREE.Vector3(0, 3, 0), 0);
    this.ventLoop = this._loop('creature_chitter', new THREE.Vector3(0, 3, 0), 0);
    this.ventPath = [[-3, 30], [-3, 15], [-3, 0], [-3, -6], [-20, -6], [-33, -6], [-39, -14], [-39, -22], [-33, -36], [-3, -36], [-3, -20], [-3, -6], [15, -6], [24, -6], [33, 6], [33, 18], [15, 3], [-3, 12]].map(([x, z]) => new THREE.Vector3(x, 2.9, z));
    this.ventI = 0; this.ventP = this.ventPath[0].clone(); this.ventOn = 70;
  }
  _loop(name, pos, vol) {
    const rec = { name, pos, vol, h: null, stopped: false };
    const proxy = {
      setVolume: (v) => { rec.vol = v; try { rec.h?.setVolume?.(v); } catch (e) { /* */ } },
      setPosition: (p) => { rec.pos = p; try { rec.h?.setPosition?.(p); } catch (e) { /* */ } },
      stop: (f) => { if (rec.stopped) return; rec.stopped = true; try { rec.h?.stop?.(f); } catch (e) { /* */ } rec.h = null; },
    };
    this.loopRecs.push(rec); this.loops.push(proxy); this._tryLoop(rec); return proxy;
  }
  _tryLoop(rec) {
    if (rec.stopped || rec.h) return;
    try { const h = this.ctx.audio?.loop?.(rec.name, { position: rec.pos, volume: rec.vol }); if (inertLoop(h)) { try { h?.stop?.(0); } catch (e) { /* */ } rec.h = null; } else rec.h = h; } catch (e) { rec.h = null; }
  }

  // ------------------------------------------------------------------ state transitions (idempotent; silent = restore)
  _takeFuse(i, silent) {
    if (this.fuses[i]) return false; this.fuses[i] = true;
    const g = this.fuseObjs?.[i]; if (g) g.visible = false;
    this.ctx.interact?.remove?.('l5_fuse' + i);
    if (!silent) this.ctx.audio?.play?.('pickup', { position: g?.position, volume: 0.9 });
    if (i === 0 && this.husk0At < 0) { this.husk0At = silent ? 0 : this.t + 2.4; if (silent && this.ctx.isHost && this.creatures[0]) this.creatures[0].position.set(-44.6, 0, 5.2); }
    this._syncInteract(); return true;
  }
  _openMed(silent) {
    if (this.medOpen) return false; this.medOpen = true;
    if (this.medDoor?.col != null) { try { this.ctx.world?.removeBox?.(this.medDoor.col); } catch (e) { /* */ } this.medDoor.col = null; }
    if (silent) { this.medDoorK = 1; this._layDoor(this.medDoor, 1); if (this.medIce) this.medIce.visible = false; }
    else { this.ctx.audio?.play?.('ice', { position: this.medObj.position, volume: 1 }); this.ctx.audio?.play?.('door', { position: this.medObj.position, volume: 0.8, pitch: 0.7 }); this.ctx.fx?.burst?.(this.medObj.position, { count: 40, color: 0xd8ecff, speed: 3, life: 1.0, size: 0.05 }); }
    this._syncInteract(); return true;
  }
  _install(i, silent) {
    if (this.ins[i]) return false; this.fuses[i] = true; this.ins[i] = true;
    const s = this.slotObjs?.[i]; if (s) s.fz.visible = true;
    if (this.fuseObjs?.[i]) this.fuseObjs[i].visible = false;
    this.ctx.interact?.remove?.('l5_fuse' + i);
    if (!silent) { this.ctx.audio?.play?.('valve', { position: s?.o.position, volume: 0.8 }); this.ctx.audio?.play?.('beep', { position: s?.o.position, volume: 0.6 }); }
    this._syncInteract(); return true;
  }
  _powerOn(silent) {
    if (this.pw >= 2) return false;
    this.pw = 2; this.restartT = -1;
    for (let i = 0; i < 3; i++) this._install(i, true);
    if (this.blastDoor?.col != null) { try { this.ctx.world?.removeBox?.(this.blastDoor.col); } catch (e) { /* */ } this.blastDoor.col = null; }
    if (silent) { this.powK = 1; this.blastK = 1; this._layDoor(this.blastDoor, 1); this.fxDone.add('restart'); this.fxDone.add('power'); }
    try { this.alarmLoop?.stop?.(1.5); } catch (e) { /* */ } this.alarmLoop = null;
    this.coreLoop?.setVolume?.(0.55);
    if (!this.steamLoop) this.steamLoop = this._loop('steam', new THREE.Vector3(CORE.x - 4, 2, CORE.z), 0.25);
    this.ctx.fx?.setGrade?.(GRADE1, silent ? 0 : 3);
    this._syncInteract(); return true;
  }
  _console(i, silent) {
    if (this.cons[i]) return false; this.cons[i] = true;
    if (!silent) { this.ctx.audio?.play?.('beep', { position: this.conObjs?.[i]?.position, volume: 0.8 }); this.ctx.audio?.play?.(i ? 'ping' : 'valve', { position: this.conObjs?.[i]?.position, volume: 0.8 }); }
    this._syncInteract(); return true;
  }
  _takeBat(i, silent) {
    if (this.bats[i]) return; this.bats[i] = true;
    const g = this.batObjs?.[i]; if (g) { g.visible = false; if (!silent) this.ctx.audio?.play?.('pickup', { position: g.position, volume: 0.7 }); }
    this.ctx.interact?.remove?.('l5_bat' + i);
  }
  _syncInteract() {
    const ia = this.ctx.interact; if (!ia) return;
    ia.setEnabled?.('l5_fuse2', this.medOpen && !this.fuses[2]);
    if (this.medOpen) ia.remove?.('l5_meddoor');
    for (let i = 0; i < 3; i++) { if (this.ins[i]) ia.remove?.('l5_slot' + i); else ia.setEnabled?.('l5_slot' + i, this.fuses[i]); }
    if (this.pw > 0) ia.remove?.('l5_restart'); else ia.setEnabled?.('l5_restart', this.ins.every(Boolean));
    for (let i = 0; i < 2; i++) { if (this.cons[i]) ia.remove?.('l5_con' + i); else ia.setEnabled?.('l5_con' + i, this.pw >= 2); }
    if (this.launched) ia.remove?.('l5_launch'); else ia.setEnabled?.('l5_launch', this.cons.every(Boolean));
  }
  _queue(lines) { for (const l of lines) this.subQ.push(l); }
  _say(lines, delay = 0.4) { this.subQ.length = 0; this.subT = delay; this._queue(lines); }

  // ------------------------------------------------------------------ events
  onEvent(type, data, fromId) {
    const ctx = this.ctx;
    try {
      if (type === 'fuse') {
        const i = data?.i | 0; if (i < 0 || i > 2) return;
        if (!this._takeFuse(i, false)) return;
        const n = this.fuses.filter(Boolean).length;
        ctx.ui?.notify?.(`REACTOR FUSE ${n}/3`, 2.5);
        if (i === 0) {
          // the husk that was never there: right behind whoever took it
          if (String(data?.pid) === String(ctx.localId)) setTimeout(() => { if (!this._disposed) ctx.scare?.('whisper', { force: true }); }, 500);
          if (ctx.isHost) this._huskBehind(data?.p);
        }
        if (n === 3) this._say([['HALE', 'All three fuses. Get them into the reactor core: west of the observatory.', 4.5]], 1.2);
        else if (n === 1) this._say([['HALE', 'Fuse recovered. Something on the station just shifted its weight.', 4]], 1.4);
        if (ctx.isHost) ctx.checkpoint?.();
      } else if (type === 'meddoor') {
        if (!this._openMed(false)) return;
        if (ctx.isHost) ctx.checkpoint?.();
      } else if (type === 'install') {
        const i = data?.i | 0; if (i < 0 || i > 2) return;
        if (!this._install(i, false)) return;
        const n = this.ins.filter(Boolean).length;
        if (n === 3) this._say([['HALE', 'Fuses seated. Restart the core from the control console.', 4]], 0.6);
        if (ctx.isHost) ctx.checkpoint?.();
      } else if (type === 'restart') {
        if (this.fxDone.has('restart') || this.pw >= 2) return; this.fxDone.add('restart');
        if (this.pw === 0) { this.pw = 1; this.restartT = 0; } this._syncInteract();
        ctx.audio?.play?.('alarm', { volume: 1 }); ctx.audio?.play?.('metal_groan', { position: new THREE.Vector3(CORE.x, 5, CORE.z), volume: 1 });
        this.alarmLoop = this._loop('alarm_loop', new THREE.Vector3(CORE.x, 6, CORE.z), 0.7);
        ctx.strobe?.({ duration: 4.2, hz: 5, color: 0xff1a08, intensity: 0.55 });
        ctx.fx?.shake?.(0.6, 4.5); ctx.fx?.pulseGlitch?.(0.5, 1.5);
        this._say([['HALE', 'Core ignition. Stand clear. Something is waking up with it.', 4]], 0.3);
      } else if (type === 'power') {
        this._powerOn(false);
        if (this.fxDone.has('power')) return; this.fxDone.add('power');
        ctx.audio?.play?.('gate', { volume: 0.8 }); ctx.audio?.play?.('door', { position: new THREE.Vector3(BLAST_DOOR.x, 1.5, BLAST_DOOR.z), volume: 0.9, pitch: 0.6 });
        ctx.fx?.flash?.(0xcfe6ff, 0.35, 1.0);
        this._say([['HALE', 'Reactor online. Power to all sections. The hangar is unsealed.', 4.5], ['HALE', 'There is a warp skiff in there. Prime its fuel and lock navigation.', 4.5],
          ['HALE', 'And... I count more of them than before. They are not where we left them.', 4.5]], 1.5);
        if (ctx.isHost) ctx.checkpoint?.();
      } else if (type === 'console') {
        const i = data?.i | 0; if (i < 0 || i > 1) return;
        this._console(i, false);
        if (this.fxDone.has('con' + i)) return; this.fxDone.add('con' + i);
        const first = !this.fxDone.has('conv'); this.fxDone.add('conv');
        if (first) {
          // converge: hangar lights stutter, everyone jumps, more husks are suddenly here
          ctx.strobe?.({ duration: 1.8, hz: 9, color: 0xcfe6ff, intensity: 0.45 });
          const lp = ctx.getLocalPlayer?.();
          if (lp?.position && lp.position.x > 27) setTimeout(() => { if (!this._disposed) ctx.scare?.('blackout', { force: true, duration: 2.2 }); }, 1900);
          ctx.audio?.play?.('metal_groan', { volume: 1 }); ctx.audio?.play?.('screech', { position: new THREE.Vector3(29, 2, -36), volume: 0.7, pitch: 0.8 });
          if (ctx.isHost) this._converge();
          this._say([['HALE', i ? 'Navigation locked. Heading... the Maw. It will not accept any other.' : 'Fuel cells priming.', 4.2], ['HALE', 'Movement at the hangar door. Watch each other.', 3.5]], 0.6);
        } else this._say([['HALE', i ? 'Navigation locked. Heading: the Maw. It is the only course it will take.' : 'Fuel primed.', 4], ['HALE', 'Skiff ready. Get to the hatch.', 3]], 0.6);
        if (ctx.isHost) ctx.checkpoint?.();
      } else if (type === 'launch') {
        if (this.fxDone.has('launch')) return; this.fxDone.add('launch');
        if (!this.launched) { this.launched = true; this.launchT = 0; } this._syncInteract();
        ctx.audio?.play?.('rocket_launch', { volume: 1 }); ctx.audio?.play?.('alarm', { volume: 0.7 });
        this.skiffLoop = this._loop('warp_core', new THREE.Vector3(SKIFF.x, 2, SKIFF.z + 5), 0.9);
        ctx.strobe?.({ duration: 2.6, hz: 7, color: 0xffd2a0, intensity: 0.5 });
        ctx.fx?.shake?.(0.8, 6); ctx.fx?.pulseGlitch?.(0.6, 2);
        this._say([['HALE', 'Bay doors opening. Hold on to something.', 3.5], ['HALE', 'Into the dark, then.', 3]], 0.2);
      } else if (type === 'bat') {
        const i = data?.i | 0; if (i >= 0 && i < this.bats.length) this._takeBat(i, false);
      } else if (type === 'log') {
        const i = data?.i | 0; if (!LOGS[i] || this.t - this.logT[i] < 12) return;
        this.logT[i] = this.t; this._say(LOGS[i].lines, 0.3); ctx.audio?.play?.('radio', { volume: 0.6 });
      } else if (type === 'scare') {
        const k = String(data?.k || ''); if (this.fired.has(k)) return; this.fired.add(k);
        this._coScare(k);
      }
    } catch (e) { console.error('[L5] onEvent', type, e); }
  }
  _localNear(x, z, r) { const lp = this.ctx.getLocalPlayer?.(); return !!(lp?.position && Math.hypot(lp.position.x - x, lp.position.z - z) < r); }
  _coScare(k) {
    const ctx = this.ctx;
    if (k === 'labout') {
      ctx.audio?.play?.('static', { position: new THREE.Vector3(33, 2.5, -7), volume: 0.8 });
      if (this._localNear(33, -7, 22)) ctx.scare?.('blackout', { force: true, duration: 2.6 }); else ctx.scare?.('whisper');
    } else if (k === 'locker') {
      this.lockerT = 0;
      ctx.audio?.play?.('door', { position: new THREE.Vector3(LOCKER.x, 1.2, LOCKER.z), volume: 1, pitch: 1.3 });
      ctx.audio?.play?.('ice', { position: new THREE.Vector3(LOCKER.x, 1.2, LOCKER.z), volume: 1 });
      if (this._localNear(LOCKER.x, LOCKER.z + 1.5, 6)) setTimeout(() => { if (!this._disposed) ctx.scare?.('lunge', { style: 'husk', force: true }); }, 160);
    }
  }
  _huskBehind(p) {
    const h = this.creatures[0]; if (!h) return;
    const w = this.ctx.world; let px = FUSES[0].x + 1.5, pz = FUSES[0].z - 1.5, yaw = Math.PI;
    if (Array.isArray(p)) { px = +p[0] || px; pz = +p[1] || pz; yaw = +p[2] || 0; }
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let spot = null;
    for (const d of [2.4, 3.0, 1.9, 3.6]) for (const lat of [0, 0.8, -0.8, 1.5, -1.5]) {
      if (spot) break;
      const x = px - fx * d + fz * lat, z = pz - fz * d - fx * lat;
      if (!isWalk(toC(x), toR(z))) continue;
      let gy = 0; try { gy = w?.groundHeight?.(x, z, 2.2) ?? 0; } catch (e) { gy = 0; }
      if (Number.isFinite(gy) && Math.abs(gy) < 0.15) spot = [x, z];
    }
    if (!spot) spot = [-44.6, 5.2];
    h.position.set(spot[0], 0, spot[1]); h.vel?.set?.(0, 0, 0);
    h.yaw = Math.atan2(-(px - spot[0]), -(pz - spot[1]));
    h.poseIdx = 1; h.huntR = 0; try { h.setState?.('idle'); } catch (e) { /* */ }
    this.husk0At = this.t + 2.4;
    this.ctx.audio?.play?.('creak', { position: new THREE.Vector3(spot[0], 1.2, spot[1]), volume: 0.6, pitch: 1.8 });
  }
  _converge() {
    // two of the station husks are suddenly inside the hangar (only if nobody can see them go)
    const spots = [[30.4, -23.2], [49.6, -45.6]];
    let k = 0;
    for (const i of [4, 8, 1]) {
      const h = this.creatures[i]; if (!h || k >= spots.length) continue;
      let seen = false; try { for (const p of this.ctx.players.values()) if (h.seenBy?.(p)) { seen = true; break; } } catch (e) { /* */ }
      if (seen) continue;
      h.position.set(spots[k][0], 0, spots[k][1]); h.vel?.set?.(0, 0, 0); h.huskConv = true; h.l5range = 30; k++;
      try { h.setState?.('idle'); } catch (e) { /* */ }
    }
    for (const i of [6, 7]) { const h = this.creatures[i]; if (h) h.l5range = 30; }
  }
  onNoise(pos, loudness) { this.creatures.forEach((c, i) => { if (c && this._huskActive(i)) try { c.hearNoise?.(pos, loudness); } catch (e) { /* */ } }); }

  spawnPoints() { return [{ x: -3.2, y: 0, z: 32.5, yaw: 0 }, { x: 0, y: 0, z: 32.5, yaw: 0 }, { x: -3.2, y: 0, z: 30.2, yaw: 0 }, { x: 0, y: 0, z: 30.2, yaw: 0 }]; }
  autoplayTarget() { return null; }

  // ------------------------------------------------------------------ frame
  _setPowerVisuals(k) {
    this.U.uL5Pow.value = k;
    this.glowMat && (this.glowMat.uniforms.uPow.value = k);
    this.hemi.intensity = 0.08 + 0.22 * k; this.hemi.color.setRGB(0.35 + 0.25 * k, 0.48 + 0.25 * k, 0.6 + 0.2 * k);
    this.wallMat.emissive.setRGB(1 - 0.35 * k, 0.16 + 0.7 * k, 0.06 + 0.9 * k); this.wallMat.emissiveIntensity = 0.55 + 0.6 * k;
    this.fog.color.setRGB(0.016 + 0.02 * k, 0.024 + 0.026 * k, 0.04 + 0.03 * k); this.fog.density = 0.034 - 0.008 * k;
    if (this.M) this.M.screen.emissiveIntensity = 0.12 + 1.1 * k;
    if (this.signMat) this.signMat.emissiveIntensity = 0.1 + 0.9 * k;
    if (this.lensMat) this.lensMat.color.setRGB(1, 0.08, 0.03).multiplyScalar(3 * (1 - 0.8 * k) + 0.1);
    if (this.flShaftMat) this.flShaftMat.uniforms.uI.value = 0.22 * k;
    if (this.canopyMat) this.canopyMat.emissiveIntensity = 0.15 + 0.8 * k;
    if (this.coreMat) this.coreMat.emissive.setRGB(1 - 0.75 * k, 0.12 + 0.68 * k, 0.06 + 0.94 * k);
    if (this.slotMat) this.slotMat.emissive.setRGB(1 - 0.8 * k, 0.2 + 0.7 * k, 0.06 + 0.5 * k);
    this.hangarLight.intensity = 40 * k;
  }

  update(dt) {
    const ctx = this.ctx; if (!this.root) return;
    dt = Math.min(dt, 0.1); this.t += dt; const t = this.t;
    try {
      this.U.uL5T.value = t; this.maw.mat.uniforms.uT.value = t;
      if (ctx.camera) ctx.camera.getWorldPosition(this.maw.mesh.position);
      this._loopRetry(dt);
      // power ramp (stuttering on)
      const target = this.pw >= 2 ? 1 : 0;
      if (this.powK !== target) {
        this.powK = Math.max(0, Math.min(1, this.powK + Math.sign(target - this.powK) * dt / 2.2));
        const stut = this.powK < 1 && this.powK > 0 ? 0.55 + 0.45 * this._flick(0.3, 2.5) : 1;
        this._setPowerVisuals(this.powK * stut);
      }
      this.glowMat.uniforms.uFlick.value = this._reduce() ? 0 : 1;
      // fluorescent tubes
      const pk = this.U.uL5Pow.value;
      this.tubeMat.color.setRGB(0.05 + 2.4 * pk, 0.05 + 2.6 * pk, 0.06 + 2.9 * pk);
      const fl = this._flick(1.7, 2.2), emgFl = this._reduce() ? 0.3 : (this._flick(5.1, 1.3) < 1 ? 0.9 : 0.04);
      this.tubeFlMat.color.setRGB(0.05 + (2.4 * pk + 0.6 * (1 - pk) * emgFl) * fl, 0.05 + (2.6 * pk + 0.7 * (1 - pk) * emgFl) * fl, 0.06 + (2.9 * pk + 0.8 * (1 - pk) * emgFl) * fl);
      // reactor
      const spin = this.pw >= 2 ? 1.6 : this.pw === 1 ? 0.3 + this.restartT * 0.3 : 0.05;
      this.coreRings.forEach((r, i) => { r.rotation.z += dt * spin * (i % 2 ? -1 : 1); });
      this.coreMat.emissiveIntensity = this.pw >= 2 ? 2.2 + 0.4 * Math.sin(t * 3) : this.pw === 1 ? 0.5 + (1 + Math.sin(t * 5)) * 1.2 * Math.min(1, this.restartT / 4) : 0.25 + 0.15 * Math.sin(t * 1.3);
      this.reactorLight.color.setRGB(1 - 0.7 * pk, 0.16 + 0.64 * pk, 0.08 + 0.92 * pk);
      this.reactorLight.intensity = this.pw >= 2 ? 30 + 6 * Math.sin(t * 3) : this.pw === 1 ? 8 + 14 * (1 + Math.sin(t * 5)) : 6 + 2 * Math.sin(t * 1.3);
      this.slotMat.emissiveIntensity = 0.8 + 0.6 * Math.sin(t * 4);
      // observatory disk light breathes
      this.obsLight.intensity = 64 + 8 * Math.sin(t * 0.7) + 4 * Math.sin(t * 2.3);
      // doors
      if (this.medOpen && this.medDoorK < 1) { this.medDoorK = Math.min(1, this.medDoorK + dt * 0.6); this._layDoor(this.medDoor, this.medDoorK * this.medDoorK); if (this.medDoorK >= 1 && this.medIce) this.medIce.visible = false; }
      if (this.pw >= 2 && this.blastK < 1) { this.blastK = Math.min(1, this.blastK + dt * 0.45); this._layDoor(this.blastDoor, this.blastK); }
      // scare locker: door bursts open, the corpse topples out
      if (this.lockerT >= 0 && this.lockerT < 3) {
        this.lockerT += dt; const a = Math.min(1, this.lockerT / 0.18);
        this.lockerHinge.rotation.y = -a * 1.9 + Math.sin(this.lockerT * 18) * 0.06 * Math.max(0, 1 - this.lockerT);
        const f = Math.min(1, Math.max(0, (this.lockerT - 0.05) / 0.55)); this.corpse.rotation.x = f * f * 1.5; this.corpse.position.z = LOCKER.z + f * 0.25;
        if (f >= 1 && !this._thud) { this._thud = true; ctx.audio?.play?.('land', { position: this.corpse.position, volume: 1, pitch: 0.6 }); ctx.audio?.play?.('metal_groan', { position: this.corpse.position, volume: 0.6 }); ctx.fx?.burst?.(new THREE.Vector3(LOCKER.x, 0.3, LOCKER.z + 1.6), { count: 26, color: 0xd8ecff, speed: 2.4, life: 0.9, size: 0.05 }); }
      }
      // mirror: the face appears behind you in the glass
      this._mirrorTick(dt);
      // launch sequence
      if (this.launchT >= 0) this._launchTick(dt);
      // clocks
      this.clockT -= dt; if (this.clockT <= 0) { this.clockT = 0.5; this._drawClocks(); }
      // roaming lights + fluorescent hum
      this.lightT -= dt; if (this.lightT <= 0) { this.lightT = 0.25; this._pickLights(); }
      this._roamTick(dt);
      // log LEDs, fuses bob
      this.recLed.emissiveIntensity = Math.sin(t * 5) > 0 ? 2.5 : 0.2;
      this.fuseObjs?.forEach((g, i) => { if (g.visible) { g.rotation.y += dt * 1.2; g.position.y = FUSES[i].y + 0.12 + Math.sin(t * 2 + i) * 0.03; } });
      this.batObjs?.forEach((g, i) => { if (g.visible) { g.rotation.y += dt * 1.4; g.position.y = BATTERIES[i].y + Math.sin(t * 2 + i) * 0.05; } });
      if (this.motes) { this.motes.position.y = -((t * 0.12) % 1.5) + 0.75; this.motes.position.x = Math.sin(t * 0.1) * 0.6; }
      // the thing in the vents (local, cosmetic)
      this._ventTick(dt);
      this._ambient(dt);
    } catch (e) { if (!this._warned) { this._warned = true; console.error('[L5] update visuals', e); } }

    // creatures (host: activation gates the hunt radius)
    for (let i = 0; i < this.creatures.length; i++) {
      const c = this.creatures[i]; if (!c) continue;
      try { if (ctx.isHost) c.huntR = this._huskActive(i) || c.huskConv ? (c.l5range || 12) : 0; c.update?.(dt); } catch (e) { if (!this._cw) { this._cw = true; console.error('[L5] creature update', e); } }
    }

    try {
      if (ctx.isHost) {
        this.netT -= dt;
        if (this.netT <= 0 && ctx.players) { this.netT = 0.2; for (const p of ctx.players.values()) if (p && !p.downed && p.noise > 0.3 && p.position) this.onNoise(p.position, p.noise); }
        if (this.pw === 1) { this.restartT += dt; if (this.restartT >= 6.5 && !this._powSent) { this._powSent = true; ctx.levelEvent?.('power', {}); } }
        if (this.launched && !this.completed && this.launchT >= 7.5) { this.completed = true; ctx.completeLevel?.(); }
      } else if (this.pw === 1) this.restartT += dt;
      // tension
      this.tenT -= dt;
      if (this.tenT <= 0) {
        this.tenT = 0.25; const lp = ctx.getLocalPlayer?.(); let ten = 0;
        if (lp?.position) this.creatures.forEach((c, i) => {
          if (!c?.position) return;
          const w = c.state === 'chase' ? 1 : (this._huskActive(i) ? 0.3 : 0.1);
          const v = w * Math.max(0, 1 - c.position.distanceTo(lp.position) / 20); if (v > ten) ten = v;
        });
        ctx.audio?.setTension?.(Math.min(1, ten + (this.pw === 1 ? 0.4 : 0) + (this.launched ? 0.3 : 0)));
      }
      const obj = this._objective();
      if (obj !== this.lastObj) { this.lastObj = obj; ctx.ui?.setObjective?.(obj); }
      if (this.subT > 0) this.subT -= dt;
      else if (this.subQ.length) { const [who, text, sec] = this.subQ.shift(); ctx.ui?.subtitle?.(who, text, sec); ctx.audio?.speak?.(sec * 0.7); this.subT = sec + 0.35; }
    } catch (e) { if (!this._lw) { this._lw = true; console.error('[L5] update logic', e); } }
  }
  _reduce() { return !!this.ctx.settings?.reduceFlashing; }
  // slow (<= ~2.5 Hz) deterministic on/off pattern; always on with Reduce flashing
  _flick(ph, rate = 2.5) { if (this._reduce()) return 1; const x = Math.sin(Math.floor(this.t * rate + ph) * 91.7 + ph) * 43758.5; return (x - Math.floor(x)) < 0.45 ? 0.15 : 1; }
  _objective() {
    if (this.launched) return 'Hold on.';
    const nf = this.fuses.filter(Boolean).length, ni = this.ins.filter(Boolean).length;
    if (ni < 3) {
      if (nf < 3) return `Find the reactor fuses (${nf}/3) — quarters · lab · medbay`;
      return `Install the fuses in the reactor core (${ni}/3)`;
    }
    if (this.pw === 0) return 'Restart the reactor from its console';
    if (this.pw === 1) return 'Reactor restarting…';
    if (!this.cons.every(Boolean)) return `Prep the warp skiff in the hangar — fuel ${this.cons[0] ? '✓' : '·'}  navigation ${this.cons[1] ? '✓' : '·'}`;
    return 'Launch the skiff (hold E at the hatch)';
  }
  _loopRetry(dt) { this.loopRetryT -= dt; if (this.loopRetryT > 0) return; this.loopRetryT = 2; for (const r of this.loopRecs) if (!r.h && !r.stopped) this._tryLoop(r); }

  _pickLights() {
    const cam = this.ctx.camera?.position; if (!cam) return;
    const list = this.pw >= 2 ? this.anchorsPow : this.anchorsEmg; if (!list || !list.length) return;
    let b0 = -1, b1 = -1, d0 = 1e9, d1 = 1e9;
    for (let i = 0; i < list.length; i++) {
      const p = list[i], d = (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2 + (p.y - cam.y) ** 2 * 0.5;
      if (d < d0) { d1 = d0; b1 = b0; d0 = d; b0 = i; } else if (d < d1) { d1 = d; b1 = i; }
    }
    const want = [b0, b1];
    // keep a light on its anchor if that anchor is still wanted (no popping)
    for (const L of this.roam) { const j = want.indexOf(L.a); if (j >= 0) { want[j] = -2; L.want = L.a; } else L.want = -1; }
    for (const L of this.roam) if (L.want === -1) { const j = want.findIndex((v) => v >= 0); if (j >= 0) { L.want = want[j]; want[j] = -2; } }
    // fluorescent hum follows the nearest live fixture
    if (this.pw >= 2 && b0 >= 0) { this.fluLoop?.setPosition?.(list[b0]); this.fluLoop?.setVolume?.(0.35); }
    let hb = 0, hd = 1e9; this.heaterPos.forEach((h, i) => { const d = h.g.distanceToSquared(cam); if (d < hd) { hd = d; hb = i; } });
    this.heatLoop?.setPosition?.(this.heaterPos[hb].g);
  }
  _roamTick(dt) {
    const pow = this.pw >= 2, list = pow ? this.anchorsPow : this.anchorsEmg;
    for (const L of this.roam) {
      if (L.want !== L.a) { L.k -= dt * 8; if (L.k <= 0) { L.k = 0; L.a = L.want; if (L.a >= 0 && list[L.a]) L.l.position.copy(list[L.a]); } }
      else L.k = Math.min(1, L.k + dt * 3);
      const p = L.a >= 0 ? list[L.a] : null;
      let base = 0;
      if (p) {
        if (pow) { L.l.color.setRGB(0.8, 0.9, 1.0); L.l.distance = p.tall ? 18 : 11; base = p.tall ? 30 : 9; if (p.flick) base *= this._flick(p.ph, 2.2) < 1 ? 0.3 : 1; }
        else { L.l.color.setRGB(1, 0.09, 0.04); L.l.distance = 9; base = 2.2 + 5.5 * Math.pow(Math.max(0, Math.sin(this.t * 1.6 + (p.x + p.z) * 0.3 * 1.0)), 10); }
      }
      L.l.intensity = base * L.k * (pow ? this.powK : 1);
    }
  }
  _drawClocks() {
    const t = this.t, pad = (n) => String(Math.floor(Math.abs(n)) % 60).padStart(2, '0');
    const hms = (s) => { s = ((s % 86400) + 86400) % 86400; return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${pad(s / 60)}:${pad(s)}`; };
    const V = this.clockVals, p = this.pw >= 2;
    V[0].time = hms(41000 + t * 60); V[0].date = '14.03.2063';
    V[1].time = hms(11864 + Math.sin(t * 0.8) * 3); V[1].date = '02.11.2071'; V[1].glitch = true;
    V[2].time = hms(70000 - t * 1); V[2].date = '19.06.2098';
    V[3].time = hms(3600 * 7 + t); V[3].date = '30.08.2114';
    V[4].time = hms(t * 600); V[4].date = `01.01.${2063 + Math.floor(t * 0.4) % 90}`; V[4].glitch = true;
    V[5].time = hms(5000 + t * 0.02); V[5].date = '31.12.2131';
    V[6].time = p ? hms((t % 86400)) : (Math.floor(t * 2) % 2 ? '--:--:--' : '88:88:88'); V[6].date = p ? 'ONLINE' : 'NO SYNC';
    V[7].time = p ? hms(t * 3) : '00:00:00'; V[7].date = '?? . ?? . ????';
    try { drawClocks(this.clockCv, V, t); this.clockTex.needsUpdate = true; } catch (e) { /* */ }
  }
  _mirrorTick(dt) {
    const lp = this.ctx.getLocalPlayer?.();
    if (this.mirrorT < 0 && lp?.position && !this.fired.has('mirror_local')) {
      const dx = MIRROR.x - lp.position.x, dz = MIRROR.z - lp.position.z, d = Math.hypot(dx, dz);
      if (d < 2.8) {
        const yaw = lp.yaw || 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
        if ((fx * dx + fz * dz) / d > 0.82) { this.fired.add('mirror_local'); this.mirrorT = 0; this.ctx.audio?.play?.('rwhisper', { position: new THREE.Vector3(MIRROR.x, 1.6, MIRROR.z), volume: 0.6 }); }
      }
    }
    if (this.mirrorT >= 0 && this.mirrorT < 2) {
      this.mirrorT += dt; const m = this.mirrorFaceMat;
      if (m) m.opacity = this.mirrorT < 0.9 ? Math.min(0.85, this.mirrorT * 1.6) : 0;
      if (this.mirrorT >= 0.9 && !this._mirrorBoo) { this._mirrorBoo = true; this.ctx.scare?.('face', { variant: 'frost', force: true }); }
    }
  }
  _launchTick(dt) {
    this.launchT += dt; const k = this.launchT;
    const open = Math.min(1, Math.max(0, (k - 0.8) / 4)), e = open * open * (3 - 2 * open);
    for (const b of this.bay) b.m.position.x = b.x0 + b.s * e * 9.2;
    this.bayStripe.visible = e < 0.05;
    this.forceMat.opacity = 0.18 * Math.min(1, e * 3) * (0.8 + 0.2 * Math.sin(k * 20));
    const eng = Math.min(1, k / 3);
    this.engMat.opacity = eng * (0.85 + 0.15 * Math.sin(k * 11));
    for (const p of this.plumes) p.scale.set(1 + eng * 0.3, 1 + eng * 0.3, 0.01 + eng * (1.2 + Math.random() * 0.3));
    this.maw.mat.uniforms.uWarp.value = Math.max(0, (k - 3) / 4) * 0.6;
    if (k > 3.2) { const lift = Math.min(1.8, (k - 3.2) * 0.8); this.skiff.position.y = lift; this.skiff.rotation.x = -Math.min(0.06, (k - 3.2) * 0.03); }
    if (k > 5.6 && !this._fadeOut) { this._fadeOut = true; try { this.ctx.ui?.fade?.(true, 1.6); } catch (e) { /* */ } this.ctx.fx?.flash?.(0xffffff, 0.6, 1.6); this.ctx.audio?.play?.('warp', { volume: 1 }); }
  }
  _ventTick(dt) {
    this.ventOn -= dt; if (this.ventOn > 0 || !this.ventLoop) return;
    const tgt = this.ventPath[this.ventI];
    const d = this.ventP.distanceTo(tgt);
    if (d < 0.3) { this.ventI = (this.ventI + 1) % this.ventPath.length; if (Math.random() < 0.25) this.ctx.audio?.play?.('click', { position: this.ventP, volume: 0.5, pitch: 0.6 }); }
    else this.ventP.addScaledVector(this._v.subVectors(tgt, this.ventP).normalize(), Math.min(d, dt * 2.2));
    this.ventLoop.setPosition(this.ventP);
    this.ventLoop.setVolume(this.pw === 1 ? 0 : 0.22);
  }
  _ambient(dt) {
    this.ambT -= dt; if (this.ambT > 0) return;
    this.ambT = 7 + Math.random() * 12;
    const lp = this.ctx.getLocalPlayer?.(); if (!lp?.position) return;
    const a = Math.random() * 6.283, r = 5 + Math.random() * 9, x = lp.position.x + Math.cos(a) * r, z = lp.position.z + Math.sin(a) * r;
    const names = ['drip', 'creak', 'metal_groan', 'tick', 'ice', 'drip'];
    this.ctx.audio?.play?.(names[(Math.random() * names.length) | 0], { position: new THREE.Vector3(x, 1.5 + Math.random() * 1.5, z), volume: 0.35 + Math.random() * 0.35, pitch: 0.7 + Math.random() * 0.5 });
  }

  // ------------------------------------------------------------------ net + save
  getState() {
    return {
      f: this.fuses.slice(), md: this.medOpen ? 1 : 0, i: this.ins.slice(), pw: this.pw, c: this.cons.slice(), ln: this.launched ? 1 : 0, b: this.bats.slice(),
      h0: this.husk0At >= 0 ? 1 : 0,
      cr: this.creatures.map((c) => { try { return c?.getNetState?.() ?? null; } catch (e) { return null; } }),
    };
  }
  applyState(s) {
    if (!s) return;
    try {
      if (Array.isArray(s.f)) s.f.forEach((v, i) => { if (v && !this.fuses[i]) this._takeFuse(i, true); });
      if (s.md && !this.medOpen) this._openMed(false);
      if (Array.isArray(s.i)) s.i.forEach((v, i) => { if (v && !this.ins[i]) this._install(i, true); });
      if (s.pw === 1 && this.pw === 0) { this.pw = 1; this.restartT = 0; this._syncInteract(); }
      if (s.pw >= 2 && this.pw < 2) this._powerOn(false);
      if (Array.isArray(s.c)) s.c.forEach((v, i) => { if (v && !this.cons[i]) this._console(i, true); });
      if (s.ln && !this.launched) { this.launched = true; this.launchT = 0; this._syncInteract(); }
      if (Array.isArray(s.b)) s.b.forEach((v, i) => { if (v && !this.bats[i]) this._takeBat(i, true); });
      if (Array.isArray(s.cr)) s.cr.forEach((cs, i) => { const c = this.creatures[i]; if (c && cs != null) { try { c.setNetState?.(cs); } catch (e) { /* */ } } });
    } catch (e) { console.error('[L5] applyState', e); }
  }
  getSaveData() { return { f: this.fuses.slice(), md: this.medOpen ? 1 : 0, ins: this.ins.slice(), pw: this.pw >= 2 ? 2 : 0, c: this.cons.slice(), b: this.bats.slice() }; }

  dispose() {
    this._disposed = true;
    for (const rm of this.trigs) { try { rm(); } catch (e) { /* */ } } this.trigs.length = 0;
    for (const l of this.loops) { try { l?.stop?.(0.5); } catch (e) { /* */ } }
    this.loops.length = 0; this.loopRecs.length = 0;
    for (const c of this.creatures) { try { c?.dispose?.(); } catch (e) { /* */ } }
    this.creatures.length = 0;
    try { this.ctx.fx?.setGrade?.({ saturation: 1, exposure: 1, tint: [1, 1, 1] }); this.ctx.audio?.setTension?.(0); this.ctx.setOxygenDrain?.(0); } catch (e) { /* */ }
    try { if (this.ctx.scene && this.ctx.scene.fog === this.fog) this.ctx.scene.fog = null; } catch (e) { /* */ }
    if (this.root) { this.root.parent?.remove(this.root); try { this.root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); } catch (e) { /* */ } }
    for (const d of this.disp) { try { d?.dispose?.(); } catch (e) { /* */ } }
    this.disp.length = 0; this.root = null;
  }
}
