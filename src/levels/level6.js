// CHAPTER VI — MIRROR  (owner: L6)
// The PERIHELION, the crew's own ship: clean white/grey human interior gone uncanny. Two copies of the ship are built
// side by side: the REAL ship (x around 0) and an X-mirrored, colour-inverted copy (group scaled -1 in X around MOFF).
// "Mirror doors" (M cells) teleport the local player between copies. Flow:
//   P1 restore power (hangar control room)  ->  P2 recover 4 data cores (quarters, mirror medbay, engineering, mirror
//   observation dome; each plays a log)  ->  P3 upload the cores on the bridge (blackout) and set course for Earth
//   (hold E 5s) while the doppelgangers swarm -> completeLevel.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { wallTextures, floorTextures, ceilTextures, dotTexture, scrawl, label, sheetTexture, screenTexture } from './l6/tex.js';
import { makeSky, makeShaftMaterial, makeMirrorDoorMaterial, mergeGeos } from './l6/shaders.js';

const CELL = 4, WALL_H = 3.6, HANG_H = 9, BRIDGE_H = 4.6, MOFF = 400;
// '#' wall 'W' window '.' corridor  b bridge  o observation dome  e engineering  s mess  q quarters  r washroom
// m medbay  h hangar  c control room  l lockers  '1'-'5' gated doors  'M' mirror door
const MAP = [
  '#########WWWWWWWWW#########', // 0
  '########WbbbbbbbbbW########', // 1
  '########WbbbbbbbbbW########', // 2
  '#########bbbbbbbbb#########', // 3
  '#############5####WWWWWW###', // 4
  '#############.####ooooooW##', // 5
  '###eeeee#####.####ooooooW##', // 6
  '###eeeee#####....4ooooooM##', // 7
  '###eeeee3.....####ooooooW##', // 8
  '###eeeee#####.####ooooooW##', // 9
  '###eeeee#####..ss#WWWWWW###', // 10
  '#############.#ss##########', // 11
  '###qqqqqq####.####mmmmmm###', // 12
  '##Mqqqqqq........2mmmmmmM##', // 13
  '###qqqqqq####.####mmmmmm###', // 14
  '#####rr######.####mmmmmm###', // 15
  '#####rr######1#############', // 16
  '#########hhhhhhhhh#########', // 17
  '###ccc###hhhhhhhhh#lll#####', // 18
  '###ccc...hhhhhhhhh.lll#####', // 19
  '###ccc###hhhhhhhhh#########', // 20
  '#########hhhhhhhhh#########', // 21
  '#########WWWWWWWWW#########', // 22
];
const H = MAP.length, W = MAP[0].length, OX = 13, OZ = 19;
const ch = (c, r) => (r < 0 || r >= H || c < 0 || c >= W) ? '#' : (MAP[r][c] || '#');
const solidK = (k) => k === '#' || k === 'W';
const isWalk = (c, r) => !solidK(ch(c, r));
const lx = (c) => (c - OX) * CELL, lz = (r) => (r - OZ) * CELL;
const toWX = (x, side) => (side ? MOFF - x : x);
const cellH = (c, r) => { const k = ch(c, r); return k === 'h' ? HANG_H : k === 'b' ? BRIDGE_H : WALL_H; };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const SECT = ['crew quarters', 'medbay', 'engineering', 'observation dome'];
// data cores: cell of the wall bank, wall direction (bank sits against that neighbour), which copy holds the real core
const CORES = [
  { c: 8, r: 14, d: [0, 1], side: 0 },
  { c: 23, r: 15, d: [1, 0], side: 1 },
  { c: 3, r: 8, d: [-1, 0], side: 0 },
  { c: 22, r: 9, d: [0, 1], side: 1 },
];
const MIRRORS = [{ c: 2, r: 13, in: [1, 0] }, { c: 24, r: 13, in: [-1, 0] }, { c: 24, r: 7, in: [-1, 0] }];
const DOOR_CELLS = { 1: [13, 16], 2: [17, 13], 3: [8, 8], 4: [17, 7], 5: [13, 4] };
const GRADE_REAL = { saturation: 0.86, exposure: 1.0, tint: [0.93, 0.99, 1.08] };
const GRADE_MIR = { saturation: 0.3, exposure: 1.12, tint: [1.22, 0.86, 0.82] };
const PAL = [
  { panel: 0x5c626a, dark: 0x22262c, emi: 0x3aa0ff, bar: [1.5, 1.7, 2.0], glass: 0x9fc8e0, fog: 0x04070b, dens: 0.034, sky: 0x8aa0c0, gnd: 0x0c0e12, hemi: 0.16 },
  { panel: 0x23252a, dark: 0xb4b8be, emi: 0xff3a22, bar: [2.1, 0.45, 0.3], glass: 0xe0a0a0, fog: 0x5c6066, dens: 0.05, sky: 0xc04030, gnd: 0x101010, hemi: 0.22 },
];

const L = (who, text, sec) => [who, text, sec];
const INTRO = [
  L('HALE', 'Welcome home, crew. Welcome home. Welcome h— welcome home.', 5),
  L('HALE', 'Ship status: nominal. Crew status: ...nominal.', 4),
  L('HALE', 'Main power is offline. It can be restored from the hangar control room, west side.', 5.5),
];
const AFTER_POWER = [
  L('HALE', 'Power restored. Lighting sequence... reversed. That is not how I built it.', 5),
  L('HALE', 'Someone has removed my memory. Four data cores, four sections. Please bring them back to me.', 6),
];
const CORE_LOGS = [
  [L('FLIGHT RECORDER · 2091', 'Perihelion to Control. The Lantern signal is right on top of us. Seven AU and— wait.', 5.5),
    L('CONTROL · DR. OKAFOR', 'Perihelion, we are reading mass where there is nothing. Pull back. Pull back now.', 5.5),
    L('HALE (RECORDED)', 'Object unfolding, bearing zero-one-zero. Main power lost. Beam contact on all decks.', 5.5),
    L('FLIGHT RECORDER · 2091', '...it is so bright... I can see through my hands—', 4.5),
    L('HALE', 'End of recording. I do not remember recording this. The next core is in the medbay.', 5)],
  [L('HALE', 'Crew manifest. VEGA: deceased. ORION: deceased. LYRA: deceased. ATLAS: deceased.', 6),
    L('HALE', 'Correction. Crew manifest: present. Present. Pres— pres— present.', 5),
    L('HALE', 'I hold two manifests and both of them are true. Engineering is open. Please do not look under the sheets.', 6)],
  [L('HALE', 'I was there when the beam touched you. I watched it take you apart. Cell by cell.', 6),
    L('HALE', 'Then it put you back together. Not all of you. Not in the right order.', 5),
    L('HALE', 'You did not survive the beam. Whatever walked out of it remembers being you.', 6),
    L('HALE', 'The last core is in the observation dome. Do not trust the stars.', 4.5)],
  [L('HALE', 'The stars outside are wrong because they are not stars. They are the inside of it.', 6),
    L('HALE', 'We never left. Forty-one years in the beam. I kept the ship clean for you.', 5.5),
    L('HALE', 'Bring my memory to the bridge. Set a course for Earth. I would like to go home too.', 6)],
];
const SIDE_LOGS = [
  { c: 21, r: 19, side: 0, prompt: 'Play maintenance log', lines: [L('HALE · MAINTENANCE', 'Day nine thousand and something. The crew walk the halls at night. I do not have a crew.', 6), L('HALE · MAINTENANCE', 'I repainted the walls white. By morning they had written on them again.', 5)] },
  { c: 16, r: 11, side: 0, prompt: 'Play personal log', lines: [L('VEGA · PERSONAL', 'Somebody ate at my seat again. Same tray. Same fork. Still warm.', 5.5), L('VEGA · PERSONAL', 'ATLAS says I talk in my sleep. I have not slept since the beam.', 5)] },
  { c: 18, r: 15, side: 0, prompt: 'Read auto-doc report', lines: [L('MEDBAY · AUTO-DOC', 'Four remains recovered from the beam field. Dental records match the duty roster.', 6), L('MEDBAY · AUTO-DOC', 'Identities: VEGA. ORION. LYRA. ATLAS. Time of death: the day you arrived.', 6)] },
  { c: 3, r: 14, side: 1, prompt: 'Play scratched log', lines: [L('ORION · ??', 'If you can hear this, you are the copy. Or I am. The mirror never tells you which side you are on.', 6.5), L('ORION · ??', 'They wear our colours. They learned our walk. Do not let them stand behind you.', 5.5)] },
];
const FINALE_T = 16;
const CORE_OBJ = ['Recover the data cores (0/4): crew quarters, west', 'Recover the data cores (1/4): medbay — step through the mirror',
  'Recover the data cores (2/4): engineering', 'Recover the data cores (3/4): observation dome — step through the mirror'];

export default class Level6 {
  static id = 'l6'; static title = 'CHAPTER VI'; static subtitle = 'MIRROR';

  constructor(ctx) {
    this.ctx = ctx; this.t = 0;
    this.breaker = false; this.cores = [false, false, false, false]; this.uploaded = false; this.course = false; this.courseT = 0;
    this.sat = [false, false, false, false]; this.intercomDone = false; this.completed = false;
    this.creatures = []; this.loops = []; this.loopRecs = []; this.loopRetryT = 2; this.disp = []; this.timers = []; this.trigs = [];
    this.subQ = []; this.subT = 0; this.lastObj = null; this.logT = {}; this.netT = 0; this.tenT = 0;
    this.side = 0; this.mirrorCd = 0; this.mirrorSeen = false; this.power = 0; this.powerT = -99; this.barT = 0;
    this.wrong = 0.15; this.mirFig = null; this.figT = -1;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._v = new THREE.Vector3(); this._c = new THREE.Color();
    this.createCreature = null; this.S = [null, null];
  }

  // ------------------------------------------------------------------ build
  async build(save) {
    const ctx = this.ctx;
    ctx.setOxygenDrain?.(0); ctx.footstepSound = 'footstep_metal'; ctx.setGravity?.(-18);
    try { const m = await import('../creatures/creatures.js'); this.createCreature = m.createCreature || null; } catch (e) { console.warn('[L6] creatures unavailable', e); }
    try { const m = await import('three/addons/objects/Reflector.js'); this.Reflector = m.Reflector || null; } catch (e) { this.Reflector = null; }
    if (this._disposed) return;
    this.low = ctx.quality === 'low';
    this.R = mulberry32(0x6D1EE0A5);
    this.root = new THREE.Group(); this.root.name = 'L6'; ctx.scene.add(this.root);
    const steps = ['_buildTextures', '_buildEnv', '_buildSides', '_buildColliders', '_buildInteractables', '_buildSpecs', '_buildTriggers'];
    for (const s of steps) { try { this[s](); } catch (e) { console.error('[L6] build step failed', s, e); } }
    let sv = save && typeof save === 'object' ? (save.levelSave && typeof save.levelSave === 'object' ? save.levelSave : save) : null;
    try { const qs = new URLSearchParams(location.search), q = qs.has('test') ? qs.get('l6prog') : null; if (!sv && q != null) { const n = +q; sv = { br: n >= 0, co: [0, 1, 2, 3].map((i) => n > i), up: n >= 5 }; } } catch (e) { /* */ }
    if (sv) {
      if (sv.br) this._setBreaker(true);
      if (Array.isArray(sv.co)) sv.co.forEach((v, i) => { if (v) this._takeCore(i, true); });
      if (sv.up) this._upload(true);
      if (sv.cs) this._startCourse(true);
    }
    this._syncCreatures();
    this._applySide(0, true);
    ctx.audio?.ambience?.('l6');
    if (ctx.scareDirector) { ctx.scareDirector.enabled = true; ctx.scareDirector.minGap = 70; ctx.scareDirector.maxGap = 150; }
    this.subT = 3.5;
    const n = this._nCores();
    if (!this.breaker) this._queue(INTRO);
    else if (n < 4) this._queue([L('HALE', `Welcome back. ${n} of 4 data cores restored.`, 4)]);
    else this._queue([L('HALE', 'All cores recovered. The bridge is waiting.', 4)]);
  }

  _buildTextures() {
    const R = this.R;
    const w = wallTextures(R), f = floorTextures(R), c = ceilTextures();
    this.tWall = w.map; this.tWallE = w.emi; this.tFloor = f.map; this.tFloorR = f.rough; this.tCeil = c.map; this.tCeilE = c.emi;
    this.tDot = dotTexture(); this.tSheet = sheetTexture(R); this.tScreen = screenTexture(R); this.tScreenR = screenTexture(R, '#ff5a40');
    this.disp.push(this.tWall, this.tWallE, this.tFloor, this.tFloorR, this.tCeil, this.tCeilE, this.tDot, this.tSheet, this.tScreen, this.tScreenR);
  }
  _mat(m) { this.disp.push(m); return m; }
  _geo(g) { this.disp.push(g); return g; }

  _buildEnv() {
    const ctx = this.ctx;
    this.fog = new THREE.FogExp2(PAL[0].fog, PAL[0].dens); ctx.scene.fog = this.fog; ctx.scene.background = this.fog.color;
    this.hemi = new THREE.HemisphereLight(PAL[0].sky, PAL[0].gnd, PAL[0].hemi); this.root.add(this.hemi);
    const sky = makeSky(150); this.sky = sky; this.disp.push(sky.mat, sky.geo); this.root.add(sky.mesh);
    // dynamic lights (<= 5 + hemi): hangar work light, engineering reactor, bridge screens, next-core beacon, finale alarm
    this.lHangar = new THREE.PointLight(0xcfe4ff, 0, 26, 2); this.lHangar.position.set(0, 7.5, 0); this.root.add(this.lHangar);
    this.lEng = new THREE.PointLight(0x40c8ff, 14, 16, 2); this.lEng.position.set(lx(5), 2.4, lz(8)); this.root.add(this.lEng);
    this.lBridge = new THREE.PointLight(0x5ab0ff, 10, 18, 2); this.lBridge.position.set(0, 2.2, lz(1)); this.root.add(this.lBridge);
    this.lCore = new THREE.PointLight(0x5fe8ff, 8, 7, 2); this.root.add(this.lCore);
    this.lAlarm = new THREE.PointLight(0xff2010, 0, 22, 2); this.lAlarm.position.set(0, 3.8, lz(2)); this.root.add(this.lAlarm);
  }

  // ---------------------------------------------------------------- the two ships
  _buildSides() {
    // shared geometries
    const G = this.G = {
      wall: this._geo(new THREE.BoxGeometry(CELL, 1, CELL).translate(0, 0.5, 0)),
      floor: this._geo(new THREE.PlaneGeometry(CELL, CELL).rotateX(-Math.PI / 2)),
      ceil: this._geo(new THREE.PlaneGeometry(CELL, CELL).rotateX(Math.PI / 2)),
      bar: this._geo(new THREE.BoxGeometry(0.24, 0.06, 2.8)),
      box: this._geo(new THREE.BoxGeometry(1, 1, 1)),
      cyl: this._geo(new THREE.CylinderGeometry(0.5, 0.5, 1, 16)),
      plane: this._geo(new THREE.PlaneGeometry(1, 1)),
    };
    // corridor rib frames (two posts + beam), merged
    const p1 = new THREE.BoxGeometry(0.26, WALL_H, 0.34).translate(1.84, WALL_H / 2, 0), p2 = new THREE.BoxGeometry(0.26, WALL_H, 0.34).translate(-1.84, WALL_H / 2, 0);
    const bm = new THREE.BoxGeometry(3.9, 0.3, 0.34).translate(0, WALL_H - 0.15, 0);
    const k1 = new THREE.BoxGeometry(0.5, 0.5, 0.34).rotateZ(Math.PI / 4).translate(1.62, WALL_H - 0.36, 0), k2 = k1.clone().translate(-3.24, 0, 0);
    G.rib = this._geo(mergeGeos([p1, p2, bm, k1, k2])); [p1, p2, bm, k1, k2].forEach((g) => g.dispose());
    // light shaft cone (open, uv.y = 1 at top)
    G.shaft = this._geo(new THREE.CylinderGeometry(0.45, 2.3, 1, 20, 1, true).translate(0, -0.5, 0));
    this.S = [this._buildSide(0), this._buildSide(1)];
  }

  _sideMats(side) {
    const P = PAL[side], m = {};
    m.wall = this._mat(new THREE.MeshStandardMaterial({ map: this.tWall, color: P.panel, emissiveMap: this.tWallE, emissive: new THREE.Color(P.emi), emissiveIntensity: side ? 0.9 : 0.2, roughness: 0.55, metalness: 0.2, bumpMap: this.tWall, bumpScale: 1.2 }));
    m.upper = this._mat(new THREE.MeshStandardMaterial({ map: this.tCeil, color: side ? 0x1a1b1e : 0x7a8088, roughness: 0.6, metalness: 0.4 }));
    m.floor = this._mat(new THREE.MeshStandardMaterial({ map: this.tFloor, color: side ? 0x3a3a3c : 0x9a9a9a, roughnessMap: this.tFloorR, roughness: 1, metalness: 0.55, bumpMap: this.tFloor, bumpScale: 0.8 }));
    m.ceil = this._mat(new THREE.MeshStandardMaterial({ map: this.tCeil, color: side ? 0x202124 : 0x9aa0a8, emissiveMap: this.tCeilE, emissive: new THREE.Color(P.emi), emissiveIntensity: side ? 0.7 : 0.0, roughness: 0.7 }));
    m.rib = this._mat(new THREE.MeshStandardMaterial({ color: P.dark, roughness: 0.35, metalness: 0.7 }));
    m.hull = this._mat(new THREE.MeshStandardMaterial({ color: side ? P.panel : 0x50565e, roughness: 0.62, metalness: 0.15 }));
    m.dark = this._mat(new THREE.MeshStandardMaterial({ color: P.dark, roughness: 0.5, metalness: 0.6 }));
    m.bar = this._mat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    // unlit DARK tint: the sky is ~0.01 linear, so any pale glass colour (even at 5%) lifted the panes into grey haze
    // that hid the stars; a dark tint only dims what is behind it, and the mullions sell the glass.
    m.glass = this._mat(new THREE.MeshBasicMaterial({ color: side ? 0x1c0a08 : 0x060c14, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
    m.door = this._mat(new THREE.MeshStandardMaterial({ map: this.tWall, color: side ? 0x2c2e33 : 0x7c828c, emissiveMap: this.tWallE, emissive: new THREE.Color(P.emi), emissiveIntensity: 0.5, roughness: 0.4, metalness: 0.5 }));
    m.screen = this._mat(new THREE.MeshBasicMaterial({ map: side ? this.tScreenR : this.tScreen, color: 0xffffff }));
    m.glow = this._mat(new THREE.MeshStandardMaterial({ color: 0x050505, emissive: new THREE.Color(side ? 0xff4030 : 0x5fe8ff), emissiveIntensity: 2.5 }));
    m.red = this._mat(new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0xff1a10, emissiveIntensity: 2 }));
    m.sheet = this._mat(new THREE.MeshStandardMaterial({ map: this.tSheet, color: side ? 0x55504a : 0x8a8680, roughness: 0.9, side: THREE.DoubleSide }));
    m.dust = this._mat(new THREE.PointsMaterial({ map: this.tDot, color: side ? 0x402020 : 0xa8c4e0, size: 0.06, transparent: true, opacity: side ? 0.7 : 0.55, depthWrite: false, blending: side ? THREE.NormalBlending : THREE.AdditiveBlending }));
    m.shaft = this._mat(makeShaftMaterial(side ? 0xff5040 : 0xbfdcff, side ? 0.1 : 0.14));
    m.mdoor = this._mat(makeMirrorDoorMaterial(side ? 0xff4a30 : 0x6fc8ff));
    return m;
  }

  _inst(G, geo, mat, list, fn) {
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((it, i) => { fn(it, this._m); mesh.setMatrixAt(i, this._m); });
    mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere?.(); mesh.computeBoundingBox?.();
    G.add(mesh); return mesh;
  }
  _add(G, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.y = ry; G.add(m); return m;
  }

  _buildSide(side) {
    const ctxR = mulberry32(0xBEEF + 0), R = ctxR; // same layout on both copies (identical randomness per side)
    const G = new THREE.Group(); G.name = 'L6side' + side;
    if (side) { G.scale.x = -1; G.position.x = MOFF; }
    this.root.add(G);
    const M = this._sideMats(side), Gm = this.G;
    const S = { side, G, M, doors: [], banks: [], bodies: [], mdoors: [] };
    // ---- shell
    const walls = [], uppers = [], wins = [], floors = [], ceils = [], lints = [], ribs = [], bars = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const k = ch(c, r);
      let maxAdj = 0, adj = false;
      for (const [a, b] of DIRS) if (isWalk(c + a, r + b)) { adj = true; maxAdj = Math.max(maxAdj, cellH(c + a, r + b)); }
      if (solidK(k)) {
        if (!adj) continue;
        if (k === 'W') wins.push([c, r, maxAdj]);
        else { walls.push([c, r]); if (maxAdj > WALL_H) uppers.push([c, r, maxAdj]); }
        continue;
      }
      floors.push([c, r]);
      const own = k === 'o' ? WALL_H : cellH(c, r);
      if (k !== 'o') ceils.push([c, r, own]);
      if (maxAdj > own) lints.push([c, r, own, maxAdj]);
      const ns = isWalk(c, r - 1) && isWalk(c, r + 1), ew = isWalk(c - 1, r) && isWalk(c + 1, r);
      if (k === '.' && ns !== ew) for (const o of [-1.2, 1.2]) ribs.push(ns ? [lx(c), lz(r) + o, 0] : [lx(c) + o, lz(r), Math.PI / 2]);
      if (k !== 'o' && k !== 'M' && !'12345'.includes(k)) bars.push({ x: lx(c), z: lz(r), y: own - 0.04, rot: (k === '.' && ew && !ns) ? Math.PI / 2 : 0, dz: clamp01((lz(r) - lz(0)) / (lz(H - 1) - lz(0))), alive: R() > 0.28, flick: R() < 0.14, ph: R() * 10 });
    }
    this._inst(G, Gm.wall, M.wall, walls, ([c, r], m) => { m.makeScale(1, WALL_H, 1); m.setPosition(lx(c), 0, lz(r)); });
    this._inst(G, Gm.wall, M.upper, uppers.concat(lints.map(([c, r, a, b]) => [c, r, b, a])), ([c, r, h, base], m) => {
      const b0 = base ?? WALL_H; m.makeScale(1, h - b0, 1); m.setPosition(lx(c), b0, lz(r));
    });
    this._inst(G, Gm.floor, M.floor, floors, ([c, r], m) => m.makeTranslation(lx(c), 0, lz(r)));
    this._inst(G, Gm.ceil, M.ceil, ceils, ([c, r, h], m) => m.makeTranslation(lx(c), h, lz(r)));
    this._inst(G, Gm.rib, M.rib, ribs, ([x, z, ry], m) => { m.makeRotationY(ry); m.setPosition(x, 0, z); });
    // windows: one thin pane on each face of a window cell that borders a walkable cell (a full-cell glass box stacked
    // several transparent layers into grey haze), with a sill, header, end posts and a centre mullion on that face.
    const panes = [], posts = [];
    for (const [c, r, h] of wins) {
      for (const [a, b] of DIRS) {
        if (!isWalk(c + a, r + b)) continue;
        const x = lx(c) + a * (CELL / 2 - 0.12), z = lz(r) + b * (CELL / 2 - 0.12), ax = a !== 0; // ax: pane faces +-X
        panes.push([x, z, ax, h]);
        const along = (o, sx, sy, y) => posts.push(ax ? [x, z + o, 0.14, sy, sx, y] : [x + o, z, sx, sy, 0.14, y]);
        for (const o of [-1.94, 0, 1.94]) along(o, 0.16, h, h / 2);
        along(0, CELL, 0.14, 0.85); along(0, CELL, 0.18, h - 0.09);
        if (h > 5) along(0, CELL, 0.1, h * 0.55);
      }
    }
    this._inst(G, Gm.box, M.glass, panes, ([x, z, ax, h], m) => { m.makeScale(ax ? 0.03 : CELL, h, ax ? CELL : 0.03); m.setPosition(x, h / 2, z); }).renderOrder = 2;
    this._inst(G, Gm.box, M.rib, posts, ([x, z, sx, sy, sz, y], m) => { m.makeScale(sx, sy, sz); m.setPosition(x, y, z); });
    // ceiling light bars (instance colours animated: lights come on in reverse order)
    S.bars = this._inst(G, Gm.bar, M.bar, bars, (b, m) => { m.makeRotationY(b.rot); m.setPosition(b.x, b.y, b.z); });
    S.barData = bars; S.bars.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, bars.length) * 3), 3);
    S.bars.frustumCulled = false;
    // dust motes
    const N = this.low ? 500 : 1100, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const [c, r] = floors[(R() * floors.length) | 0]; pos[i * 3] = lx(c) + (R() - 0.5) * 4; pos[i * 3 + 1] = 0.1 + R() * (cellH(c, r) - 0.2); pos[i * 3 + 2] = lz(r) + (R() - 0.5) * 4; }
    const dg = this._geo(new THREE.BufferGeometry()); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    S.dust = new THREE.Points(dg, M.dust); S.dust.frustumCulled = false; G.add(S.dust);
    // ---- gated doors (two sliding panels each) + mirror doors
    const dp = this._geo(new THREE.BoxGeometry(2.02, WALL_H, 0.18).translate(0, WALL_H / 2, 0));
    const doorKeys = [1, 2, 3, 4, 5];
    S.doorMesh = new THREE.InstancedMesh(dp, M.door, 10); S.doorMesh.frustumCulled = false; G.add(S.doorMesh);
    for (const k of doorKeys) {
      const [c, r] = DOOR_CELLS[k], ns = isWalk(c, r - 1) && isWalk(c, r + 1);
      S.doors.push({ k, c, r, x: lx(c), z: lz(r), ns, open: 0, box: null });
      // door frame + status light
      const fr = this._add(G, Gm.box, M.dark, lx(c), WALL_H - 0.2, lz(r), ns ? 4 : 0.5, 0.4, ns ? 0.5 : 4);
      fr.userData.k = k;
    }
    for (const md of MIRRORS) {
      const x = lx(md.c), z = lz(md.r), ry = Math.atan2(md.in[0], md.in[1]);
      const pl = this._add(G, Gm.plane, M.mdoor, x - md.in[0] * 0.6, 1.6, z - md.in[1] * 0.6, 3.0, 3.2, 1, ry);
      this._add(G, Gm.box, M.rib, x - md.in[0] * 0.7, 3.3, z - md.in[1] * 0.7, md.in[0] ? 0.3 : 3.6, 0.3, md.in[0] ? 3.6 : 0.3);
      const tag = this._decal(G, label('MIRROR', { w: 512, h: 96, size: 54, fg: side ? '#ff8070' : '#a8dcff', bg: 'rgba(8,10,14,.85)' }), x - md.in[0] * 0.62, 3.35, z - md.in[1] * 0.62, 1.6, 0.3, ry, 0.6);
      S.mdoors.push({ pl, tag });
    }
    this._buildProps(S, R);
    return S;
  }

  // text/scrawl decal on a plane. ry = yaw the plane faces (0 = +Z).
  _decal(G, texture, x, y, z, w, h, ry, emi = 0) {
    this.disp.push(texture);
    const mat = this._mat(new THREE.MeshStandardMaterial({ map: texture, transparent: true, depthWrite: false, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide,
      emissiveMap: emi ? texture : null, emissive: emi ? new THREE.Color(0xffffff) : new THREE.Color(0), emissiveIntensity: emi }));
    const m = new THREE.Mesh(this.G.plane, mat); m.position.set(x, y, z); m.rotation.y = ry; m.scale.set(w, h, 1); m.renderOrder = 3; G.add(m); return m;
  }
  // position on the wall face of cell (c,r) towards direction d=[dx,dz]; returns [x, z, ryFacingIntoCell]
  _wallSpot(c, r, d, inset = 0.03) { return [lx(c) + d[0] * (CELL / 2 - inset), lz(r) + d[1] * (CELL / 2 - inset), Math.atan2(-d[0], -d[1])]; }

  _buildProps(S, R) {
    const { G, M } = S, Gm = this.G, side = S.side;
    const box = (x, y, z, sx, sy, sz, mat = M.hull, ry = 0) => this._add(G, Gm.box, mat, x, y, z, sx, sy, sz, ry);
    // ---------------- hangar: lander, crates, lamp fixtures + shafts
    const lander = new THREE.Group(); lander.position.set(-8, 0, 1); lander.rotation.y = 0.35; G.add(lander);
    const body = new THREE.CapsuleGeometry(1.5, 4.2, 6, 16).rotateX(Math.PI / 2); const nose = new THREE.ConeGeometry(1.2, 1.6, 16).rotateX(-Math.PI / 2).translate(0, 0, -3.6);
    const wing = new THREE.BoxGeometry(6.4, 0.18, 2.0).translate(0, -0.4, 1.0), fin = new THREE.BoxGeometry(0.18, 1.6, 1.6).translate(0, 1.4, 2.4);
    const lg = this._geo(mergeGeos([body, nose, wing, fin])); [body, nose, wing, fin].forEach((g) => g.dispose());
    const lm = new THREE.Mesh(lg, M.hull); lm.position.y = 2.0; lander.add(lm);
    const cock = new THREE.Mesh(this._geo(new THREE.SphereGeometry(0.9, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), M.screen); cock.position.set(0, 2.9, -2.3); cock.scale.set(1, 0.5, 1.3); lander.add(cock);
    for (const [a, b] of [[-1.2, -2], [1.2, -2], [-1.2, 2], [1.2, 2]]) { const lgm = new THREE.Mesh(Gm.box, M.dark); lgm.position.set(a, 0.45, b); lgm.scale.set(0.18, 0.9, 0.18); lander.add(lgm); }
    this._propBox(side, -8, 1, 3.4, 4.6, 3.2);
    const crates = [[7, -5, 0.2], [8.4, -5, 0.6], [7.6, -3.7, 1.4], [12, 4, 0], [12, 5.6, 0.3], [13.4, 4.8, 0], [-13, -5, 0.4], [-13, -3.4, 0]];
    this._inst(G, Gm.box, M.dark, crates, ([x, z, ry], m) => { m.makeRotationY(ry); m.scale(this._s.set(1.4, 1.4, 1.4)); m.setPosition(x, 0.7, z); });
    for (const [x, z] of crates) this._propBox(side, x, z, 1.5, 1.4, 1.5);
    const lamps = [[-10, -4], [0, -4], [10, -4], [-10, 4], [0, 4], [10, 4]];
    this._inst(G, Gm.cyl, M.glow, lamps, ([x, z], m) => { m.makeScale(1.4, 0.15, 1.4); m.setPosition(x, HANG_H - 0.1, z); });
    S.shafts = this._inst(G, Gm.shaft, M.shaft, lamps.concat([[lx(18) + 2, lz(12) - 0.6], [lx(18) + 10.8, lz(12) - 0.6]]).map((p, i) => [p[0], p[1], i < 6 ? HANG_H - 0.15 : WALL_H - 0.1]),
      ([x, z, y], m) => { m.makeScale(1, y, 1); m.setPosition(x, y, z); });
    S.shafts.renderOrder = 4; S.shafts.frustumCulled = false;
    // hangar scrawl above door 1
    const sc = scrawl(R, [{ text: 'WE NEVER LEFT' }], { w: 1024, h: 256 });
    this._decal(G, sc, lx(11), 5.2, lz(17) - 1.97, 9, 2.25, 0);
    // ---------------- control room: breaker panel + screens
    S.breaker = new THREE.Group(); const [bx, bz] = this._wallSpot(3, 19, [-1, 0], 0.2); S.breaker.position.set(bx, 0, bz); S.breaker.rotation.y = Math.PI / 2; G.add(S.breaker);
    const bp = new THREE.Mesh(Gm.box, M.dark); bp.scale.set(1.6, 1.4, 0.25); bp.position.y = 1.4; S.breaker.add(bp);
    S.breakerLed = new THREE.Mesh(Gm.box, M.red); S.breakerLed.scale.set(1.2, 0.08, 0.05); S.breakerLed.position.set(0, 2.0, 0.14); S.breaker.add(S.breakerLed);
    S.levers = [];
    for (let i = 0; i < 3; i++) { const lv = new THREE.Mesh(Gm.box, M.hull); lv.scale.set(0.12, 0.5, 0.12); lv.position.set(-0.45 + i * 0.45, 1.25, 0.2); lv.rotation.x = 0.6; S.breaker.add(lv); S.levers.push(lv); }
    for (const zz of [-1.2, 1.2]) { const [sx, sz] = this._wallSpot(3, 19, [-1, 0], 0.08); this._add(G, Gm.plane, M.screen, sx, 1.9, sz + zz * 1.3, 1.1, 0.6, 1, Math.PI / 2); }
    this._decal(G, label('HANGAR CONTROL', { size: 44, sub: 'MAIN POWER BUS A' }), lx(4), 2.9, lz(18) - 1.96, 2.2, 0.55, 0, 0.5);
    // ---------------- lockers
    const lockers = []; for (let i = 0; i < 6; i++) lockers.push([lx(19) - 1.5 + i * 1.0 + (i > 2 ? 2.1 : 0), lz(18) - 1.6]);
    this._inst(G, Gm.box, M.hull, lockers, ([x, z], m) => { m.makeScale(0.9, 2.1, 0.7); m.setPosition(x, 1.05, z); });
    // ---------------- mess
    box(lx(15.5), 0.8, lz(10.5), 3.2, 0.1, 1.3); box(lx(15.5), 0.4, lz(10.5), 0.3, 0.8, 0.3, M.dark);
    box(lx(15.5), 0.45, lz(10.5) - 1.1, 3.0, 0.08, 0.45, M.dark); box(lx(15.5), 0.45, lz(10.5) + 1.1, 3.0, 0.08, 0.45, M.dark);
    this._propBox(side, lx(15.5), lz(10.5), 3.2, 0.9, 1.3);
    // ---------------- quarters: bunks with callsign labels, crossed-out roster scrawl
    const bunks = [];
    for (let i = 0; i < 4; i++) bunks.push([lx(3) - 0.5 + i * 5.6, lz(12) - 1.45]);
    this._inst(G, Gm.box, M.dark, bunks.flatMap(([x, z]) => [[x, 0.45, z, 2.3, 0.12, 1.0], [x, 1.75, z, 2.3, 0.12, 1.0], [x - 1.12, 1.2, z, 0.1, 2.4, 1.0], [x + 1.12, 1.2, z, 0.1, 2.4, 1.0]]),
      ([x, y, z, sx, sy, sz], m) => { m.makeScale(sx, sy, sz); m.setPosition(x, y, z); });
    this._inst(G, Gm.box, M.sheet, bunks.flatMap(([x, z]) => [[x, 0.6, z], [x, 1.9, z]]), ([x, y, z], m) => { m.makeScale(2.1, 0.18, 0.9); m.setPosition(x, y, z); });
    bunks.forEach(([x, z], i) => {
      this._decal(G, label(CONFIG.callsigns[i], { size: 60, stripe: CONFIG.colorsCss[i] }), x, 2.75, lz(12) - 1.96, 1.4, 0.35, 0, 0.35);
      this._propBox(side, x, z, 2.3, 2.4, 1.0);
    });
    const roster = scrawl(R, CONFIG.callsigns.map((t) => ({ text: t, strike: true })), { w: 1024, h: 1024 });
    this._decal(G, roster, lx(4), 1.9, lz(14) + 1.97, 3.2, 3.2, Math.PI);
    const wnl = scrawl(R, [{ text: 'IT WEARS' }, { text: 'YOUR FACE' }], { w: 1024, h: 512 });
    this._decal(G, wnl, lx(13) + 1.97, 1.9, lz(9), 3.4, 1.7, -Math.PI / 2);
    // washroom: sinks + the mirror (real ship only) with a figure that exists only in the reflection
    box(lx(5.5), 0.85, lz(16) + 1.6, 2.8, 0.15, 0.6);
    if (!side) this._buildWashMirror(G, M);
    else box(lx(5.5), 1.6, lz(16) + 1.95, 1.7, 1.1, 0.05, M.dark);
    // ---------------- medbay: beds, sheet-covered bodies (real) / thrown-off sheets (mirror), surgical lamps
    for (let i = 0; i < 4; i++) {
      const x = lx(18) + 2 + i * 4.4, z = lz(12) - 0.6;
      box(x, 0.55, z, 1.1, 0.12, 2.3, M.dark); box(x, 0.28, z - 0.9, 0.08, 0.55, 0.08, M.dark); box(x, 0.28, z + 0.9, 0.08, 0.55, 0.08, M.dark);
      box(x, 0.7, z, 1.0, 0.14, 2.2, M.hull);
      this._propBox(side, x, z, 1.2, 0.8, 2.3);
      this._decal(G, label(CONFIG.callsigns[i], { w: 256, h: 96, size: 44, stripe: CONFIG.colorsCss[i], sub: 'DECEASED' }), x, 0.6, z + 1.17, 0.7, 0.26, 0, 0.25);
      const lampY = WALL_H - 0.15;
      this._add(G, Gm.cyl, M.glow, x, lampY, z, 0.9, 0.08, 0.9);
      S.bodies.push(this._buildBody(G, M, x, z, side));
    }
    const mscr = scrawl(R, [{ text: 'WHICH ONE OF YOU' }, { text: 'CAME BACK' }], { w: 1024, h: 512 });
    this._decal(G, mscr, lx(21), 1.9, lz(15) + 1.97, 4.4, 2.2, Math.PI);
    // medbay furnishing: curtain dividers on a rail, IV stands, autopsy table under a ring lamp, cabinets, body bags
    {
      const bz = lz(12) - 0.6, x0 = lx(18) + 2;
      const curt = [x0 - 2.15, x0 + 2.2, x0 + 6.6, x0 + 11.0, x0 + 15.4];
      this._inst(G, Gm.box, M.sheet, curt, (x, m) => { m.makeRotationY((R() - 0.5) * 0.08); m.scale(this._s.set(0.04, 2.35, 2.7)); m.setPosition(x, 1.78, bz + 0.05); });
      for (const x of curt) this._propBox(side, x, bz + 0.05, 0.1, 2.4, 2.7);
      this._inst(G, Gm.box, M.rib, curt, (x, m) => { m.makeScale(0.05, 0.05, 2.9); m.setPosition(x, 3.0, bz + 0.05); });
      const iv = []; for (let i = 0; i < 4; i++) iv.push([x0 + i * 4.4 + 0.95, bz - 0.7]);
      this._inst(G, Gm.cyl, M.rib, iv.flatMap(([x, z]) => [[x, 1.0, z, 0.04, 2.0], [x, 0.04, z, 0.45, 0.06], [x, 1.98, z, 0.5, 0.02]]), ([x, y, z, rr, hh], m) => { m.makeScale(rr, hh, rr); m.setPosition(x, y, z); });
      this._inst(G, Gm.box, M.glow, iv, ([x, z], m) => { m.makeScale(0.16, 0.26, 0.06); m.setPosition(x + 0.18, 1.72, z); });
      const tx = lx(20.5), tz = lz(14) - 0.5;
      box(tx, 0.45, tz, 0.4, 0.9, 0.4, M.dark); box(tx, 0.95, tz, 2.3, 0.1, 0.9, M.hull); box(tx + 1.55, 0.95, tz + 0.2, 0.5, 0.05, 0.35, M.hull); // hull: the mirror's pale rib blew out
      this._add(G, Gm.cyl, M.glow, tx, WALL_H - 0.35, tz, 1.5, 0.06, 1.5); this._add(G, Gm.cyl, M.dark, tx, WALL_H - 0.12, tz, 0.08, 0.3, 0.08);
      this._propBox(side, tx, tz, 2.3, 1.0, 0.9);
      const cab = [lx(18) - 1.2, lx(18) + 0.3, lx(19) + 0.6, lx(22) + 0.2, lx(23) - 0.2].map((x) => [x, lz(15) + 1.62]);
      this._inst(G, Gm.box, M.hull, cab, ([x, z], m) => { m.makeScale(1.3, 2.2, 0.7); m.setPosition(x, 1.1, z); });
      this._inst(G, Gm.box, M.dark, cab, ([x, z], m) => { m.makeScale(1.1, 0.9, 0.04); m.setPosition(x, 1.55, z - 0.36); });
      for (const [x, z] of cab) this._propBox(side, x, z, 1.3, 2.2, 0.7);
      if (!this.gBag) this.gBag = this._geo(new THREE.CapsuleGeometry(0.3, 1.3, 4, 10).rotateZ(Math.PI / 2));
      const bags = [[lx(22) + 0.5, lz(14) + 0.3, 0.1], [lx(22) + 0.7, lz(14) + 1.2, -0.06], [lx(23) - 0.2, lz(13) + 0.4, 1.4]];
      this._inst(G, this.gBag, M.dark, bags, ([x, z, ry], m) => { m.makeRotationY(ry); m.scale(this._s.set(1, 0.42, 1)); m.setPosition(x, 0.13, z); });
    }
    // ---------------- engineering: reactor column, pipes, steam
    const rx = lx(5), rz = lz(8);
    this._add(G, Gm.cyl, M.dark, rx, 0.3, rz, 3.4, 0.6, 3.4);
    S.reactor = this._add(G, Gm.cyl, M.glow, rx, WALL_H / 2, rz, 1.4, WALL_H, 1.4);
    for (let i = 0; i < 4; i++) this._add(G, this._torus || (this._torus = this._geo(new THREE.TorusGeometry(1.0, 0.1, 6, 24).rotateX(Math.PI / 2))), M.rib, rx, 0.7 + i * 0.8, rz, 1.05, 1, 1.05);
    this._propBox(side, rx, rz, 3.4, WALL_H, 3.4);
    const pipes = []; for (let i = 0; i < 5; i++) pipes.push([lx(3) + i * 4 - 0.5, 1.2 + (i % 2) * 0.8]);
    this._inst(G, Gm.cyl, M.rib, pipes.flatMap(([x, y]) => [[x, y, lz(6) - 1.7], [x, y + 1.5, lz(10) + 1.7]]), ([x, y, z], m) => { m.makeRotationZ(Math.PI / 2); m.scale(this._s.set(0.22, 4, 0.22)); m.setPosition(x, y, z); });
    const esc = scrawl(R, [{ text: 'DONT LOOK' }, { text: 'BEHIND YOU' }], { w: 1024, h: 512 });
    this._decal(G, esc, lx(7) + 1.97, 1.8, lz(7), 3, 1.5, -Math.PI / 2);
    // ---------------- observation dome: glass dome, ribs, telescope, benches
    const ocx = lx(20.5), ocz = lz(7);
    const dome = this._add(G, this._geo(new THREE.SphereGeometry(12.5, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2)), M.glass, ocx, WALL_H - 0.2, ocz, 1, 0.55, 0.85); dome.renderOrder = 2;
    const dribs = [];
    for (let i = 0; i < 8; i++) { const t = new THREE.TorusGeometry(12.4, 0.12, 5, 24, Math.PI); t.rotateY(i * Math.PI / 8); dribs.push(t); }
    const drg = this._geo(mergeGeos(dribs)); dribs.forEach((g) => g.dispose());
    const dr = new THREE.Mesh(drg, M.rib); dr.position.set(ocx, WALL_H - 0.2, ocz); dr.scale.set(1, 0.55, 0.85); G.add(dr);
    this._add(G, Gm.cyl, M.dark, ocx, 0.6, ocz, 1.2, 1.2, 1.2);
    const scope = this._add(G, Gm.cyl, M.hull, ocx, 1.9, ocz - 0.5, 0.6, 2.6, 0.6); scope.rotation.x = -0.7;
    this._propBox(side, ocx, ocz, 1.4, 1.4, 1.4);
    for (const zz of [-5, 5]) { box(ocx - 4, 0.45, ocz + zz, 3, 0.12, 0.7, M.dark); this._propBox(side, ocx - 4, ocz + zz, 3, 0.5, 0.7); }
    // ---------------- bridge: helm, consoles, captain chair, memory bank with 4 slots
    const hz = lz(1) - 0.2;
    S.helm = new THREE.Group(); S.helm.position.set(0, 0, hz); G.add(S.helm);
    const hb = new THREE.Mesh(Gm.box, M.dark); hb.scale.set(2.6, 1.0, 1.0); hb.position.y = 0.5; S.helm.add(hb);
    S.helmScreen = new THREE.Mesh(Gm.plane, M.screen); S.helmScreen.scale.set(2.2, 0.8, 1); S.helmScreen.position.set(0, 1.35, -0.2); S.helmScreen.rotation.x = -0.35; S.helm.add(S.helmScreen);
    this._propBox(side, 0, hz, 2.6, 1.0, 1.0);
    const cons = [-12, -8, -4, 4, 8, 12].map((x) => [x, lz(1) - 1.0]);
    this._inst(G, Gm.box, M.dark, cons, ([x, z], m) => { m.makeScale(3.0, 1.0, 0.9); m.setPosition(x, 0.5, z); });
    this._inst(G, Gm.plane, M.screen, cons, ([x, z], m) => { m.makeRotationX(-0.5); m.scale(this._s.set(2.6, 0.7, 1)); m.setPosition(x, 1.2, z + 0.1); });
    for (const [x, z] of cons) this._propBox(side, x, z, 3, 1, 0.9);
    box(0, 0.5, lz(3) - 0.5, 1.0, 1.0, 1.0, M.hull); box(0, 1.2, lz(3) - 0.05, 1.0, 1.4, 0.2, M.hull); this._propBox(side, 0, lz(3) - 0.4, 1, 1, 1);
    S.bank = new THREE.Group(); const [ux, uz] = this._wallSpot(9, 3, [-1, 0], 0.35); S.bank.position.set(ux, 0, uz); S.bank.rotation.y = Math.PI / 2; G.add(S.bank);
    const ub = new THREE.Mesh(Gm.box, M.dark); ub.scale.set(2.2, 2.2, 0.6); ub.position.y = 1.1; S.bank.add(ub);
    S.slots = [];
    for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(Gm.box, this._mat(M.glow.clone())); s.material.emissiveIntensity = 0.05; s.scale.set(0.3, 0.9, 0.12); s.position.set(-0.75 + i * 0.5, 1.2, 0.32); S.bank.add(s); S.slots.push(s); }
    this._decal(G, label('MEMORY CORE', { size: 50, sub: 'HALE · PRIMARY' }), ux + 0.36, 2.55, uz, 1.8, 0.45, Math.PI / 2, 0.6);
    const bscr = scrawl(R, [{ text: "DON'T GO HOME" }], { w: 1024, h: 256 });
    this._decal(G, bscr, lx(10), 2.2, lz(3) + 1.97, 5, 1.25, Math.PI);
    // ---------------- data core wall banks (real core on one copy, an emptied bank on the other)
    CORES.forEach((cd, i) => {
      const [x, z, ry] = this._wallSpot(cd.c, cd.r, cd.d, 0.3);
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; G.add(g);
      const hs = new THREE.Mesh(Gm.box, M.hull); hs.scale.set(1.0, 1.8, 0.5); hs.position.y = 1.25; g.add(hs);
      const has = cd.side === side;
      const cm = this._mat(new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: new THREE.Color(has ? 0x5fe8ff : 0xff2010), emissiveIntensity: has ? 2.6 : 0.8 }));
      const core = new THREE.Mesh(Gm.cyl, cm); core.scale.set(0.24, 0.9, 0.24); core.position.set(0, 1.3, 0.3); g.add(core);
      core.visible = has;
      const led = new THREE.Mesh(Gm.box, has ? M.glow : M.red); led.scale.set(0.6, 0.06, 0.04); led.position.set(0, 2.0, 0.27); g.add(led);
      if (!has) { const crack = new THREE.Mesh(Gm.box, M.dark); crack.scale.set(0.5, 0.5, 0.05); crack.position.set(0.1, 1.3, 0.27); crack.rotation.z = 0.7; g.add(crack); }
      const tg = this._decal(G, label('DATA CORE ' + (i + 1), { w: 512, h: 128, size: 50, sub: SECT[i].toUpperCase() }), 0, 2.45, 0.27, 0.9, 0.22, 0, 0.5); g.add(tg);
      S.banks.push({ g, core, cm, has, i });
    });
  }

  _propBox(side, x, z, sx, sy, sz) { (this.props || (this.props = [])).push([side, x, z, sx, sy, sz]); }

  // sheet over a body: two displaced planes (upper half on a hip pivot so it can sit up)
  _sheetGeo(u0, u1) {
    const segU = 14, segV = 12, len = 1.9, half = 0.52;
    const g = new THREE.PlaneGeometry(1, 1, segV, segU); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i) * 2 * half, uu = u0 + (p.getY(i) + 0.5) * (u1 - u0); // uu 0 = head, 1 = feet
      const u = 1 - uu;
      const w = u < 0.13 ? 0.13 : u < 0.5 ? 0.26 : u < 0.6 ? 0.22 : 0.2;
      let t = u < 0.13 ? 0.2 * Math.sin(Math.min(1, u / 0.13) * Math.PI) + 0.06 : u < 0.5 ? 0.22 : u < 0.6 ? 0.18 : u > 0.94 ? 0.24 : 0.12;
      if (u > 0.6 && u < 0.94) t *= 0.75 + 0.25 * Math.min(1, Math.abs(vx) / 0.07);
      const a = Math.abs(vx) / w;
      const y = a < 1 ? t * Math.sqrt(1 - a * a) : -Math.min(0.32, (Math.abs(vx) - w) * 1.4);
      p.setXYZ(i, vx, y, (uu - (u0 + u1) / 2) * len);
    }
    g.computeVertexNormals(); return g;
  }
  _buildBody(G, M, x, z, side) {
    if (!this.gUp) { this.gUp = this._geo(this._sheetGeo(0, 0.5)); this.gLo = this._geo(this._sheetGeo(0.5, 1)); }
    const y = 0.8, len = 1.9;
    const lo = new THREE.Mesh(this.gLo, M.sheet); lo.position.set(x, y, z + len * 0.25); G.add(lo);
    const piv = new THREE.Group(); piv.position.set(x, y, z); G.add(piv);
    const up = new THREE.Mesh(this.gUp, M.sheet); up.position.z = -len * 0.25; piv.add(up);
    if (side) { piv.visible = false; lo.position.set(x + 0.95, 0.06, z + 0.3); lo.rotation.set(0, 0.5, 0); lo.scale.set(1.1, 0.12, 1.2); } // mirror: empty beds, sheets on the floor
    return { piv, up, lo, ang: piv.rotation.x, target: piv.rotation.x, x, z };
  }

  _buildWashMirror(G, M) {
    const x = lx(5.5), z = lz(16) + 1.94, w = 1.7, h = 1.1;
    const fr = new THREE.Mesh(this.G.box, M.rib); fr.scale.set(w + 0.12, h + 0.12, 0.04); fr.position.set(x, 1.6, z + 0.02); G.add(fr);
    // the figure: a pale crew silhouette standing in the doorway, only rendered into the reflection
    const fig = new THREE.Group(); fig.position.set(x - 0.6, 0, lz(15) - 0.4); fig.rotation.y = Math.PI;
    const fm = this._mat(new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.5, emissive: 0x050608 }));
    const fb = new THREE.Mesh(this._geo(new THREE.CapsuleGeometry(0.24, 0.9, 4, 10)), fm); fb.position.y = 1.05; fig.add(fb);
    const fh = new THREE.Mesh(this._geo(new THREE.SphereGeometry(0.2, 12, 10)), fm); fh.position.y = 1.78; fh.scale.set(1, 1.15, 1); fig.add(fh);
    for (const s of [-1, 1]) { const a = new THREE.Mesh(this._geo(new THREE.CapsuleGeometry(0.07, 0.8, 3, 6)), fm); a.position.set(s * 0.32, 1.0, 0); fig.add(a); }
    const eyes = this._mat(new THREE.MeshBasicMaterial({ color: 0xdfe8ff }));
    for (const s of [-1, 1]) { const e = new THREE.Mesh(this._geo(new THREE.SphereGeometry(0.025, 6, 4)), eyes); e.position.set(s * 0.07, 1.8, -0.18); fig.add(e); }
    fig.visible = false; G.add(fig); this.mirFig = fig; this.figShow = false;
    if (this.Reflector) {
      try {
        const geo = this._geo(new THREE.PlaneGeometry(w, h));
        const refl = new this.Reflector(geo, { textureWidth: this.low ? 192 : 320, textureHeight: this.low ? 128 : 208, color: 0x8a8e94, clipBias: 0.003 });
        refl.position.set(x, 1.6, z - 0.01); refl.rotation.y = Math.PI; G.add(refl);
        const orig = refl.onBeforeRender.bind(refl);
        refl.onBeforeRender = (r, s, c) => { const v = fig.visible; fig.visible = this.figShow; try { orig(r, s, c); } finally { fig.visible = v; } };
        this.refl = refl;
      } catch (e) { console.warn('[L6] reflector', e); this.refl = null; }
    }
    if (!this.refl) {
      const mm = this._mat(new THREE.MeshStandardMaterial({ color: 0x9aa4ae, metalness: 1, roughness: 0.08 }));
      const m = new THREE.Mesh(this.G.plane, mm); m.position.set(x, 1.6, z - 0.01); m.rotation.y = Math.PI; m.scale.set(w, h, 1); G.add(m);
    }
  }

  _buildColliders() {
    const w = this.ctx.world; if (!w) return;
    const add = (side, x0, y0, z0, x1, y1, z1) => {
      const a = toWX(x0, side), b = toWX(x1, side);
      return w.addBox(new THREE.Vector3(Math.min(a, b), y0, z0), new THREE.Vector3(Math.max(a, b), y1, z1));
    };
    this._addBox = add;
    for (const side of [0, 1]) {
      for (let r = 0; r < H; r++) {
        let c = 0;
        while (c < W) {
          if (isWalk(c, r)) { c++; continue; }
          const s = c; while (c < W && !isWalk(c, r)) c++;
          add(side, lx(s) - 2, 0, lz(r) - 2, lx(c - 1) + 2, 10, lz(r) + 2);
        }
      }
      add(side, lx(0) - 4, -2, lz(0) - 4, lx(W - 1) + 4, 0, lz(H - 1) + 4);
    }
    for (const [side, x, z, sx, sy, sz] of this.props || []) add(side, x - sx / 2, 0, z - sz / 2, x + sx / 2, sy, z + sz / 2);
    w.bounds = { minX: lx(0) - 6, maxX: MOFF - lx(0) + 6, minZ: lz(0) - 6, maxZ: lz(H - 1) + 6 };
    this._updateDoors(0, true);
  }

  // world position of a local layout point on a given copy
  V(c, r, side, y = 0) { return new THREE.Vector3(toWX(lx(c), side), y, lz(r)); }

  _buildInteractables() {
    const ctx = this.ctx, S0 = this.S[0];
    ctx.interact?.add?.({ id: 'l6_breaker', object: S0.breaker, radius: 2.4, prompt: 'Restore main power', holdTime: 2, enabled: !this.breaker,
      onInteract: () => { if (!this.breaker) ctx.levelEvent?.('breaker', {}); } });
    CORES.forEach((cd, i) => {
      const bank = this.S[cd.side].banks[i];
      ctx.interact?.add?.({ id: 'l6_core' + i, object: bank.g, radius: 2.4, prompt: 'Extract data core', holdTime: 2, enabled: false,
        onInteract: () => { if (this._coreAvail(i)) ctx.levelEvent?.('core', { i }); } });
    });
    ctx.interact?.add?.({ id: 'l6_upload', object: S0.bank, radius: 2.6, prompt: 'Upload the data cores', holdTime: 3, enabled: false,
      onInteract: () => { if (this._nCores() >= 4 && !this.uploaded) ctx.levelEvent?.('upload', {}); } });
    ctx.interact?.add?.({ id: 'l6_helm', object: S0.helm, radius: 2.6, prompt: 'Set course for Earth', holdTime: 5, enabled: false,
      onInteract: () => { if (this.uploaded && !this.course) ctx.levelEvent?.('course', {}); } });
    // optional lore logs
    const recG = this._geo(new THREE.BoxGeometry(0.4, 0.14, 0.3));
    this.logObjs = SIDE_LOGS.map((lg, i) => {
      const S = this.S[lg.side], g = new THREE.Group(); g.position.set(lx(lg.c), 0, lz(lg.r)); S.G.add(g);
      const ped = new THREE.Mesh(this.G.cyl, S.M.dark); ped.scale.set(0.3, 0.9, 0.3); ped.position.y = 0.45; g.add(ped);
      const rec = new THREE.Mesh(recG, S.M.hull); rec.position.y = 0.97; rec.rotation.y = 0.4; g.add(rec);
      const led = new THREE.Mesh(this.G.box, S.M.glow); led.scale.set(0.06, 0.04, 0.06); led.position.set(0.1, 1.06, 0.05); g.add(led);
      this._propBox(lg.side, lx(lg.c), lz(lg.r), 0.5, 1.0, 0.5);
      ctx.interact?.add?.({ id: 'l6_log' + i, object: g, radius: 2.2, prompt: lg.prompt, holdTime: 0, enabled: true, onInteract: () => ctx.levelEvent?.('log', { i }) });
      return { g, led };
    });
    // (colliders for log pedestals were queued after _buildColliders ran: add them now)
    for (const lg of SIDE_LOGS) this._addBox?.(lg.side, lx(lg.c) - 0.25, 0, lz(lg.r) - 0.25, lx(lg.c) + 0.25, 1.0, lz(lg.r) + 0.25);
    this._refreshInteract();
  }

  _buildSpecs() {
    const V = (c, r, s) => this.V(c, r, s);
    const pts = (s, cells) => cells.map(([c, r]) => V(c, r, s));
    const col = CONFIG.colors;
    const bridgePts = pts(0, [[10, 2], [16, 2], [10, 3], [16, 3], [13, 5], [13, 7], [11, 2], [15, 2]]);
    this.bridgePts = bridgePts;
    this.specs = [
      { type: 'mimic', pos: V(6, 13, 0), patrol: pts(0, [[4, 13], [7, 12], [8, 14], [10, 13], [5, 15], [3, 12]]), suit: col[0] },
      // faces the "WHICH ONE OF YOU CAME BACK" wall ~10 m from the core and the mirror-door arrival (was 4 m: unfair)
      { type: 'hollow', pos: V(20.5, 15, 1), patrol: [] },
      { type: 'mimic', pos: V(13, 9, 0), patrol: pts(0, [[13, 6], [13, 9], [15, 10], [15, 11], [15, 13], [20, 14], [22, 13]]), suit: col[1] },
      { type: 'mimic', pos: V(6, 9, 0), patrol: pts(0, [[4, 7], [6, 10], [3, 10], [10, 8], [12, 8], [7, 6]]), suit: col[2] },
      { type: 'mimic', pos: V(19, 5, 1), patrol: pts(1, [[19, 6], [22, 5], [20, 9], [23, 8], [15, 7], [18, 8]]), suit: col[3] },
      { type: 'mimic', pos: V(13, 6, 0), patrol: bridgePts, suit: col[1] },
      { type: 'mimic', pos: V(13, 8, 0), patrol: bridgePts, suit: col[2] },
    ];
  }
  _wantCreatures() { return 2 + Math.min(3, this._nCores()) + (this.course ? 2 : 0); }
  _syncCreatures() {
    if (!this.createCreature || !this.specs) return;
    const target = Math.min(this.specs.length, this._wantCreatures());
    while (this.creatures.length < target) {
      const s = this.specs[this.creatures.length]; let c = null;
      const opts = { position: s.pos.clone(), patrol: s.patrol.map((p) => p.clone()) };
      if (s.type === 'mimic') Object.assign(opts, { suitColor: s.suit, aggression: 1.7, speed: 8.5, damage: 22 });
      try { c = this.createCreature(s.type, this.ctx, opts); } catch (e) { console.warn('[L6] creature spawn failed', e); }
      this.creatures.push(c);
    }
  }

  _buildTriggers() {
    const ctx = this.ctx, add = (def) => { try { const rm = ctx.addTrigger?.(def); if (rm) this.trigs.push(rm); } catch (e) { /* */ } };
    // spine intercom: callsigns whispered (co-op: everyone hears it)
    add({ id: 'l6_intercom', pos: this.V(13, 11, 0), radius: 3, onEnter: () => { if (!this.intercomDone) ctx.levelEvent?.('intercom', {}); } });
    // medbay: the body with YOUR callsign sits up
    add({ id: 'l6_situp', pos: this.V(19, 13, 0), radius: 2.6, onEnter: () => {
      const lp = ctx.getLocalPlayer?.(); let i = Math.max(0, CONFIG.callsigns.indexOf(lp?.callsign)); if (this.sat[i]) i = this.sat.indexOf(false);
      if (i >= 0) ctx.levelEvent?.('situp', { i });
    } });
    // washroom mirror: a figure behind you, only in the reflection
    add({ id: 'l6_washfig', pos: this.V(5.5, 16, 0), radius: 1.9, onEnter: () => { this.figShow = true; this.figT = 0; this.figYaw = ctx.getLocalPlayer?.()?.yaw ?? 0; ctx.audio?.play?.('heartbeat', { volume: 0.6 }); } });
    // engineering doorway lunge, observation shadow, mess whisper
    add({ id: 'l6_englunge', pos: this.V(7, 8, 0), radius: 2.2, onEnter: () => { if (this.breaker) { ctx.scare?.('lunge', { style: 'hollow' }); } } });
    add({ id: 'l6_obsshadow', pos: this.V(19, 7, 0), radius: 2.5, onEnter: () => ctx.scare?.('shadow') });
    add({ id: 'l6_mess', pos: this.V(15, 10, 0), radius: 1.8, onEnter: () => { ctx.audio?.play?.('creak', { position: this.V(16, 11, 0, 1), volume: 0.8 }); ctx.scare?.('whisper'); } });
    add({ id: 'l6_lockers', pos: this.V(19, 19, 0), radius: 2, onEnter: () => { ctx.audio?.play?.('door', { position: this.V(21, 18, 0, 1), volume: 1 }); ctx.fx?.shake?.(0.15, 0.3); } });
    add({ id: 'l6_mirq', pos: this.V(5, 13, 1), radius: 3, onEnter: () => ctx.scare?.('shadow') });
  }

  // ------------------------------------------------------------------ state helpers
  _nCores() { let n = 0; for (let i = 0; i < 4; i++) if (this.cores[i]) n++; return n; }
  _coreAvail(i) { return this.breaker && !this.cores[i] && (i === 0 || this.cores[i - 1]); }
  _doorOpen(k) { return k === 1 ? this.breaker : this._nCores() >= k - 1; }
  _refreshInteract() {
    const I = this.ctx.interact; if (!I) return;
    I.setEnabled?.('l6_breaker', !this.breaker);
    for (let i = 0; i < 4; i++) I.setEnabled?.('l6_core' + i, this._coreAvail(i));
    I.setEnabled?.('l6_upload', this._nCores() >= 4 && !this.uploaded);
    I.setEnabled?.('l6_helm', this.uploaded && !this.course);
  }
  _setBreaker(instant) {
    if (this.breaker) return false;
    this.breaker = true; this.powerT = instant ? -99 : this.t;
    for (const S of this.S) { if (!S) continue; S.breakerLed?.material && (S.breakerLed.visible = false); for (const lv of S.levers || []) lv.rotation.x = -0.6; }
    this._refreshInteract(); this._syncCreatures();
    return true;
  }
  _takeCore(i, instant) {
    if (!(i >= 0 && i < 4) || this.cores[i]) return false;
    this.cores[i] = true;
    for (const S of this.S) { const b = S?.banks[i]; if (b && b.has) { b.core.visible = false; b.cm.emissive.setHex(0xff2010); b.cm.emissiveIntensity = 0.6; } }
    for (const S of this.S) { const s = S?.slots?.[i]; if (s) s.material.emissiveIntensity = 2.2; }
    this._refreshInteract(); this._syncCreatures();
    return true;
  }
  _upload() { if (this.uploaded) return false; this.uploaded = true; this._refreshInteract(); return true; }
  _startCourse(instant) {
    if (this.course) return false;
    this.course = true; this.courseStart = this.t; this.courseT = 0;
    this._refreshInteract(); this._syncCreatures();
    if (this.ctx.isHost) for (const c of this.creatures) if (c && c.type === 'mimic') { try { c.setPatrol(this.bridgePts.map((p) => p.clone())); c.aggr = 2.2; } catch (e) { /* */ } }
    try { this.alarm = this._loop('alarm_loop', this.V(13, 2, 0, 2), 0.55); } catch (e) { /* */ }
    return true;
  }
  _at(delay, fn) { this.timers.push({ t: this.t + delay, fn }); }
  _queue(lines) { for (const l of lines) this.subQ.push(l); }
  _say(lines, delay = 0.3) { this.subQ.length = 0; this.subT = delay; this._queue(lines); }

  // ------------------------------------------------------------------ events (all peers)
  onEvent(type, data) {
    const ctx = this.ctx, host = ctx.isHost;
    try {
      if (type === 'breaker') {
        if (!this._setBreaker(false)) return;
        ctx.audio?.play?.('interact', { volume: 0.9 }); ctx.audio?.play?.('metal_groan', { volume: 0.7 });
        ctx.fx?.shake?.(0.25, 1.2);
        this._say(AFTER_POWER, 2.5);
        if (host) ctx.checkpoint?.();
      } else if (type === 'core') {
        const i = data?.i | 0;
        if (!this._takeCore(i, false)) return;
        const pos = this.S[CORES[i].side].banks[i].g.getWorldPosition(new THREE.Vector3());
        ctx.audio?.play?.('pickup', { position: pos, volume: 0.9 }); ctx.audio?.play?.('radio', { volume: 0.6 });
        ctx.fx?.pulseGlitch?.(0.5, 0.8);
        this._say(CORE_LOGS[i], 0.6);
        if (i === 2) { // engineering: reactor surge + the face during the log
          ctx.strobe?.({ duration: 2.2, hz: 7, color: 0xff2a18, intensity: 0.55 }); ctx.audio?.play?.('alarm', { volume: 0.7 }); ctx.fx?.shake?.(0.4, 1.5);
          this.surge = 3;
          this._at(6.9, () => { ctx.scare?.('face', { force: true }); });
        }
        if (i === 1) this._at(4, () => ctx.scare?.('whisper', { force: true }));
        if (i === 3) { this.wrongBoost = 1; this._at(2, () => ctx.audio?.play?.('metal_groan', { volume: 0.9 })); }
        if (host) ctx.checkpoint?.();
      } else if (type === 'upload') {
        if (!this._upload()) return;
        ctx.audio?.play?.('beep', { volume: 0.8 });
        this._at(1.2, () => { ctx.scare?.('blackout', { force: true }); ctx.audio?.play?.('static', { volume: 0.8 }); });
        this._say([L('HALE', 'Uploading. Oh. Oh, I remember all of it now.', 4.5), L('INTERCOM', '...vega... orion... lyra... atlas... stay...', 4), L('HALE', 'The helm is yours. Please hurry. They know what you are doing.', 5)], 0.5);
        if (host) ctx.checkpoint?.();
      } else if (type === 'course') {
        if (!this._startCourse(false)) return;
        ctx.strobe?.({ duration: 3, hz: 6, color: 0xff1a10, intensity: 0.6 });
        ctx.audio?.play?.('alarm', { volume: 1 }); ctx.audio?.play?.('screech', { volume: 0.8 }); ctx.fx?.shake?.(0.5, 2.5);
        this._say([L('HALE', 'Course plotted: Earth. Main burn in fifteen seconds.', 4.5), L('HALE', 'Hold the bridge. Do not let them stand behind you.', 4.5), L('HALE', 'Burn. Welcome h— h— home.', 3.5)], 0.4);
        this._at(8, () => ctx.scare?.('whisper', { force: true }));
        this._at(FINALE_T - 3.5, () => { ctx.strobe?.({ duration: 1.6, hz: 10, color: 0xffffff, intensity: 0.75 }); ctx.audio?.play?.('warp', { volume: 1 }); ctx.fx?.shake?.(0.8, 3); ctx.fx?.pulseGlitch?.(0.8, 2.5); });
        if (host) ctx.checkpoint?.();
      } else if (type === 'intercom') {
        if (this.intercomDone) return; this.intercomDone = true;
        const sp = this.V(13, 10, 0, 3.2);
        ctx.audio?.play?.('static', { position: sp, volume: 0.9 }); ctx.audio?.play?.('rwhisper', { position: sp, volume: 1 });
        this._at(0.8, () => ctx.audio?.play?.('whisper', { position: sp, volume: 1 }));
        this.subQ.unshift(L('INTERCOM', '...vega... ...orion...', 3), L('INTERCOM', '...lyra... ...atlas... ...we are still in here...', 3.5)); this.subT = 0.2;
        if (this.side === 0 && this._localNear(sp, 22)) this._at(1.5, () => ctx.scare?.('whisper', { force: true }));
      } else if (type === 'situp') {
        const i = data?.i | 0; if (i < 0 || i > 3 || this.sat[i]) return;
        this.sat[i] = true;
        const b = this.S[0]?.bodies[i]; if (b) b.target = 1.15;
        const p = this.V(0, 0, 0); if (b) p.set(b.x, 1.2, b.z);
        ctx.audio?.play?.('creak', { position: p, volume: 1 });
        this._at(0.55, () => {
          ctx.audio?.play?.('screech', { position: p, volume: 0.9 });
          if (this.side === 0 && this._localNear(p, 12)) { ctx.scare?.('lunge', { style: 'hollow', force: true }); ctx.fx?.shake?.(0.4, 0.6); }
          else ctx.audio?.play?.('stinger', { volume: 0.5 });
        });
      } else if (type === 'log') {
        const i = data?.i | 0, lg = SIDE_LOGS[i];
        if (!lg || this.t - (this.logT[i] ?? -99) < 12) return;
        this.logT[i] = this.t; this._say(lg.lines, 0.3); ctx.audio?.play?.('radio', { volume: 0.6 });
      }
    } catch (e) { console.error('[L6] onEvent', type, e); }
  }
  _localNear(p, d) { const lp = this.ctx.getLocalPlayer?.(); return !!(lp?.position && lp.position.distanceTo(p) < d); }
  onNoise(pos, loudness) { for (const c of this.creatures) try { c?.hearNoise?.(pos, loudness); } catch (e) { /* */ } }

  spawnPoints() { return [-3, -1, 1, 3].map((x) => ({ x, y: 0, z: 5, yaw: 0 })); }
  autoplayTarget() { return null; }

  // ------------------------------------------------------------------ mirror travel (local)
  _sideOf(x) { return x > MOFF / 2 ? 1 : 0; }
  _applySide(side, force) {
    if (side === this.side && !force) return;
    this.side = side;
    const P = PAL[side];
    if (this.S[0]) this.S[0].G.visible = side === 0;
    if (this.S[1]) this.S[1].G.visible = side === 1;
    this.fog.color.setHex(P.fog); this.fog.density = P.dens;
    this.hemi.color.setHex(P.sky); this.hemi.groundColor.setHex(P.gnd); this.hemi.intensity = P.hemi;
    this.sky.mat.uniforms.uInv.value = side;
    this.ctx.fx?.setGrade?.(side ? GRADE_MIR : GRADE_REAL, force ? 0 : 0.35);
    // move the static lights to this copy
    const lxL = (x) => toWX(x, side);
    this.lEng.position.x = lxL(lx(5)); this.lBridge.position.x = lxL(0); this.lHangar.position.x = lxL(0); this.lAlarm.position.x = lxL(0);
    this.lEng.color.setHex(side ? 0xff4030 : 0x40c8ff); this.lBridge.color.setHex(side ? 0xff3020 : 0x5ab0ff);
  }
  _mirrorTravel(dt) {
    const lp = this.ctx.localPlayer, st = this.ctx.getLocalPlayer?.();
    if (!lp?.position || !st || st.downed) return;
    const pos = lp.position, side = this._sideOf(pos.x);
    if (side !== this.side) this._applySide(side, false);
    this.mirrorCd -= dt; if (this.mirrorCd > 0) return;
    const x = side ? MOFF - pos.x : pos.x;
    for (const md of MIRRORS) {
      const mx = lx(md.c) - md.in[0] * 0.6, mz = lz(md.r) - md.in[1] * 0.6;
      const along = (x - mx) * md.in[0] + (pos.z - mz) * md.in[1], lat = Math.abs(md.in[0] ? pos.z - mz : x - mx);
      if (along < 0.45 && along > -1.5 && lat < 1.5) {
        const to = 1 - side, ax = lx(md.c) + md.in[0] * 2.6, az = lz(md.r) + md.in[1] * 2.6;
        const wx = toWX(ax, to);
        const dirx = to ? -md.in[0] : md.in[0], dirz = md.in[1];
        lp.position.set(wx, pos.y, az); lp.velocity?.set?.(0, 0, 0);
        try { lp.yaw = Math.atan2(-dirx, -dirz); } catch (e) { /* */ }
        this.mirrorCd = 1.5;
        this._applySide(to, false);
        this.ctx.fx?.flash?.(to ? 0xffd0c8 : 0xc8e4ff, 0.55, 0.5); this.ctx.fx?.pulseGlitch?.(0.8, 0.7);
        this.ctx.audio?.play?.('warp', { volume: 0.45, pitch: to ? 0.6 : 1.4 });
        if (to && !this.mirrorSeen) {
          this.mirrorSeen = true; this.ctx.ui?.notify?.('The other side of the mirror.', 3);
          this._at(1.2, () => this.ctx.scare?.('whisper', { force: true }));
        }
        return;
      }
    }
  }

  // ------------------------------------------------------------------ per-frame
  _updateDoors(dt, force) {
    const w = this.ctx.world;
    for (const S of this.S) {
      if (!S) continue; let any = !!force;
      for (let j = 0; j < S.doors.length; j++) {
        const d = S.doors[j];
        const tgt = this._doorOpen(d.k) ? 1 : 0;
        if (force) d.open = tgt;
        if (d.open !== tgt) { any = true; d.open += Math.sign(tgt - d.open) * Math.min(Math.abs(tgt - d.open), dt * 0.9); if (Math.abs(d.open - tgt) < 1e-3) d.open = tgt; }
        // collider: present while not (nearly) open
        const shut = d.open < 0.6;
        if (shut && d.box == null && w) d.box = this._addBox?.(S.side, d.x - (d.ns ? 2 : 0.3), 0, d.z - (d.ns ? 0.3 : 2), d.x + (d.ns ? 2 : 0.3), 6, d.z + (d.ns ? 0.3 : 2));
        else if (!shut && d.box != null && w) { try { w.removeBox(d.box); } catch (e) { /* */ } d.box = null; if (!force && S.side === this.side) this.ctx.audio?.play?.('door', { position: this.V(d.c, d.r, S.side, 1.5), volume: 0.8 }); }
        if (any) {
          const o = d.open * d.open * (3 - 2 * d.open);
          for (let s = 0; s < 2; s++) {
            const sg = s ? 1 : -1, off = sg * (1.0 + o * 1.95);
            this._m.makeRotationY(d.ns ? 0 : Math.PI / 2);
            this._m.setPosition(d.ns ? d.x + off : d.x, 0, d.ns ? d.z : d.z + off);
            S.doorMesh.setMatrixAt(j * 2 + s, this._m);
          }
        }
      }
      if (any) S.doorMesh.instanceMatrix.needsUpdate = true;
    }
  }
  _updateBars(t) {
    const S = this.S[this.side]; if (!S?.bars) return;
    const real = this.side === 0, P = PAL[this.side];
    const pt = this.powerT < -50 ? 99 : t - this.powerT;
    const band = (t * 0.06) % 1.4 - 0.2;
    const arr = S.bars.instanceColor.array, rf = this._rf;
    // finale pulse: hard ~1 Hz on/off, or a slow smooth swell with Reduce flashing (computed once, not per bar)
    const cp = this.course ? (rf ? 0.55 + 0.25 * Math.sin(t * 1.6) : 0.35 + 0.65 * (Math.sin(t * 6) > 0 ? 1 : 0.2)) : 1;
    for (let i = 0; i < S.barData.length; i++) {
      const b = S.barData[i];
      let v;
      if (real && !this.breaker) v = 0;
      else {
        const on = real ? clamp01((pt - b.dz * 3.2) / 0.25) : 1;
        v = (b.alive ? 1 : 0.03) * on;
        if (b.flick) v *= rf ? 0.45 : (Math.sin(t * 23 + b.ph) > 0.2 || Math.random() < 0.1) ? 1 : 0.08; // fast flicker -> steady dim tube
        const dd = Math.abs(b.dz - band); if (dd < 0.08) v *= 0.1 + dd * 10; // dark wave running hangar-wards
        v *= cp;
      }
      arr[i * 3] = P.bar[0] * v; arr[i * 3 + 1] = P.bar[1] * v; arr[i * 3 + 2] = P.bar[2] * v;
    }
    S.bars.instanceColor.needsUpdate = true;
  }

  update(dt) {
    const ctx = this.ctx; if (!this.root) return;
    dt = Math.min(dt, 0.1); this.t += dt; const t = this.t;
    this._rf = !!ctx.settings?.reduceFlashing;
    // timers (no per-frame arrays: swap-remove due entries, then run them)
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const x = this.timers[i]; if (x.t > t) continue;
      this.timers[i] = this.timers[this.timers.length - 1]; this.timers.pop();
      try { x.fn(); } catch (e) { console.error('[L6] timer', e); }
    }
    try {
      this._mirrorTravel(dt);
      this._retryLoops(dt);
      if (ctx.camera) ctx.camera.getWorldPosition(this.sky.mesh.position);
      const S = this.S[this.side];
      // sky: stars move wrong in the dome / after the 4th core / during the finale
      const lp = ctx.getLocalPlayer?.(); let inDome = false;
      if (lp?.position) { const x = this.side ? MOFF - lp.position.x : lp.position.x; const c = Math.round(x / CELL + OX), r = Math.round(lp.position.z / CELL + OZ); inDome = ch(c, r) === 'o'; }
      const wantWrong = (inDome ? 0.9 : 0.2) + (this.cores[3] ? 0.6 : 0) + (this.course ? 1.2 : 0) + (this.wrongBoost || 0);
      this.wrongBoost = Math.max(0, (this.wrongBoost || 0) - dt * 0.1);
      this.wrong += (wantWrong - this.wrong) * Math.min(1, dt * 0.5);
      this.sky.mat.uniforms.uWrong.value = this.wrong; this.sky.mat.uniforms.uTime.value = t;
      // power state (real copy): emergency red until the breaker, then cold blue strips
      const pt = this.powerT < -50 ? 99 : t - this.powerT, pw = this.breaker ? clamp01((pt - 1) / 3) : 0;
      if (S) {
        const M = S.M;
        if (this.side === 0) {
          M.wall.emissive.setHex(this.breaker && pt > 1 ? PAL[0].emi : 0xff2010);
          M.wall.emissiveIntensity = this.breaker ? 0.12 + 0.4 * pw * (0.85 + 0.15 * Math.sin(t * 13)) : 0.14 + 0.06 * Math.sin(t * 2);
          M.ceil.emissiveIntensity = 0.35 * pw;
          M.shaft.uniforms.uI.value = 0.14 * pw * (!this._rf && Math.random() < 0.02 ? 0.3 : 1);
          this.lHangar.intensity = 26 * pw * (!this._rf && Math.random() < 0.015 ? 0.2 : 1);
          M.door.emissive.setHex(this.breaker ? PAL[0].emi : 0xff2010);
        } else {
          M.wall.emissiveIntensity = 0.7 + 0.25 * Math.sin(t * 1.3);
          this.lHangar.intensity = 10;
        }
        M.shaft.uniforms.uTime.value = t; M.mdoor.uniforms.uTime.value = t;
        if (this.course) { M.wall.emissive.setHex(0xff1a10); M.wall.emissiveIntensity = this._rf ? 0.45 + 0.2 * Math.sin(t * 1.6) : 0.3 + 0.5 * (Math.sin(t * 6) > 0 ? 1 : 0); }
        // reactor + glow pulses
        this.surge = Math.max(0, (this.surge || 0) - dt);
        M.glow.emissiveIntensity = 2.2 + 0.5 * Math.sin(t * 3) + this.surge * 2;
        this.lEng.intensity = (this.breaker || this.side ? 18 : 6) + Math.sin(t * 7) * 3 + this.surge * 30;
        if (S.reactor) S.reactor.rotation.y += dt * 0.6;
        S.dust.position.y = Math.sin(t * 0.2) * 0.25; S.dust.position.x = Math.sin(t * 0.11) * 0.3;
        // medbay bodies sit up
        for (const b of S.bodies) if (b.ang !== b.target) { b.ang += Math.sign(b.target - b.ang) * Math.min(Math.abs(b.target - b.ang), dt * 3.2); b.piv.rotation.x = b.ang; if (b.ang === b.target && this.side === 0) b.piv.rotation.z = 0.25; }
        // helm screen
        if (S.helmScreen) S.helmScreen.visible = this.uploaded || Math.sin(t * 2) > 0;
      }
      // next-core beacon light
      const next = !this.breaker ? -2 : this.cores.indexOf(false);
      if (next >= 0) { const bk = this.S[CORES[next].side]?.banks[next]; if (bk) { bk.g.getWorldPosition(this.lCore.position); this.lCore.position.y = 1.4; } this.lCore.intensity = 6 + 3 * Math.sin(t * 4); }
      else if (next === -2) { this.lCore.position.set(toWX(lx(3) - 1, 0), 1.6, lz(19)); this.lCore.intensity = 5 + 3 * Math.sin(t * 5); this.lCore.color.setHex(0xff3020); }
      else this.lCore.intensity = 0;
      if (next >= 0) this.lCore.color.setHex(0x5fe8ff);
      // finale alarm light
      if (this.course) { this.lAlarm.intensity = this._rf ? 30 + 8 * Math.sin(t * 2) : 30 + 25 * Math.sin(t * 7); this.lAlarm.position.z = lz(2) + Math.sin(t * 3) * 4; } else this.lAlarm.intensity = 0;
      this.lBridge.intensity = this.uploaded ? 16 : 8;
      // bars
      this.barT -= dt; if (this.barT <= 0) { this.barT = 1 / 15; this._updateBars(t); }
      this._updateDoors(dt, false);
      // mirror figure: visible in the reflection a few seconds, gone once you turn around
      if (this.figShow) {
        this.figT += dt; const y = lp?.yaw ?? 0; const turned = Math.abs(Math.atan2(Math.sin(y - (this.figYaw ?? 0)), Math.cos(y - (this.figYaw ?? 0)))) > 2.0;
        if (this.figT > 4 || turned) { this.figShow = false; if (turned) { ctx.audio?.play?.('stinger', { volume: 0.7 }); ctx.scare?.('whisper', { force: true }); } }
      }
      if (this.refl) this.refl.visible = this.side === 0 && !!lp?.position && Math.abs(lp.position.x - lx(5.5)) < 14 && Math.abs(lp.position.z - lz(16)) < 12;
      for (const lo of this.logObjs || []) lo.led.visible = Math.sin(t * 5) > 0;
    } catch (e) { if (!this._warned) { this._warned = true; console.error('[L6] update visuals', e); } }

    for (const c of this.creatures) { if (!c) continue; try { c.update?.(dt); } catch (e) { if (!this._cw) { this._cw = true; console.error('[L6] creature', e); } } }

    try {
      if (ctx.isHost) {
        this.netT -= dt;
        if (this.netT <= 0 && ctx.players) { this.netT = 0.2; for (const p of ctx.players.values()) if (p && !p.downed && p.noise > 0.3 && p.position) this.onNoise(p.position, p.noise); }
        if (this.course) { this.courseT = t - this.courseStart; if (!this.completed && this.courseT >= FINALE_T) { this.completed = true; ctx.fx?.flash?.(0xffffff, 1, 2); ctx.completeLevel?.(); } }
      } else if (this.course) this.courseT += dt;
      // tension
      this.tenT -= dt;
      if (this.tenT <= 0) {
        this.tenT = 0.25; const lp = ctx.getLocalPlayer?.(); let ten = 0;
        if (lp?.position) for (const c of this.creatures) {
          if (!c?.position) continue; const st = c.state, w = (st === 'chase' || st === 'attack') ? 1 : st === 'investigate' ? 0.55 : 0.22;
          const v = w * Math.max(0, 1 - c.position.distanceTo(lp.position) / 26); if (v > ten) ten = v;
        }
        ctx.audio?.setTension?.(Math.min(1, ten + (this.course ? 0.45 : 0) + (this.side ? 0.15 : 0)));
      }
      // objective from state (every peer)
      const n = this._nCores();
      // P3 only works on the real ship: tell a player still on the mirror side to cross back first
      const back = this.side ? 'Go back through a mirror. ' : '';
      const obj = !this.breaker ? 'Restore main power: hangar control room'
        : n < 4 ? CORE_OBJ[n] : !this.uploaded ? back + 'Upload the cores at the bridge memory bank'
          : !this.course ? back + 'Set course for Earth at the helm'
            : `Hold the bridge — main burn in ${Math.max(0, Math.ceil(FINALE_T - 3.5 - this.courseT))}s`;
      if (obj !== this.lastObj) { this.lastObj = obj; ctx.ui?.setObjective?.(obj); }
      if (this.subT > 0) this.subT -= dt;
      else if (this.subQ.length) { const [who, text, sec] = this.subQ.shift(); ctx.ui?.subtitle?.(who, text, sec); ctx.audio?.speak?.(sec * 0.7); this.subT = sec + 0.35; }
    } catch (e) { if (!this._lw) { this._lw = true; console.error('[L6] update logic', e); } }
  }

  // ------------------------------------------------------------------ audio loop proxy (retries until audio is unlocked)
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
    try {
      const h = this.ctx.audio?.loop?.(rec.name, { position: rec.pos, volume: rec.vol });
      const inert = !h || typeof h.setVolume !== 'function' || String(h.setVolume).replace(/\s/g, '').length < 40;
      if (inert) { try { h?.stop?.(0); } catch (e) { /* */ } rec.h = null; } else rec.h = h;
    } catch (e) { rec.h = null; }
  }
  _retryLoops(dt) {
    if (!this._loopsMade) {
      this._loopsMade = true;
      this._loop('engine_hum', this.V(5, 8, 0, 1.5), 0.5); this._loop('steam', this.V(4, 6, 0, 2), 0.25);
      this._loop('fluorescent', this.V(20, 13, 0, 3), 0.35); this._loop('fluorescent', this.V(5, 13, 0, 3), 0.3);
      this._loop('engine_hum', this.V(5, 8, 1, 1.5), 0.5); this._loop('creature_breath', this.V(20, 13, 1, 1.2), 0.3);
      this._loop('wind', this.V(20.5, 7, 0, 3), 0.2); this._loop('beacon', this.V(0, 1, 0, 1.5), 0.2);
    }
    this.loopRetryT -= dt; if (this.loopRetryT > 0) return; this.loopRetryT = 2;
    for (const rec of this.loopRecs) if (!rec.h && !rec.stopped) this._tryLoop(rec);
  }

  // ------------------------------------------------------------------ net + save
  getState() {
    return {
      br: this.breaker, co: this.cores.slice(), up: this.uploaded, cs: this.course, ct: Math.round(this.courseT * 10) / 10,
      su: this.sat.map((v) => (v ? 1 : 0)), ic: this.intercomDone,
      cr: this.creatures.map((c) => { try { return c?.getNetState?.() ?? null; } catch (e) { return null; } }),
    };
  }
  applyState(s) {
    if (!s) return;
    try {
      if (s.br && !this.breaker) this._setBreaker(false);
      if (Array.isArray(s.co)) s.co.forEach((v, i) => { if (v && !this.cores[i]) this._takeCore(i, false); });
      if (s.up && !this.uploaded) this._upload();
      if (s.cs && !this.course) this._startCourse(false);
      if (s.cs && Number.isFinite(+s.ct)) this.courseT = +s.ct;
      if (Array.isArray(s.su)) s.su.forEach((v, i) => { if (v && !this.sat[i]) { this.sat[i] = true; const b = this.S[0]?.bodies[i]; if (b) b.target = 1.15; } });
      if (s.ic) this.intercomDone = true;
      this._syncCreatures();
      if (Array.isArray(s.cr)) s.cr.forEach((cs, i) => { const c = this.creatures[i]; if (c && cs != null) { try { c.setNetState?.(cs); } catch (e) { /* */ } } });
    } catch (e) { console.error('[L6] applyState', e); }
  }
  getSaveData() { return { br: this.breaker, co: this.cores.slice(), up: this.uploaded, cs: this.course }; }

  dispose() {
    this._disposed = true; this.timers.length = 0;
    for (const rm of this.trigs) { try { rm(); } catch (e) { /* */ } }
    this.trigs.length = 0;
    for (const l of this.loops) { try { l?.stop?.(0.5); } catch (e) { /* */ } }
    this.loops.length = 0; this.loopRecs.length = 0;
    for (const c of this.creatures) { try { c?.dispose?.(); } catch (e) { /* */ } }
    this.creatures.length = 0;
    try { this.ctx.fx?.setGrade?.({ saturation: 1, exposure: 1, tint: [1, 1, 1] }); this.ctx.audio?.setTension?.(0); } catch (e) { /* */ }
    try { if (this.ctx.scene) { if (this.ctx.scene.fog === this.fog) this.ctx.scene.fog = null; if (this.ctx.scene.background === this.fog?.color) this.ctx.scene.background = null; } } catch (e) { /* */ }
    try { this.refl?.dispose?.(); } catch (e) { /* */ }
    if (this.root) { this.root.parent?.remove(this.root); try { this.root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); } catch (e) { /* */ } }
    for (const d of this.disp) { try { d?.dispose?.(); } catch (e) { /* */ } }
    this.disp.length = 0; this.root = null;
  }
}
