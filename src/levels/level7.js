// CHAPTER VII — HOMECOMING (owner: L7)
// "Earth": Halden, a small foggy town at night. Empty and silent except phones ringing inside houses; Hollows stand in
// yards and rooms facing the walls. Phase 1: restore power at the east substation (3 breakers, each lights a district,
// wakes its hollows). Phase 2: the tower gate is locked — the key is in St. Brigid's vestry; a ringing phone there speaks
// the crew's names, then the vestry unlocks; taking the key blacks the whole town out. Phase 3: unlock the tower on the
// hill, climb the caged stair, transmit (hold E 5 s) → the sky tears open like skin: it is an eye. It was never Earth.
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { GroundMist } from './l1/env.js';
import { mulberry32, sidingTex, shingleTex, roadTex, puddleTex, groundTex, concreteTex, litWindowTex, darkWindowTex, sheerTex,
  silhouetteTex, stainedTex, chainTex, signTex, glowTex, coneTex, barkTex, steelTex } from './l7/tex.js';
import { buildSky, Drizzle } from './l7/sky.js';
import { P, paint, rod, mergeList, gableGeo, addHouse, addCar, treeGeo, streetlightGeo, powerPoleGeo, catenary, towerLattice } from './l7/town.js';

const FOG = 0x151b23;
const GRADE = { saturation: 0.7, exposure: 1.04, tint: [0.9, 0.98, 1.1] };
const GRADE_RED = { saturation: 0.95, exposure: 1.08, tint: [1.18, 0.86, 0.84] };
const SODIUM = 0xffa246;
const TOWER = { x: 0, z: -122 };
const CHURCH = { x0: -98, x1: -74, z0: -26, z1: -14, h: 7 };
const GAS = { x: 19, z: 70 };
const SUB = { x0: 86, x1: 114, z0: -6, z1: 24 };
const DNAME = ['EAST', 'CENTRAL', 'WEST'];                       // breaker i powers district i
const distOf = (x) => (x > 22 ? 0 : x < -22 ? 2 : 1);
const BREAKERS = [{ x: 94, z: -3.2 }, { x: 100, z: -3.2 }, { x: 106, z: -3.2 }];
const EW = [-40, 10, 58], NS = [-52, 0, 52];
const ROADS = [
  { a: [0, 150], b: [0, -113.5], w: 9 },
  { a: [-98, -40], b: [96, -40], w: 8 }, { a: [-98, 10], b: [88, 10], w: 8 }, { a: [-98, 58], b: [96, 58], w: 8 },
  { a: [-52, -64], b: [-52, 82], w: 7 }, { a: [52, -64], b: [52, 82], w: 7 },
];
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function H(x, z) {
  const ex = Math.max(0, Math.abs(x) - 120), ezS = Math.max(0, z - 92), ezN = Math.max(0, -z - 70);
  const m = sm(0, 40, Math.hypot(ex, Math.max(ezS, ezN)));
  let h = (Math.sin(x * 0.029 + 1.3) * Math.cos(z * 0.024 - 0.4) * 4.5 + Math.sin(x * 0.067 + z * 0.051) * 1.6 + 3.2) * m;
  const r = Math.hypot(x - TOWER.x, z - TOWER.z);
  return h * sm(10, 40, r) + 17 * (1 - sm(8, 56, r));
}
const TY = H(TOWER.x, TOWER.z);   // tower plateau height
const DECK = TY + 20;

const LOGS = [
  { prompt: 'Play the answering machine', lines: [
    ['ANSWERING MACHINE', 'You have... one... new message.', 3],
    ['MRS. OKAFOR', "Amara, love, it's Mum. Are you still at the Control centre? Ring me back.", 5],
    ['MRS. OKAFOR', "The sky's been wrong all week. Low and close, like a ceiling. Nobody else seems to notice.", 6],
    ['MRS. OKAFOR', "And the phones keep ringing with nobody there. Just breathing. Come home soon.", 5.5],
    ['HALE', 'Okafor. Dr. Amara Okafor is Control. This is her mother\'s house. That is... statistically improbable.', 6]] },
  { prompt: 'Read the sermon', lines: [
    ['SERMON — FR. DOYLE', 'Brothers and sisters. The sky is an eye.', 3.5],
    ['SERMON — FR. DOYLE', 'It has been open over Halden all this time, and we called it heaven.', 5],
    ['SERMON — FR. DOYLE', 'It does not blink. It does not sleep. It is learning what we look like.', 5],
    ['SERMON — FR. DOYLE', 'I have locked the tower key in the vestry. Do not climb. Do not call out. When it has learned us, it will close.', 7]] },
  { prompt: 'Listen to the car radio', lines: [
    ['CONTROL (RADIO)', 'This is Okafor, Earth Control. Perihelion, if you can hear this... come home.', 5],
    ['CONTROL (RADIO)', 'This is Okafor, Earth Control. Perihelion, if you can hear this... come home.', 5],
    ['CONTROL (RADIO)', 'This is Okafor, Earth Control. Perihelion, if you can hear this... come home.', 5],
    ['HALE', 'The same eleven seconds on a loop. Identical, down to the breath. The broadcast has no point of origin.', 6]] },
  { prompt: 'Read the newspaper', lines: [
    ['HALDEN GAZETTE', '"HILL TOWER PICKS UP SIGNAL FROM BEYOND NEPTUNE. Residents report stars going out, one by one."', 7],
    ['HALE', 'Dated today. Every newspaper in this town is dated today.', 4],
    ['HALE', 'Crew... there is not a single satellite overhead. No aircraft. No other transmitters. Only this town.', 6]] },
];

export default class Level7 {
  static id = 'l7';
  static title = 'CHAPTER VII';
  static subtitle = 'HOMECOMING';

  constructor(ctx) {
    this.ctx = ctx;
    this.root = new THREE.Group(); this.root.name = 'level7';
    this.st = { br: [0, 0, 0], phone: 0, key: 0, gate: 0, tx: 0, alarm: 0 };
    this.loops = []; this.trigs = []; this.timeline = []; this.clock = 0;
    this.creatures = []; this.hollowD = []; this.boxIds = {}; this.lamps = []; this.phones = [];
    this.disposed = false; this.lastObjective = ''; this.logT = LOGS.map(() => -99);
    this.vestryOpen = false; this.churchOpen = false; this.master = 1; this.blackUntil = -1; this.finT = -1; this.lampTint = new THREE.Color(SODIUM);
    this.tension = 0; this.tensionT = 0; this.roamT = 0; this.phoneMuteUntil = 0; this.alarmT = -1; this.curtainT = -1; this.arcT = 3;
    this.doors = []; this.pulse = 0;
    this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3(); this._cam = new THREE.Vector3();
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._c = new THREE.Color(); this._e = new THREE.Euler();
    this.H = H;
  }

  // ================================================================== build
  async build(save) {
    const ctx = this.ctx;
    this.low = ctx.quality === 'low';
    ctx.scene.add(this.root);
    this.R = mulberry32(0x4A1DE7);      // layout (same on every peer)
    this.TR = mulberry32(0x7E57);       // texture painting
    this.B = { walls: [], roofs: [], trim: [], dark: [], lit: [], stained: [], steel: [], chain: [], body: [], glass: [], concrete: [], boxes: [] };
    const steps = ['_env', '_terrain', '_roads', '_houses', '_church', '_gas', '_substation', '_tower', '_lamps', '_poles', '_cars', '_trees', '_fences',
      '_signs', '_merge', '_logs', '_colliders'];
    for (const s of steps) { try { this[s](); } catch (e) { console.error('[L7] build step failed', s, e); } }
    try {
      const mod = await import('../creatures/creatures.js');
      this.createCreature = mod.createCreature || mod.default || null;
    } catch (e) { console.warn('[L7] creatures unavailable', e); this.createCreature = null; }
    if (this.disposed) return;
    try { this._spawnHollows(); } catch (e) { console.error('[L7] hollows', e); }
    try { this._triggers(); } catch (e) { console.error('[L7] triggers', e); }
    try { this._audio(); } catch (e) { console.error('[L7] audio', e); }

    const sv = save && typeof save === 'object' ? (Array.isArray(save.br) ? save : (save.levelSave && Array.isArray(save.levelSave.br) ? save.levelSave : null)) : null;
    if (sv) {
      sv.br.forEach((v, i) => { if (v) this._applyBreaker(i, true); });
      if (sv.phone) this._applyPhone(null, true);
      if (sv.key) this._applyKey(true);
      if (sv.gate) this._applyGate(true);
      if (sv.alarm) this.st.alarm = 1;
      // hollows of districts already powered (and all of them after the blackout) were awake when the checkpoint was taken
      this.creatures.forEach((c, i) => { const d = this.hollowD[i]; if (c && (this.st.key || (d < 3 && this.st.br[d]))) c.wakeR = this.st.key ? 14 : 12; });
      const n = this.st.br.filter(Boolean).length;
      this._at(2, () => ctx.ui?.subtitle?.('HALE', this.st.gate ? 'Gate is open. Climb. Transmit.' : this.st.key ? 'You have the key. The tower, on the hill.' : n >= 3 ? 'Power is holding. The key is in the church.' : `Grid at ${n} of 3. Keep going.`, 4));
    } else this._intro();
    // dev preview (screenshots): ?test&l7=power|key|gate|sky pre-applies progress silently
    try {
      const q = new URLSearchParams(location.search), dbg = q.has('test') ? q.get('l7') : null;
      if (dbg) {
        [0, 1, 2].forEach((i) => this._applyBreaker(i, true));
        if (dbg !== 'power') this._applyKey(true);
        if (dbg === 'gate' || dbg === 'sky') this._applyGate(true);
        if (dbg === 'sky') { this.st.tx = 1; this.finT = 9.5; this._noComplete = true; ctx.fx?.setGrade?.(GRADE_RED); }
        this.timeline.length = 0;
      }
    } catch (e) { /* */ }
    ctx.scareDirector = { enabled: true, minGap: 60, maxGap: 140 };
    if (!this._noComplete) ctx.fx?.setGrade?.(GRADE);
    this._syncInteract();
    this._refreshObjective(true);
  }

  _intro() {
    const ctx = this.ctx;
    const sub = (t, s, txt, d) => this._at(t, () => { ctx.ui?.subtitle?.(s, txt, d); ctx.audio?.speak?.(d * 0.6); });
    sub(2.5, 'HALE', 'Gravity, one g. Air, breathable. Coordinates... Earth. Northern hemisphere. We are home.', 5.5);
    sub(8.5, 'HALE', 'No traffic. No voices. No lights. But every phone in this town is ringing.', 5);
    sub(14, 'HALE', 'The radio tower on the hill can reach Control. The grid is dead. There is a substation on the east edge of town.', 6.5);
    this._at(21, () => ctx.ui?.notify?.('Head east to the substation. [F] flashlight', 5));
  }

  // ------------------------------------------------------------------ environment
  _env() {
    const ctx = this.ctx;
    this.fogBase = new THREE.Color(FOG); this.fogRed = new THREE.Color(0x2a070a);
    this.fog = new THREE.FogExp2(FOG, 0.024);
    ctx.scene.fog = this.fog;
    ctx.scene.background = this.fog.color;
    this.hemi = new THREE.HemisphereLight(0x4a5a72, 0x100f0d, 0.42);
    this.root.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0x7a8cb0, 0.16);
    this.moon.position.set(-60, 120, 40); this.root.add(this.moon, this.moon.target);
    this.sky = buildSky(ctx.camera, FOG);
    this.sky.U.uHorizon.value = this.fog.color;
    this.root.add(this.sky.mesh);
    const pl = (c, i, d, x, y, z) => { const l = new THREE.PointLight(c, i, d, 1.7); l.position.set(x, y, z); l.castShadow = false; this.root.add(l); return l; };
    this.roam = [0, 1, 2].map(() => ({ l: pl(SODIUM, 0, 30, 0, -50, 0), idx: -1 }));
    this.gasLight = pl(0xd6ffe6, 26, 24, GAS.x, 4.4, GAS.z);
    this.churchLight = pl(0xff9a48, 3.2, 18, -92.6, 2.0, -20);   // candle-warm, kept off the white back wall (was blowing out)
    this.redLight = pl(0xff1a10, 0, 26, TOWER.x, DECK + 4, TOWER.z);
    this.mist = new GroundMist(H, this.low ? 20 : 36, Math.random);
    this.mist.mat.uniforms.opacity.value = 0.55;
    this.drizzle = new Drizzle(this.low ? 450 : 900);
    this.root.add(this.mist.mesh, this.drizzle.mesh);
    this.glowT = glowTex(0.2);
    this.glowMat = (color, opacity = 1, fog = false) => new THREE.SpriteMaterial({ map: this.glowT, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog });
  }

  _terrain() {
    const size = 300, seg = this.low ? 110 : 150;
    const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = H(x, z);
      p.setY(i, y);
      const ex = Math.max(0, Math.abs(x) - 100), ez = Math.max(0, z - 80, -z - 64);
      const field = sm(0, 25, Math.hypot(ex, ez));
      const n = 0.5 + 0.5 * Math.sin(x * 0.13 + Math.sin(z * 0.09) * 2) * Math.cos(z * 0.11);
      const k = 0.75 + 0.35 * n;
      col[i * 3] = (0.34 + field * 0.08) * k; col[i * 3 + 1] = (0.34 + field * 0.1) * k; col[i * 3 + 2] = (0.3 + field * 0.02) * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const t = groundTex(this.TR); t.repeat.set(size / 8, size / 8);
    const mat = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.95, metalness: 0 });
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = 'l7_terrain';
    this.root.add(m);
  }

  _roads() {
    const pos = [], uv = [], idx = [];
    ROADS.forEach((r, ri) => {
      const ax = r.a[0], az = r.a[1], bx = r.b[0], bz = r.b[1];
      const len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / len, tz = (bz - az) / len, nx = -tz, nz = tx;
      const n = Math.max(2, Math.ceil(len / 2)), lift = 0.05 + (Math.abs(tx) > 0.5 ? 0 : 0.012);
      const base = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        const d = len * i / n, cx = ax + tx * d, cz = az + tz * d;
        for (const s of [-1, 1]) {
          const x = cx + nx * s * r.w / 2, z = cz + nz * s * r.w / 2;
          pos.push(x, Math.max(H(x, z), H(cx, cz)) + lift, z); uv.push(s < 0 ? 0 : 1, d / 12);
        }
        if (i < n) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: roadTex(this.TR), roughnessMap: puddleTex(this.TR), roughness: 0.85, metalness: 0.08, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    mat.roughnessMap.repeat.set(1, 1);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = 'l7_roads';
    this.root.add(m);
    // sidewalks along the east-west streets (split at the crossings) + the church path
    const C = this.B.concrete;
    for (const zc of EW) for (const s of [-1, 1]) {
      const z = zc + s * 5.1, cuts = [-98];
      for (const x of NS) cuts.push(x - (x === 0 ? 6.6 : 5.6), x + (x === 0 ? 6.6 : 5.6));
      cuts.push(zc === 10 ? 86 : 96);
      for (let i = 0; i < cuts.length; i += 2) {
        const x0 = cuts[i], x1 = cuts[i + 1]; if (x1 - x0 < 1) continue;
        C.push(P(new THREE.BoxGeometry(x1 - x0, 0.16, 2.2), 0x8a8a84, (x0 + x1) / 2, 0.08, z, 0, 0, 0, 1, 1, 1, 1 / 3));
        this.B.boxes.push([x0, -1, z - 1.1, x1, 0.16, z + 1.1]);
      }
    }
    C.push(P(new THREE.BoxGeometry(17.5, 0.1, 3), 0x8a8a84, -65.2, 0.05, -20, 0, 0, 0, 1, 1, 1, 1 / 3)); // church path
    C.push(P(new THREE.BoxGeometry(30, 0.08, 18), 0x6a6a66, GAS.x + 3, 0.04, GAS.z - 1, 0, 0, 0, 1, 1, 1, 1 / 3)); // gas forecourt
    C.push(P(new THREE.BoxGeometry(SUB.x1 - SUB.x0, 0.06, SUB.z1 - SUB.z0), 0x5a5a56, (SUB.x0 + SUB.x1) / 2, 0.03, (SUB.z0 + SUB.z1) / 2, 0, 0, 0, 1, 1, 1, 1 / 3));
  }

  // ------------------------------------------------------------------ houses
  _houses() {
    const R = this.R, B = this.B;
    const PAL = [0x8e9aa4, 0xb4aa92, 0x7e8a76, 0xbcbab4, 0xb09c66, 0x8a5c52, 0x7c7c7a, 0x9aa0a8, 0x6e7a86];
    const ROOF = [0x3a3634, 0x2c3034, 0x40302a, 0x2e2e2c, 0x343a3e];
    const excluded = (x, z) => (x < -64 && z > -36 && z < -4) || (x > 4 && x < 46 && z > 60 && z < 92) || (x > 76 && z > -14 && z < 32);
    const cand = [];
    for (const zc of EW) for (const s of [-1, 1]) {
      for (let x = -88; x <= 88; x += 19) {
        if (NS.some((c) => Math.abs(x - c) < 11)) continue;
        cand.push({ x, zc, s });
      }
    }
    const pick = (x, zc, s) => cand.findIndex((c) => c.x === x && c.zc === zc && c.s === s);
    const SPECIAL = { [pick(-31, 10, 1)]: 'okafor', [pick(26, -40, 1)]: 'houseB', [pick(-12, 58, -1)]: 'curtain' };
    this.houses = [];
    cand.forEach((c, i) => {
      const special = SPECIAL[i] || null;
      // every candidate consumes the same rng draws (layout identical on all peers)
      const w = 8 + R() * 3, d = 8 + R() * 2.5, fl = R() < 0.35 ? 2 : 1, ridgeX = R() < 0.55, col = PAL[(R() * PAL.length) | 0], roofCol = ROOF[(R() * ROOF.length) | 0], keep = R() < 0.8, jx = (R() - 0.5) * 3;
      if (!special && (!keep || excluded(c.x, c.zc + c.s * 15))) return;
      const hx = c.x + jx, hz = c.zc + c.s * (4 + 2.2 + 5.6 + d / 2);
      if (!special && excluded(hx, hz)) return;
      const h = { x: hx, z: hz, w, d, fl: special === 'curtain' ? 2 : special ? 1 : fl, face: -c.s, ridgeX: special ? true : ridgeX, color: special === 'okafor' ? 0x9aa6ae : col, roofCol, R, litP: special ? 0 : 0.14, enter: special === 'okafor' || special === 'houseB', noFrontUp: special === 'curtain' };
      const info = addHouse(B, h);
      this.houses.push({ ...h, ...info, special, d: d, dist: distOf(hx) });
    });
    this.okafor = this.houses.find((h) => h.special === 'okafor');
    this.houseB = this.houses.find((h) => h.special === 'houseB');
    this.curtain = this.houses.find((h) => h.special === 'curtain');
    this._interiors();
    this._curtainWindow();
  }

  _interiors() {
    const B = this.B;
    const wood = 0x4a3426, fab = 0x4a4a52;
    // --- Okafor house: armchair, side table + answering machine, standing lamp, framed photos
    const O = this.okafor;
    if (O) {
      const f = O.face, bz = O.z - f * (O.d / 2 - 0.6);  // back wall inner side
      B.trim.push(P(new THREE.BoxGeometry(1.6, 0.75, 0.8), wood, O.x - 1.2, 0.5 + 0.375, bz + f * 0.2));                 // sideboard
      this.machinePos = new THREE.Vector3(O.x - 1.2, 0.5 + 0.82, bz + f * 0.2);
      B.trim.push(P(new THREE.BoxGeometry(0.42, 0.12, 0.3), 0x18181a, this.machinePos.x, this.machinePos.y, this.machinePos.z));
      B.trim.push(P(new THREE.BoxGeometry(1.0, 0.5, 0.9), fab, O.x + 2.0, 0.75, bz + f * 1.4)); B.trim.push(P(new THREE.BoxGeometry(1.0, 0.9, 0.2), fab, O.x + 2.0, 1.2, bz + f * 1.0)); // armchair
      B.trim.push(P(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), 0x222222, O.x + 3.2, 1.25, bz + f * 0.6));
      this.lampShade = P(new THREE.CylinderGeometry(0.18, 0.3, 0.36, 12, 1, true), 0xffffff, O.x + 3.2, 2.05, bz + f * 0.6);
      for (let i = 0; i < 3; i++) B.trim.push(P(new THREE.BoxGeometry(0.5, 0.6, 0.04), 0x2a2018, O.x - 2.6 + i * 0.7, 2.1 + (i % 2) * 0.2, bz - f * 0.37));
      this.B.boxes.push([O.x - 2.0, -1, Math.min(bz, bz + f * 0.6), O.x - 0.4, 1.25, Math.max(bz, bz + f * 0.6)]);
      const red = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2010 }));
      red.position.copy(this.machinePos).add(new THREE.Vector3(0.12, 0.07, -f * 0.1)); this.root.add(red); this.machineLed = red;
      const shade = new THREE.Mesh(this.lampShade, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.1, 0.6), side: THREE.DoubleSide }));
      this.root.add(shade); this.lampShadeMesh = shade;
    }
    // --- house B: couch, TV (static glow), side table + phone
    const Hb = this.houseB;
    if (Hb) {
      const f = Hb.face, bz = Hb.z - f * (Hb.d / 2 - 0.6);
      B.trim.push(P(new THREE.BoxGeometry(2.4, 0.5, 0.9), fab, Hb.x + 1.0, 0.75, Hb.z + f * 1.6)); B.trim.push(P(new THREE.BoxGeometry(2.4, 0.8, 0.25), fab, Hb.x + 1.0, 1.15, Hb.z + f * 2.0));
      B.boxes.push([Hb.x - 0.2, -1, Math.min(Hb.z + f * 1.15, Hb.z + f * 2.15), Hb.x + 2.2, 1.0, Math.max(Hb.z + f * 1.15, Hb.z + f * 2.15)]);
      B.trim.push(P(new THREE.BoxGeometry(1.4, 0.6, 0.5), wood, Hb.x + 1.0, 0.8, bz));
      B.trim.push(P(new THREE.BoxGeometry(1.0, 0.7, 0.4), 0x111111, Hb.x + 1.0, 1.45, bz));
      this.tvMat = new THREE.MeshBasicMaterial({ color: 0x8aa0b8 });
      const tv = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.52), this.tvMat);
      tv.position.set(Hb.x + 1.0, 1.45, bz + f * 0.21); tv.rotation.y = f > 0 ? 0 : Math.PI; this.root.add(tv);
      B.trim.push(P(new THREE.BoxGeometry(0.6, 0.7, 0.6), wood, Hb.x - 2.4, 0.85, Hb.z));
      this.ophonePos = new THREE.Vector3(Hb.x - 2.4, 1.25, Hb.z);
      B.trim.push(P(new THREE.BoxGeometry(0.26, 0.1, 0.2), 0x7a1a14, this.ophonePos.x, this.ophonePos.y, this.ophonePos.z));
      B.trim.push(P(new THREE.CapsuleGeometry(0.035, 0.18, 3, 6), 0x7a1a14, this.ophonePos.x, this.ophonePos.y + 0.08, this.ophonePos.z, 0, 0, Math.PI / 2));
    }
  }

  // the upstairs window where something stands behind the curtain
  _curtainWindow() {
    const C = this.curtain;
    if (!C) return;
    const f = C.face, wy = 0.5 + 1.55 + 2.9, fz = C.z + f * C.d / 2;
    const xs = [C.x - C.w / 4, C.x + C.w / 4];
    this.B.trim.push(P(new THREE.BoxGeometry(1.34, 1.74, 0.1), 0xd8d4c8, xs[0], wy, fz + f * 0.03));
    this.B.dark.push(P(new THREE.BoxGeometry(1.1, 1.5, 0.14), 0xffffff, xs[0], wy, fz + f * 0.03));
    this.B.trim.push(P(new THREE.BoxGeometry(1.34, 1.74, 0.1), 0xd8d4c8, xs[1], wy, fz + f * 0.03));
    this.sheerMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: sheerTex(), emissiveIntensity: 1.7 });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.5), this.sheerMat);
    win.position.set(xs[1], wy, fz + f * 0.085); win.rotation.y = f > 0 ? 0 : Math.PI; this.root.add(win);
    this.silMat = new THREE.MeshBasicMaterial({ map: silhouetteTex(), transparent: true, opacity: 0, depthWrite: false, color: 0x000000 });
    const sil = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.5), this.silMat);
    sil.position.set(xs[1] - 0.1, wy - 0.05, fz + f * 0.09); sil.rotation.y = win.rotation.y; this.root.add(sil);
    this.curtainWin = { win, sil, x: xs[1], y: wy, z: fz + f * 0.1, f };
  }

  // ------------------------------------------------------------------ church
  _church() {
    const B = this.B, C = CHURCH, white = 0xc6c4bc, t = 0.4;
    const cz = (C.z0 + C.z1) / 2, cx = (C.x0 + C.x1) / 2, L = C.x1 - C.x0, Wd = C.z1 - C.z0;
    const wall = (x0, z0, x1, z1, y0 = 0, y1 = C.h) => {
      B.walls.push(P(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), white, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, 0, 1, 1, 1, 1 / 2.4));
      B.boxes.push([x0, y0 - 1, z0, x1, y1 + 0.3, z1]);
    };
    wall(C.x0, C.z0, C.x1, C.z0 + t); wall(C.x0, C.z1 - t, C.x1, C.z1); wall(C.x0, C.z0 + t, C.x0 + t, C.z1 - t);
    wall(C.x1 - t, C.z0 + t, C.x1, cz - 1.3); wall(C.x1 - t, cz + 1.3, C.x1, C.z1 - t);
    B.walls.push(P(new THREE.BoxGeometry(t, C.h - 3.6, 2.6), white, C.x1 - t / 2, 3.6 + (C.h - 3.6) / 2, cz, 0, 0, 0, 1, 1, 1, 1 / 2.4)); // lintel
    // floor, chancel, roof
    B.trim.push(P(new THREE.BoxGeometry(L - 0.2, 0.2, Wd - 0.2), 0x3a2a1e, cx, 0.1, cz)); B.boxes.push([C.x0, -1, C.z0, C.x1, 0.2, C.z1]);
    B.trim.push(P(new THREE.BoxGeometry(4, 0.45, 5), 0x4a3424, C.x0 + 2.2, 0.225, cz)); B.boxes.push([C.x0 + 0.2, -1, cz - 2.5, C.x0 + 4.2, 0.45, cz + 2.5]);
    B.trim.push(P(new THREE.BoxGeometry(0.5, 0.25, 5), 0x4a3424, C.x0 + 4.45, 0.125 + 0.2, cz)); B.boxes.push([C.x0 + 4.2, -1, cz - 2.5, C.x0 + 4.7, 0.32, cz + 2.5]);
    const rh = 5.2, ov = 0.5, ang = Math.atan2(rh, Wd / 2), sl = Math.hypot(Wd / 2 + ov, rh + ov * Math.tan(ang));
    for (const s of [-1, 1]) {
      const g = new THREE.BoxGeometry(L + ov * 2, 0.22, sl);
      B.roofs.push(P(g, 0x2a2a2c, cx, C.h + (rh - ov * Math.tan(ang)) / 2, cz + s * (Wd / 2 + ov) / 2, s * ang, 0, 0, 1, 1, 1, 1 / 3));
      B.walls.push(P(gableGeo(Wd, rh, 0.3), white, s < 0 ? C.x0 + 0.15 : C.x1 - 0.15, C.h, cz, 0, Math.PI / 2, 0, 1, 1, 1, 1 / 2.4));
    }
    // steeple on the front (east) end
    const sx = C.x1 - 2.0;
    B.walls.push(P(new THREE.BoxGeometry(3.6, 10.5, 3.6), white, sx, C.h + 5.25, cz, 0, 0, 0, 1, 1, 1, 1 / 2.4));
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.walls.push(P(new THREE.BoxGeometry(0.5, 3.2, 0.5), white, sx + dx * 1.55, C.h + 10.5 + 1.6, cz + dz * 1.55));
    B.trim.push(P(new THREE.BoxGeometry(3.9, 0.35, 3.9), white, sx, C.h + 13.85, cz));
    B.roofs.push(P(new THREE.ConeGeometry(2.75, 12, 4, 1), 0x2a2a2c, sx, C.h + 14 + 6, cz, 0, Math.PI / 4, 0, 1, 1, 1, 1 / 3));
    B.trim.push(P(new THREE.BoxGeometry(0.14, 2.2, 0.14), 0x8a8478, sx, C.h + 27, cz)); B.trim.push(P(new THREE.BoxGeometry(0.14, 0.14, 1.2), 0x8a8478, sx, C.h + 27.4, cz));
    B.trim.push(P(new THREE.CylinderGeometry(0.4, 0.75, 1.1, 12), 0x3a3020, sx, C.h + 11.6, cz)); // bell
    // stained-glass windows through both long walls
    for (const x of [-94, -89, -84, -79]) for (const s of [-1, 1]) {
      if (s < 0 && x < -93) continue; // vestry corner
      const z = s < 0 ? C.z0 + t / 2 : C.z1 - t / 2;
      B.stained.push(P(new THREE.BoxGeometry(1.4, 3.2, 0.6), 0xffffff, x, 3.8, z));
      B.trim.push(P(new THREE.BoxGeometry(1.8, 0.14, 0.8), white, x, 2.12, z));
    }
    // pews (instanced)
    const pewG = mergeList([P(new THREE.BoxGeometry(0.5, 0.08, 2.6), 0xffffff, 0, 0.48, 0), P(new THREE.BoxGeometry(0.08, 0.55, 2.6), 0xffffff, 0.24, 0.8, 0), P(new THREE.BoxGeometry(0.45, 0.45, 0.08), 0xffffff, 0, 0.225, -1.25), P(new THREE.BoxGeometry(0.45, 0.45, 0.08), 0xffffff, 0, 0.225, 1.25)]);
    const pews = [];
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
      const x = -90.2 + i * 1.65, z = cz + s * 2.6;
      if (i === 7 && s > 0) continue; // the hollow stands here
      pews.push([x, z]);
      B.boxes.push([x - 0.28, -1, z - 1.3, x + 0.3, 1.0, z + 1.3]);
    }
    const pm = new THREE.InstancedMesh(pewG, new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.6, vertexColors: true }), pews.length);
    pews.forEach(([x, z], i) => { this._m.makeTranslation(x, 0.2, z); pm.setMatrixAt(i, this._m); });
    pm.castShadow = true; pm.receiveShadow = true; this.root.add(pm);
    // altar, cross, candles, lectern
    B.trim.push(P(new THREE.BoxGeometry(1.1, 1.0, 2.4), 0xd0c8b8, C.x0 + 2.0, 0.95, cz)); B.boxes.push([C.x0 + 1.45, -1, cz - 1.2, C.x0 + 2.55, 1.45, cz + 1.2]);
    B.trim.push(P(new THREE.BoxGeometry(0.2, 3.6, 0.3), 0x3a2418, C.x0 + t + 0.15, 3.9, cz)); B.trim.push(P(new THREE.BoxGeometry(0.2, 0.3, 1.8), 0x3a2418, C.x0 + t + 0.15, 4.7, cz));
    this.flames = [];
    const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.3, 0.5) });
    for (let i = 0; i < 6; i++) {
      const z = cz - 1.0 + i * 0.4, h = 0.25 + (i % 3) * 0.1;
      B.trim.push(P(new THREE.CylinderGeometry(0.035, 0.035, h, 8), 0xe8e0d0, C.x0 + 2.0, 1.45 + h / 2, z));
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), flameMat); fl.scale.set(1, 2, 1); fl.position.set(C.x0 + 2.0, 1.45 + h + 0.05, z); this.root.add(fl); this.flames.push(fl);
    }
    this.lecternPos = new THREE.Vector3(-92.2, 1.4, cz - 2.6);
    B.trim.push(P(new THREE.BoxGeometry(0.5, 1.2, 0.5), 0x4a3222, this.lecternPos.x, 0.8, this.lecternPos.z)); B.trim.push(P(new THREE.BoxGeometry(0.7, 0.06, 0.6), 0x4a3222, this.lecternPos.x, 1.42, this.lecternPos.z, 0, 0, 0.25));
    B.trim.push(P(new THREE.BoxGeometry(0.4, 0.02, 0.3), 0xd8d0b8, this.lecternPos.x, 1.47, this.lecternPos.z, 0, 0, 0.25));
    B.boxes.push([this.lecternPos.x - 0.3, -1, this.lecternPos.z - 0.3, this.lecternPos.x + 0.3, 1.4, this.lecternPos.z + 0.3]);
    // the church phone (on a little table by the chancel steps)
    this.cphonePos = new THREE.Vector3(-92.4, 1.08, cz + 3.3);
    B.trim.push(P(new THREE.BoxGeometry(0.6, 0.85, 0.6), 0x3a2a1e, this.cphonePos.x, 0.62, this.cphonePos.z)); B.boxes.push([this.cphonePos.x - 0.3, -1, this.cphonePos.z - 0.3, this.cphonePos.x + 0.3, 1.0, this.cphonePos.z + 0.3]);
    B.trim.push(P(new THREE.BoxGeometry(0.28, 0.1, 0.22), 0x111111, this.cphonePos.x, this.cphonePos.y, this.cphonePos.z));
    this.handset = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.18, 3, 6), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 }));
    this.handset.rotation.z = Math.PI / 2; this.handset.position.set(this.cphonePos.x, this.cphonePos.y + 0.08, this.cphonePos.z); this.root.add(this.handset);
    // vestry (south-west corner), locked until the phone is answered
    const vx = -94.4, vz = -23.0;
    wall(C.x0 + t, vz - 0.12, vx + 0.12, vz + 0.12, 0.2, 3.4);
    wall(vx - 0.12, C.z0 + t, vx + 0.12, -25.0, 0.2, 3.4); wall(vx - 0.12, -23.8, vx + 0.12, vz - 0.12, 0.2, 3.4);
    B.walls.push(P(new THREE.BoxGeometry(0.24, 1.2, 1.2), white, vx, 2.8, -24.4, 0, 0, 0, 1, 1, 1, 1 / 2.4));
    this.vestryDoor = this._door(vx, 0.2, -25.0, 1.2, 2.2, 0.08, 0x3a2418, 'z', 1);
    this.boxIds.vestry = this._dynBox([vx - 0.1, -1, -25.0, vx + 0.1, 2.4, -23.8]);
    this.keyPos = new THREE.Vector3(-96.6, 1.02, -24.4);
    B.trim.push(P(new THREE.BoxGeometry(0.8, 0.8, 0.6), 0x3a2a1e, this.keyPos.x, 0.6, this.keyPos.z)); B.boxes.push([this.keyPos.x - 0.4, -1, this.keyPos.z - 0.3, this.keyPos.x + 0.4, 1.0, this.keyPos.z + 0.3]);
    const key = new THREE.Group();
    const km = new THREE.MeshStandardMaterial({ color: 0xc8a040, metalness: 0.9, roughness: 0.3, emissive: 0x3a2808 });
    key.add(new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 12), km));
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.022), km); shaft.position.x = 0.12; key.add(shaft);
    key.position.copy(this.keyPos); key.rotation.x = -Math.PI / 2; this.root.add(key); this.keyMesh = key;
    const kg = new THREE.Sprite(this.glowMat(0xffc060, 0.5, true)); kg.scale.setScalar(0.6); kg.position.copy(this.keyPos); this.root.add(kg); this.keyGlow = kg;
    // front doors (double), open when power returns
    this.churchDoors = [this._door(C.x1 - 0.2, 0, cz - 1.3, 1.3, 3.5, 0.12, 0x2a1810, 'z', 1, -1), this._door(C.x1 - 0.2, 0, cz + 1.3, 1.3, 3.5, 0.12, 0x2a1810, 'z', -1, -1)];
    this.boxIds.church = this._dynBox([C.x1 - 0.4, -1, cz - 1.3, C.x1 + 0.1, 3.6, cz + 1.3]);
  }

  // hinged door panel: pivot at (x,y,z); extends `w` along axis ('x'|'z') in direction dir; swing sign = open direction
  _door(x, y, z, w, h, th, color, axis, dir, swing = 1) {
    const piv = new THREE.Group(); piv.position.set(x, y, z);
    const m = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? w : th, h, axis === 'x' ? th : w), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
    if (axis === 'x') m.position.set(dir * w / 2, h / 2, 0); else m.position.set(0, h / 2, dir * w / 2);
    m.castShadow = true; piv.add(m); this.root.add(piv);
    const d = { piv, open: 0, target: 0, swing: swing * dir };
    this.doors.push(d);
    return d;
  }
  _dynBox(b) { return { b, id: null }; }

  // ------------------------------------------------------------------ gas station
  _gas() {
    const B = this.B, gx = GAS.x, gz = GAS.z;
    B.trim.push(P(new THREE.BoxGeometry(18, 0.7, 12), 0xb8b4ac, gx, 5.4, gz));                         // canopy
    B.trim.push(P(new THREE.BoxGeometry(18.2, 0.45, 12.2), 0x8a2a22, gx, 5.85, gz));                   // red fascia band
    for (const [dx, dz] of [[-6, -3.5], [6, -3.5], [-6, 3.5], [6, 3.5]]) { B.trim.push(P(new THREE.BoxGeometry(0.45, 5.1, 0.45), 0xa8a49c, gx + dx, 2.55, gz + dz)); B.boxes.push([gx + dx - 0.25, -1, gz + dz - 0.25, gx + dx + 0.25, 5.1, gz + dz + 0.25]); }
    for (const dx of [-3, 3]) {
      B.trim.push(P(new THREE.BoxGeometry(1.2, 0.25, 7), 0x8a8a84, gx + dx, 0.125, gz)); B.boxes.push([gx + dx - 0.6, -1, gz - 3.5, gx + dx + 0.6, 0.25, gz + 3.5]);
      for (const dz of [-1.8, 1.8]) { B.trim.push(P(new THREE.BoxGeometry(0.8, 1.7, 0.55), 0xb8b0a0, gx + dx, 1.1, gz + dz)); B.trim.push(P(new THREE.BoxGeometry(0.82, 0.3, 0.57), 0x8a2a22, gx + dx, 1.85, gz + dz)); B.boxes.push([gx + dx - 0.4, -1, gz + dz - 0.3, gx + dx + 0.4, 2.0, gz + dz + 0.3]); }
    }
    // tubes under the canopy
    this.tubeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.8, 1.55) });
    const tubes = [];
    for (const dx of [-4.5, 0, 4.5]) for (const dz of [-3.5, 0, 3.5]) tubes.push(P(new THREE.BoxGeometry(1.6, 0.06, 0.16), 0xffffff, gx + dx, 5.03, gz + dz));
    const tm = new THREE.Mesh(mergeList(tubes), this.tubeMat); this.root.add(tm);
    // shop
    const sx0 = 31, sx1 = 39, sz0 = 63, sz1 = 73;
    B.walls.push(P(new THREE.BoxGeometry(sx1 - sx0, 3.8, sz1 - sz0), 0xa09a8a, (sx0 + sx1) / 2, 1.9, (sz0 + sz1) / 2, 0, 0, 0, 1, 1, 1, 1 / 2.4));
    B.trim.push(P(new THREE.BoxGeometry(sx1 - sx0 + 0.6, 0.5, sz1 - sz0 + 0.6), 0x8a2a22, (sx0 + sx1) / 2, 3.95, (sz0 + sz1) / 2));
    B.boxes.push([sx0, -1, sz0, sx1, 4.2, sz1]);
    B.lit.push(P(new THREE.BoxGeometry(0.1, 1.6, 5), 0xffffff, sx0 - 0.02, 1.6, 68.5));
    B.trim.push(P(new THREE.BoxGeometry(0.1, 2.2, 1.1), 0x1a1a1a, sx0 - 0.02, 1.1, 65));
    // pole sign
    B.steel.push(P(new THREE.CylinderGeometry(0.18, 0.2, 9, 8), 0x6a6a6a, 6.6, 4.5, 80)); B.boxes.push([6.4, -1, 79.8, 6.8, 9, 80.2]);
    this.gasSignMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: signTex(['GAS', ['REGULAR  4.19', 'bold 44px monospace']], { bg: '#7a1a14', fg: '#ffe8c8', border: '#ffd8a0', font: 'bold 120px Arial, sans-serif', glow: true, R: this.TR }), emissiveIntensity: 0.9 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.8, 0.3), this.gasSignMat); sign.position.set(6.6, 9.2, 80); sign.rotation.y = -0.5; this.root.add(sign);
    this.gasSign = sign;
  }

  // ------------------------------------------------------------------ substation
  _substation() {
    const B = this.B, S = SUB;
    // chain-link fence with a gate gap on the west side
    const fence = (x0, z0, x1, z1, h = 3) => {
      const len = Math.hypot(x1 - x0, z1 - z0), g = new THREE.PlaneGeometry(len, h);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 0.9, uv.getY(i) * h / 0.9);
      B.chain.push(P(g, 0xffffff, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, 0, -Math.atan2(z1 - z0, x1 - x0), 0));
      const n = Math.ceil(len / 3);
      for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; B.steel.push(P(new THREE.CylinderGeometry(0.05, 0.05, h + 0.3, 6), 0x7a7e82, x, (h + 0.3) / 2, z)); }
      B.steel.push(rod(new THREE.Vector3(x0, h, z0), new THREE.Vector3(x1, h, z1), 0.035, 0x7a7e82));
      const t = 0.1;
      B.boxes.push([Math.min(x0, x1) - t, -1, Math.min(z0, z1) - t, Math.max(x0, x1) + t, h + 0.3, Math.max(z0, z1) + t]);
    };
    fence(S.x0, S.z0, S.x1, S.z0); fence(S.x0, S.z1, S.x1, S.z1); fence(S.x1, S.z0, S.x1, S.z1);
    fence(S.x0, S.z0, S.x0, 6.6); fence(S.x0, 13.4, S.x0, S.z1);
    // transformers with cooling fins and bushings
    const trans = [[97, 14], [106.5, 12], [97, 4.5]];
    trans.forEach(([x, z], k) => {
      B.steel.push(P(new THREE.BoxGeometry(3.4, 2.8, 2.4), 0x5a6064, x, 1.6, z, 0, 0, 0, 1, 1, 1, 1 / 2));
      B.steel.push(P(new THREE.BoxGeometry(3.8, 0.3, 2.8), 0x3a3e42, x, 0.15, z));
      for (let i = 0; i < 7; i++) B.steel.push(P(new THREE.BoxGeometry(0.06, 2.2, 0.7), 0x4a5054, x - 1.5 + i * 0.5, 1.5, z + 1.55));
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) B.steel.push(P(new THREE.CylinderGeometry(0.16 + (j % 2) * 0.06, 0.16 + (j % 2) * 0.06, 0.18, 10), 0x6a4a3a, x - 1 + i, 3.15 + j * 0.2, z - 0.4));
      B.boxes.push([x - 1.9, -1, z - 1.4, x + 1.9, 3.2, z + 1.9]);
      // gantry
      const a = new THREE.Vector3(x - 2.4, 0, z - 1.2), b = new THREE.Vector3(x + 2.4, 0, z - 1.2);
      B.steel.push(rod(a, a.clone().setY(6.5), 0.1, 0x7a7e82, 6)); B.steel.push(rod(b, b.clone().setY(6.5), 0.1, 0x7a7e82, 6));
      B.steel.push(rod(a.clone().setY(6.3), b.clone().setY(6.3), 0.08, 0x7a7e82, 6));
      for (let i = 0; i < 3; i++) B.steel.push(rod(new THREE.Vector3(x - 1 + i, 3.9, z - 0.4), new THREE.Vector3(x - 1 + i, 6.3, z - 1.2), 0.015, 0x111111, 3));
      if (k === 0) this.arcPos = new THREE.Vector3(x, 3.9, z - 0.4);
    });
    // control shed
    B.walls.push(P(new THREE.BoxGeometry(7, 3.2, 5), 0x8a8478, 109.5, 1.6, 20.5, 0, 0, 0, 1, 1, 1, 1 / 2.4));
    B.roofs.push(P(new THREE.BoxGeometry(7.6, 0.25, 5.6), 0x2e2e2c, 109.5, 3.3, 20.5));
    B.trim.push(P(new THREE.BoxGeometry(0.1, 2.1, 1.0), 0x2a2a2a, 105.98, 1.05, 20.5));
    B.boxes.push([106, -1, 18, 113, 3.4, 23]);
    // breaker cabinets: lever pivots + status lamps (animated)
    this.breakers = BREAKERS.map((p, i) => {
      B.steel.push(P(new THREE.BoxGeometry(1.4, 2.2, 0.8), 0x4e5a52, p.x, 1.1, p.z));
      B.steel.push(P(new THREE.BoxGeometry(1.5, 0.12, 0.9), 0x3a423e, p.x, 2.26, p.z));
      B.trim.push(P(new THREE.BoxGeometry(0.9, 0.12, 0.02), 0xd8d0a0, p.x, 1.9, p.z + 0.41)); // label plate
      B.boxes.push([p.x - 0.7, -1, p.z - 0.4, p.x + 0.7, 2.3, p.z + 0.4]);
      const piv = new THREE.Group(); piv.position.set(p.x + 0.35, 1.25, p.z + 0.45);
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), new THREE.MeshStandardMaterial({ color: 0x8a1a14, roughness: 0.5 }));
      lever.position.y = 0.3; piv.add(lever);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), lever.material); knob.position.y = 0.6; piv.add(knob);
      piv.rotation.x = 0.9; this.root.add(piv);
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xff2010 });
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), lampMat); lamp.position.set(p.x - 0.35, 1.6, p.z + 0.42); this.root.add(lamp);
      const anchor = new THREE.Object3D(); anchor.position.set(p.x, 1.2, p.z + 0.6); this.root.add(anchor);
      return { piv, lampMat, anchor, pos: new THREE.Vector3(p.x, 1.2, p.z + 0.5), flip: 0 };
    });
    // arc flash guide (before power): a blue spark flickers on transformer 1
    this.arc = new THREE.Sprite(this.glowMat(0x9fd8ff, 0, false)); this.arc.scale.setScalar(5); this.arc.position.copy(this.arcPos || new THREE.Vector3(97, 4, 13.6)); this.root.add(this.arc);
  }

  // ------------------------------------------------------------------ radio tower + caged stair
  _tower() {
    const B = this.B, x0 = TOWER.x, z0 = TOWER.z, y0 = TY;
    // lattice mast (merged, painted bands)
    const lat = towerLattice(x0, y0 - 0.5, z0, 66, 6.2, 0.8, 12);
    const latMesh = new THREE.Mesh(mergeList(lat), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.6, map: steelTex(this.TR) }));
    latMesh.castShadow = true; this.root.add(latMesh);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { B.concrete.push(P(new THREE.BoxGeometry(1.4, 1.2, 1.4), 0x7a7a74, x0 + dx * 6.2, y0, z0 + dz * 6.2)); B.boxes.push([x0 + dx * 6.2 - 0.7, -1 + y0, z0 + dz * 6.2 - 0.7, x0 + dx * 6.2 + 0.7, y0 + 0.6, z0 + dz * 6.2 + 0.7]); }
    // concrete core shaft (stairs wind around it)
    B.concrete.push(P(new THREE.BoxGeometry(4, 20, 4), 0x6e6e68, x0, y0 + 10, z0, 0, 0, 0, 1, 1, 1, 1 / 3));
    B.boxes.push([x0 - 2, y0 - 1, z0 - 2, x0 + 2, DECK, z0 + 2]);
    B.concrete.push(P(new THREE.BoxGeometry(8.6, 0.3, 8.6), 0x5a5a56, x0, y0 - 0.1, z0));
    // stairs: 8 flights x 10 steps (rise 0.25, run 0.4) around the core, landings at corners
    const CORN = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    const steps = [];
    for (let k = 0; k < 8; k++) {
      const c0 = CORN[k % 4], c1 = CORN[(k + 1) % 4];
      const yb = y0 + k * 2.5;
      for (let i = 0; i < 10; i++) {
        const t0 = 2 - i * 0.4, top = yb + (i + 1) * 0.25;
        let bx0, bx1, bz0, bz1;
        if (c0[1] === c1[1]) { // along x at z = c0[1]*2.8
          const xa = c0[0] * t0, xb = c0[0] * (t0 - 0.4); bx0 = Math.min(xa, xb); bx1 = Math.max(xa, xb);
          bz0 = c0[1] > 0 ? 2 : -3.6; bz1 = c0[1] > 0 ? 3.6 : -2;
        } else {
          const za = c0[1] * t0, zb = c0[1] * (t0 - 0.4); bz0 = Math.min(za, zb); bz1 = Math.max(za, zb);
          bx0 = c0[0] > 0 ? 2 : -3.6; bx1 = c0[0] > 0 ? 3.6 : -2;
        }
        steps.push([x0 + bx0, top - 0.12, z0 + bz0, x0 + bx1, top, z0 + bz1]);
      }
      if (k < 7) { // landing at the next corner
        const top = yb + 2.5, cx = c1[0], cz = c1[1];
        steps.push([x0 + (cx > 0 ? 2 : -3.6), top - 0.12, z0 + (cz > 0 ? 2 : -3.6), x0 + (cx > 0 ? 3.6 : -2), top, z0 + (cz > 0 ? 3.6 : -2)]);
      }
    }
    // deck at y0+20 (hole above the last flight, which arrives at the SE corner)
    const deck = [[-3.6, -3.6, 2, 3.6], [2, 2, 3.6, 3.6], [2, -3.6, 3.6, -2]];
    for (const [a, b, c, d] of deck) steps.push([x0 + a, DECK - 0.15, z0 + b, x0 + c, DECK, z0 + d]);
    const sm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x5a5e62, map: steelTex(this.TR), roughness: 0.5, metalness: 0.7 }), steps.length);
    steps.forEach((s, i) => {
      this._m.compose(this._v.set((s[0] + s[3]) / 2, (s[1] + s[4]) / 2, (s[2] + s[5]) / 2), this._q.identity(), this._s.set(s[3] - s[0], s[4] - s[1], s[5] - s[2]));
      sm.setMatrixAt(i, this._m);
      B.boxes.push([s[0], s[4] - 0.3, s[2], s[3], s[4], s[5]]);
    });
    sm.castShadow = true; sm.receiveShadow = true; this.root.add(sm);
    // cage: chain-link walls at +-3.6 up to the deck rail; the south side is open at the bottom (gate)
    const cage = (xa, za, xb, zb, ya, yb) => {
      const len = Math.hypot(xb - xa, zb - za), h = yb - ya, g = new THREE.PlaneGeometry(len, h);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 0.9, uv.getY(i) * h / 0.9);
      B.chain.push(P(g, 0xffffff, x0 + (xa + xb) / 2, ya + h / 2, z0 + (za + zb) / 2, 0, -Math.atan2(zb - za, xb - xa), 0));
      B.boxes.push([x0 + Math.min(xa, xb) - 0.06, ya, z0 + Math.min(za, zb) - 0.06, x0 + Math.max(xa, xb) + 0.06, yb, z0 + Math.max(za, zb) + 0.06]);
    };
    const top = DECK + 1.25;
    cage(-3.6, -3.6, 3.6, -3.6, y0, top); cage(-3.6, -3.6, -3.6, 3.6, y0, top); cage(3.6, -3.6, 3.6, 3.6, y0, top);
    cage(-3.6, 3.6, 3.6, 3.6, y0 + 2.5, top); cage(-3.6, 3.6, 2.0, 3.6, y0, y0 + 2.5);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.steel.push(rod(new THREE.Vector3(x0 + dx * 3.6, y0, z0 + dz * 3.6), new THREE.Vector3(x0 + dx * 3.6, top, z0 + dz * 3.6), 0.06, 0x6a6e72, 6));
    for (let y = y0 + 2.5; y <= top + 0.01; y += 2.5) for (let k = 0; k < 4; k++) {
      const a = CORN[k], b = CORN[(k + 1) % 4];
      B.steel.push(rod(new THREE.Vector3(x0 + a[0] * 3.6, y, z0 + a[1] * 3.6), new THREE.Vector3(x0 + b[0] * 3.6, y, z0 + b[1] * 3.6), 0.04, 0x6a6e72, 4));
    }
    // gate (SE, at the bottom): chain-link panel on a hinge
    const gp = new THREE.Group(); gp.position.set(x0 + 3.6, y0, z0 + 3.6);
    const gg = new THREE.PlaneGeometry(1.6, 2.5); const guv = gg.attributes.uv; for (let i = 0; i < guv.count; i++) guv.setXY(i, guv.getX(i) * 1.6 / 0.9, guv.getY(i) * 2.5 / 0.9);
    this.chainMat = new THREE.MeshStandardMaterial({ map: chainTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.7, color: 0x9a9ea2 });
    this.chainMat.map.repeat.set(1, 1);
    const gm = new THREE.Mesh(gg, this.chainMat); gm.position.set(-0.8, 1.25, 0); gp.add(gm);
    const gframe = new THREE.Mesh(mergeList([P(new THREE.BoxGeometry(1.6, 0.06, 0.06), 0xffffff, -0.8, 0.05, 0), P(new THREE.BoxGeometry(1.6, 0.06, 0.06), 0xffffff, -0.8, 2.45, 0), P(new THREE.BoxGeometry(0.06, 2.5, 0.06), 0xffffff, -1.6, 1.25, 0)]), new THREE.MeshStandardMaterial({ color: 0x6a6e72, metalness: 0.7, roughness: 0.4 }));
    gp.add(gframe);
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.08), new THREE.MeshStandardMaterial({ color: 0xb08a30, metalness: 0.9, roughness: 0.3 })); lock.position.set(-1.6, 1.2, 0.08); gp.add(lock); this.padlock = lock;
    this.root.add(gp);
    this.gate = { piv: gp, open: 0, target: 0, swing: -1 };
    this.doors.push(this.gate);
    this.boxIds.gate = this._dynBox([x0 + 2.0, y0 - 1, z0 + 3.5, x0 + 3.6, y0 + 2.5, z0 + 3.7]);
    this.gateAnchor = new THREE.Object3D(); this.gateAnchor.position.set(x0 + 2.8, y0 + 1.2, z0 + 4.4); this.root.add(this.gateAnchor);
    // transmitter console on the deck (player faces north while using it)
    const cx = x0 - 0.2, cz = z0 - 1.2;
    B.steel.push(P(new THREE.BoxGeometry(1.8, 1.1, 0.7), 0x3a4044, cx, DECK + 0.55, cz));
    B.steel.push(P(new THREE.BoxGeometry(1.8, 0.6, 0.12), 0x2a2e30, cx, DECK + 1.35, cz - 0.3, -0.3, 0, 0));
    B.boxes.push([cx - 0.9, DECK, cz - 0.4, cx + 0.9, DECK + 1.1, cz + 0.35]);
    this.screenMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.9, 0.6) });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.45), this.screenMat); scr.position.set(cx, DECK + 1.36, cz - 0.23); scr.rotation.x = -0.3; this.root.add(scr);
    this.txAnchor = new THREE.Object3D(); this.txAnchor.position.set(cx, DECK + 1.2, cz + 0.6); this.root.add(this.txAnchor);
    // aviation lights (fog-piercing glows)
    this.beacons = [DECK + 46.5 + 9, DECK + 30, DECK + 12].map((y, i) => {
      const s = new THREE.Sprite(this.glowMat(0xff2010, 1, false)); s.scale.setScalar(i === 0 ? 9 : 5); s.position.set(x0, y + (i === 0 ? 0 : 0), z0 + (i === 0 ? 0 : 0)); this.root.add(s);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.3, 0.2) })); b.position.copy(s.position); this.root.add(b);
      return { s, b };
    });
    // newspaper box at the foot of the hill road (lore)
    const nx = 5.6, nz = -100;
    this.paperPos = new THREE.Vector3(nx, H(nx, nz) + 1.0, nz);
    B.trim.push(P(new THREE.BoxGeometry(0.55, 1.1, 0.5), 0x1a3a6a, nx, H(nx, nz) + 0.55, nz)); B.dark.push(P(new THREE.BoxGeometry(0.4, 0.35, 0.52), 0xffffff, nx, H(nx, nz) + 0.85, nz));
    B.boxes.push([nx - 0.3, H(nx, nz) - 1, nz - 0.28, nx + 0.3, H(nx, nz) + 1.1, nz + 0.28]);
  }

  // ------------------------------------------------------------------ streetlights
  _lamps() {
    const R = this.R, L = [];
    const add = (x, z, armX, armZ) => {
      const ry = Math.atan2(-armZ, armX);
      L.push({ x, z, ry, d: distOf(x), flick: R() < 0.2, hx: x + armX * 1.95, hz: z + armZ * 1.95, lv: 0, b: -1, onAt: 1e9, ph: R() * 10 });
    };
    for (const zc of EW) { let k = 0; for (let x = -90; x <= (zc === 10 ? 84 : 92); x += 23) { k++; if (NS.some((c) => Math.abs(x - c) < 7)) continue; const s = k % 2 ? 1 : -1; add(x, zc + s * 4.6, 0, -s); } }
    for (const xc of [-52, 52]) { let k = 0; for (let z = -56; z <= 78; z += 23) { k++; if (EW.some((c) => Math.abs(z - c) < 7)) continue; const s = k % 2 ? 1 : -1; add(xc + s * 4.1, z, -s, 0); } }
    { let k = 0; for (let z = 138; z >= -104; z -= 22) { k++; if (EW.some((c) => Math.abs(z - c) < 7)) continue; const s = k % 2 ? 1 : -1; add(s * 5.1, z, -s, 0); } }
    add(-60, -16.5, 0, -1); add(88.5, 4, 0, 1); // church path, substation gate
    this.lamps = L;
    const N = L.length;
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.45, metalness: 0.6 });
    this.lampPoles = new THREE.InstancedMesh(streetlightGeo(), poleMat, N);
    this.lampBulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.06, 0.26), new THREE.MeshBasicMaterial({ color: 0xffffff }), N);
    const coneG = new THREE.CylinderGeometry(0.28, 3.6, 7.0, 20, 1, true); coneG.translate(0, -3.5, 0);
    this.coneAlpha = coneTex();
    // soft volumetric cone: fades toward the ground, at grazing silhouettes and with distance (instance color = lamp brightness)
    this.coneMat = new THREE.ShaderMaterial({
      uniforms: { opacity: { value: 0.16 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: `varying vec3 vCol; varying float vY; varying float vF; varying float vD;
        void main(){
          #ifdef USE_INSTANCING
            mat4 mm = modelMatrix * instanceMatrix;
          #else
            mat4 mm = modelMatrix;
          #endif
          vec4 wp = mm * vec4(position, 1.0);
          vec3 n = normalize(mat3(mm) * normal); vec3 v = normalize(cameraPosition - wp.xyz);
          vF = abs(dot(n, v)); vY = uv.y; vD = distance(cameraPosition, wp.xyz);
          #ifdef USE_INSTANCING_COLOR
            vCol = instanceColor;
          #else
            vCol = vec3(1.0);
          #endif
          gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform float opacity; varying vec3 vCol; varying float vY; varying float vF; varying float vD;
        void main(){ float a = vF * vF * pow(vY, 1.8) * opacity * (1.0 - smoothstep(25.0, 85.0, vD)) * smoothstep(0.5, 4.0, vD);
          gl_FragColor = vec4(vCol, a); }`,
    });
    this.lampCones = new THREE.InstancedMesh(coneG, this.coneMat, N);
    const poolG = new THREE.PlaneGeometry(11, 11); poolG.rotateX(-Math.PI / 2);
    this.poolMat = new THREE.MeshBasicMaterial({ color: 0xffffff, map: this.glowT, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.lampPools = new THREE.InstancedMesh(poolG, this.poolMat, N);
    const gpos = new Float32Array(N * 3), gcol = new Float32Array(N * 3);
    L.forEach((l, i) => {
      const y = H(l.x, l.z);
      this._m.compose(this._v.set(l.x, y, l.z), this._q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), l.ry), this._s.set(1, 1, 1));
      this.lampPoles.setMatrixAt(i, this._m);
      l.hy = y + 7.2;
      this._m.compose(this._v.set(l.hx, l.hy, l.hz), this._q, this._s.set(1, 1, 1)); this.lampBulbs.setMatrixAt(i, this._m);
      this._m.compose(this._v.set(l.hx, l.hy, l.hz), this._q.identity(), this._s.set(1, 1, 1)); this.lampCones.setMatrixAt(i, this._m);
      this._m.makeTranslation(l.hx, H(l.hx, l.hz) + 0.09, l.hz); this.lampPools.setMatrixAt(i, this._m);
      gpos[i * 3] = l.hx; gpos[i * 3 + 1] = l.hy - 0.1; gpos[i * 3 + 2] = l.hz;
      this.B.boxes.push([l.x - 0.15, y - 1, l.z - 0.15, l.x + 0.15, y + 6, l.z + 0.15]);
    });
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(gpos, 3)); gg.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
    this.glowPts = new THREE.Points(gg, new THREE.PointsMaterial({ size: 6, map: this.glowT, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: true }));
    this.glowPts.frustumCulled = false;
    this.lampPoles.castShadow = true;
    this.root.add(this.lampPoles, this.lampBulbs, this.lampCones, this.lampPools, this.glowPts);
    for (let i = 0; i < N; i++) this._lampColor(i, 0);
    this._lampsDirty = true;
  }

  _lampColor(i, b) {
    const c = this._c.copy(this.lampTint);
    this.lampBulbs.setColorAt(i, this._c.copy(c).multiplyScalar(0.06 + b * 2.6));
    this.lampCones.setColorAt(i, this._c.copy(c).multiplyScalar(b));
    this.lampPools.setColorAt(i, this._c.copy(c).multiplyScalar(b));
    const a = this.glowPts.geometry.attributes.color.array;
    a[i * 3] = c.r * b * 0.85; a[i * 3 + 1] = c.g * b * 0.85; a[i * 3 + 2] = c.b * b * 0.85;
  }

  // ------------------------------------------------------------------ power poles + wires
  _poles() {
    const pts = [], wires = [];
    // (x = 0 would plant a pole in the middle of the main road: step it onto the verge)
    for (const zc of EW) { const z = zc - 7.4; for (let x = -92; x <= (zc === 10 ? 84 : 92); x += 23) pts.push({ x: Math.abs(x) < 6 ? -7 : x, z, ry: 0, line: 'ew' + zc }); }
    for (let z = -50; z >= -108; z -= 14.5) pts.push({ x: 7, z, ry: Math.PI / 2, line: 'hill' });
    const geo = powerPoleGeo();
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), pts.length);
    const up = new THREE.Vector3(0, 1, 0);
    pts.forEach((p, i) => {
      const y = H(p.x, p.z); p.y = y;
      this._m.compose(this._v.set(p.x, y, p.z), this._q.setFromAxisAngle(up, p.ry), this._s.set(1, 1, 1));
      mesh.setMatrixAt(i, this._m);
      this.B.boxes.push([p.x - 0.18, y - 1, p.z - 0.18, p.x + 0.18, y + 8, p.z + 0.18]);
    });
    mesh.castShadow = true; this.root.add(mesh);
    const att = (p, k) => (p.ry ? new THREE.Vector3(p.x + (k - 1), p.y + 8.66, p.z) : new THREE.Vector3(p.x, p.y + 8.66, p.z + (k - 1)));
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (a.line !== b.line) continue;
      for (let k = 0; k < 3; k++) catenary(wires, att(a, k), att(b, k), 0.8 + (k === 1 ? 0.15 : 0), 10);
    }
    // feed lines into the substation and up to the tower
    const last = pts.filter((p) => p.line === 'ew10').pop();
    if (last) for (let k = 0; k < 3; k++) catenary(wires, att(last, k), new THREE.Vector3(97 - 1 + k, 6.3, 13.8), 1.2, 12);
    const hl = pts.filter((p) => p.line === 'hill').pop();
    if (hl) for (let k = 0; k < 2; k++) catenary(wires, att(hl, k), new THREE.Vector3(TOWER.x + 3.6, DECK - 2 + k, TOWER.z + 3.6), 1.4, 12);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x050505, fog: true }));
    lines.frustumCulled = false; this.root.add(lines);
  }

  // ------------------------------------------------------------------ cars
  _cars() {
    const R = this.R, B = this.B;
    const COL = [0x5a2a26, 0x2a3a4a, 0x6a6a62, 0x2e3a2a, 0x8a8478, 0x1e1e22, 0x4a3a22, 0x6a5a3a];
    const spots = [
      [-38, 6.4, 0.35, 'alarm'], [GAS.x, GAS.z, Math.PI / 2, 'radio'], [3.2, 104, Math.PI / 2 + 0.25], [-2.4, 30, -Math.PI / 2 + 0.6, 'door'],
      [24, -37.5, 0.15], [-70, 61, -0.4, 'door'], [64, 55.5, 2.8], [-51, 34, Math.PI / 2 - 0.1], [51, -18, -Math.PI / 2 + 0.3, 'door'],
      [2.5, -64, Math.PI / 2 + 0.8], [76, 12.5, 0.05], [-80, -37, 3.0], [-14, 12.6, Math.PI + 0.2],
    ];
    this.cars = spots.map(([x, z, ry, tag], i) => {
      const col = COL[(R() * COL.length) | 0];
      const c = addCar(B, x, z, ry, col, R, { door: tag === 'door' || tag === 'radio', flat: R() < 0.3 });
      return { ...c, tag };
    });
    // alarm car headlights (flash during the alarm)
    const A = this.cars.find((c) => c.tag === 'alarm');
    if (A) {
      this.alarmCar = A;
      this.headMat = new THREE.MeshBasicMaterial({ color: 0x202020 });
      A.head.forEach((p) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), this.headMat); m.position.copy(p); this.root.add(m); });
      const cg = new THREE.CylinderGeometry(0.12, 2.6, 9, 16, 1, true); cg.translate(0, -4.5, 0); cg.rotateZ(Math.PI / 2);
      this.headCone = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color: 0xdfe8ff, alphaMap: this.coneAlpha, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      // cone axis: local -x after rotateZ(+90) points toward... aim it along the car's forward
      this.headCone.position.copy(A.head[0]).lerp(A.head[1], 0.5);
      this.headCone.rotation.y = Math.atan2(-A.fwd.z, A.fwd.x);
      this.root.add(this.headCone);
    }
    const Rd = this.cars.find((c) => c.tag === 'radio');
    if (Rd) {
      this.radioPos = Rd.L(0.4, 1.05, 0.95);
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.4, 0.6) }));
      g.position.copy(Rd.L(0.65, 1.0, 0)); g.rotation.y = Math.atan2(-Rd.fwd.z, Rd.fwd.x); this.root.add(g); this.radioGlow = g;
    }
  }

  // ------------------------------------------------------------------ dead trees
  _trees() {
    const R = this.R, boxes = this.B.boxes;
    const onRoad = (x, z) => ROADS.some((r) => {
      const ax = r.a[0], az = r.a[1], bx = r.b[0], bz = r.b[1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      return Math.hypot(x - (ax + dx * t), z - (az + dz * t)) < r.w / 2 + 2.5;
    });
    const blocked = (x, z, m) => boxes.some((b) => x > b[0] - m && x < b[3] + m && z > b[2] - m && z < b[5] + m);
    const variants = [treeGeo(R, 7), treeGeo(R, 9), treeGeo(R, 6)];
    const lists = [[], [], []];
    let tries = 0, n = 0;
    while (n < 64 && tries++ < 900) {
      const x = (R() * 2 - 1) * 142, z = (R() * 2 - 1) * 142, v = (R() * 3) | 0, s = 0.8 + R() * 0.6, ry = R() * 6.28;
      if (onRoad(x, z) || blocked(x, z, 2.2) || Math.hypot(x - TOWER.x, z - TOWER.z) < 15) continue;
      if ((x > SUB.x0 - 3 && x < SUB.x1 + 3 && z > SUB.z0 - 3 && z < SUB.z1 + 3) || (x > CHURCH.x0 - 3 && x < CHURCH.x1 + 6 && z > CHURCH.z0 - 3 && z < CHURCH.z1 + 3) || (x > 4 && x < 44 && z > 58 && z < 84)) continue;
      lists[v].push([x, H(x, z), z, s, ry]); n++;
      boxes.push([x - 0.3, H(x, z) - 1, z - 0.3, x + 0.3, H(x, z) + 4, z + 0.3]);
    }
    const mat = new THREE.MeshStandardMaterial({ map: barkTex(this.TR), color: 0x8a8a80, roughness: 0.9, vertexColors: true });
    lists.forEach((list, v) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(variants[v], mat, list.length);
      list.forEach(([x, y, z, s, ry], i) => { this._m.compose(this._v.set(x, y, z), this._q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), this._s.set(s, s, s)); im.setMatrixAt(i, this._m); });
      im.castShadow = true; this.root.add(im);
    });
  }

  // ------------------------------------------------------------------ picket fences
  _fences() {
    const R = this.R, pick = [], rails = [];
    for (const h of this.houses) {
      if (R() > 0.62 || h.special === 'okafor') continue;
      const zf = h.front + h.face * 5.0, x0 = h.x - h.w / 2 - 1.2, x1 = h.x + h.w / 2 + 1.2, gap = 0.9;
      for (const [a, b] of [[x0, h.x - gap], [h.x + gap, x1]]) {
        for (let x = a; x <= b; x += 0.24) if (R() > 0.05) pick.push([x, zf, (R() - 0.5) * 0.12]);
        rails.push([(a + b) / 2, 0.35, zf, b - a]); rails.push([(a + b) / 2, 0.8, zf, b - a]);
        this.B.boxes.push([a, -1, zf - 0.06, b, 1.0, zf + 0.06]);
      }
    }
    const mat = new THREE.MeshStandardMaterial({ color: 0x8e8a80, roughness: 0.9 });
    const pg = new THREE.BoxGeometry(0.09, 1.05, 0.03); pg.translate(0, 0.52, 0);
    const pm = new THREE.InstancedMesh(pg, mat, Math.max(1, pick.length));
    pick.forEach(([x, z, t], i) => { this._m.compose(this._v.set(x, 0, z), this._q.setFromEuler(this._e.set(0, 0, t)), this._s.set(1, 1, 1)); pm.setMatrixAt(i, this._m); });
    pm.count = pick.length;
    const rm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.07, 0.04), mat, Math.max(1, rails.length));
    rails.forEach(([x, y, z, l], i) => { this._m.compose(this._v.set(x, y, z - 0.03), this._q.identity(), this._s.set(l, 1, 1)); rm.setMatrixAt(i, this._m); });
    rm.count = rails.length;
    pm.castShadow = true; this.root.add(pm, rm);
  }

  // ------------------------------------------------------------------ signs
  _signs() {
    const mk = (texArgs, w, h, x, y, z, ry, emissive = 0) => {
      const t = signTex(...texArgs);
      const mat = emissive ? new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: emissive, roughness: 0.6 }) : new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), mat); m.position.set(x, y, z); m.rotation.y = ry; this.root.add(m);
      return m;
    };
    const wy = H(8, 118);
    mk([['WELCOME TO', ['HALDEN', 'bold 110px Georgia, serif'], ['POP. 2,091', 'bold 40px Georgia, serif']], { w: 512, h: 320, R: this.TR }], 4.6, 2.9, 8.4, wy + 2.2, 118, -0.25);
    for (const dx of [-1.9, 1.9]) this.B.trim.push(P(new THREE.BoxGeometry(0.16, 2.2, 0.16), 0x4a3a2a, 8.4 + dx * Math.cos(0.25), wy + 1.1, 118 + dx * Math.sin(0.25)));
    this.B.boxes.push([6, wy - 1, 117.4, 10.8, wy + 3.6, 118.6]);
    mk([["ST. BRIGID'S", ['ALL WELCOME · SUNDAY 9AM', 'bold 30px Georgia, serif'], ['"HE WATCHES OVER US"', 'italic 32px Georgia, serif']], { w: 512, h: 300, bg: '#1a1a22', R: this.TR }], 3, 1.75, -57.8, 1.3, -23.6, Math.PI / 2);
    this.B.trim.push(P(new THREE.BoxGeometry(0.14, 0.6, 2.6), 0x2a2a2a, -57.8, 0.3, -23.6));
    mk([['HALDEN', ['SUBSTATION 4', 'bold 48px Arial, sans-serif'], ['DANGER — HIGH VOLTAGE', 'bold 30px Arial, sans-serif']], { w: 512, h: 300, bg: '#c8b030', fg: '#141414', border: '#141414', font: 'bold 70px Arial, sans-serif', R: this.TR }], 1.8, 1.05, SUB.x0 - 0.12, 1.8, 4.8, Math.PI / 2);
    mk([['RADIO TOWER — WHPN', ['NO TRESPASSING', 'bold 44px Arial, sans-serif']], { w: 512, h: 220, bg: '#e8e4d8', fg: '#8a1a14', border: '#8a1a14', font: 'bold 48px Arial, sans-serif', R: this.TR }], 1.4, 0.6, TOWER.x + 1.2, TY + 1.5, TOWER.z + 3.72, 0);
  }

  // ------------------------------------------------------------------ merge static batches
  _merge() {
    const B = this.B, TR = this.TR;
    const add = (list, mat, name, shadow = true) => {
      if (!list.length) return null;
      const m = new THREE.Mesh(mergeList(list), mat); m.name = name; m.castShadow = shadow; m.receiveShadow = true; this.root.add(m); list.length = 0; return m;
    };
    const siding = sidingTex(TR); siding.repeat.set(1, 1);
    add(B.walls, new THREE.MeshStandardMaterial({ map: siding, vertexColors: true, roughness: 0.82, metalness: 0.02 }), 'l7_walls');
    add(B.roofs, new THREE.MeshStandardMaterial({ map: shingleTex(TR), vertexColors: true, roughness: 0.55, metalness: 0.08 }), 'l7_roofs');
    add(B.trim, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 }), 'l7_trim');
    add(B.dark, new THREE.MeshStandardMaterial({ map: darkWindowTex(TR), roughness: 0.06, metalness: 0.75 }), 'l7_win', false);
    this.litMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: litWindowTex(TR), emissiveIntensity: 1.25, roughness: 0.5 });
    add(B.lit, this.litMat, 'l7_lit', false);
    this.stainMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: stainedTex(TR), emissiveIntensity: 0.9, roughness: 0.3 });
    add(B.stained, this.stainMat, 'l7_stained', false);
    add(B.steel, new THREE.MeshStandardMaterial({ vertexColors: true, map: steelTex(TR), roughness: 0.5, metalness: 0.65 }), 'l7_steel');
    if (!this.chainMat) this.chainMat = new THREE.MeshStandardMaterial({ map: chainTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.7, color: 0x9a9ea2 });
    add(B.chain, this.chainMat, 'l7_chain', false);
    add(B.body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.55 }), 'l7_cars');
    add(B.glass, new THREE.MeshStandardMaterial({ color: 0x0c1014, roughness: 0.04, metalness: 0.9 }), 'l7_glass', false);
    add(B.concrete, new THREE.MeshStandardMaterial({ map: concreteTex(TR), vertexColors: true, roughness: 0.75, metalness: 0.02 }), 'l7_concrete', false);
  }

  // ------------------------------------------------------------------ interactables
  _logs() {
    const ix = this.ctx.interact;
    const anchor = (p) => { const o = new THREE.Object3D(); o.position.copy(p); this.root.add(o); return o; };
    const LP = [this.machinePos, this.lecternPos, this.radioPos, this.paperPos];
    this.logPos = LP.map((p) => (p ? p.clone() : new THREE.Vector3(0, -50, 0)));
    LOGS.forEach((L, i) => {
      if (!LP[i]) return;
      ix?.add?.({ id: 'l7_log' + i, object: anchor(LP[i]), radius: 2.2, prompt: L.prompt, holdTime: 0, enabled: true, onInteract: () => {
        if (this.clock - this.logT[i] < 14) return;
        this.ctx.levelEvent?.('log', { i });
      } });
    });
    this.breakers.forEach((b, i) => ix?.add?.({ id: 'l7_br' + i, object: b.anchor, radius: 2.0, prompt: `Throw breaker — ${DNAME[i]} DISTRICT`, holdTime: 2.5, enabled: true,
      onInteract: () => { if (!this.st.br[i]) this.ctx.levelEvent?.('breaker', { i }); } }));
    ix?.add?.({ id: 'l7_phone', object: anchor(this.cphonePos), radius: 2.0, prompt: 'Answer the phone', holdTime: 0, enabled: false,
      onInteract: (pid) => { if (this._allPower() && !this.st.phone) this.ctx.levelEvent?.('phone', { pid }); } });
    ix?.add?.({ id: 'l7_key', object: anchor(this.keyPos), radius: 1.8, prompt: 'Take the tower key', holdTime: 0, enabled: false,
      onInteract: (pid) => { if (this.st.phone && !this.st.key) this.ctx.levelEvent?.('key', { pid }); } });
    ix?.add?.({ id: 'l7_gate', object: this.gateAnchor, radius: 2.4, prompt: 'Unlock the tower gate', holdTime: 1.5, enabled: false,
      onInteract: () => { if (this.st.key && !this.st.gate) this.ctx.levelEvent?.('gate', {}); } });
    ix?.add?.({ id: 'l7_tx', object: this.txAnchor, radius: 2.2, prompt: 'Transmit to Control', holdTime: 5, enabled: false,
      onInteract: () => { if (this.st.gate && !this.st.tx) this.ctx.levelEvent?.('tx', {}); } });
    if (this.ophonePos) ix?.add?.({ id: 'l7_ophone', object: anchor(this.ophonePos), radius: 2.0, prompt: 'Answer the phone', holdTime: 0, enabled: true,
      onInteract: (pid) => { if (!this.ophoneUsed) this.ctx.levelEvent?.('ophone', { pid }); } });
  }

  _colliders() {
    const w = this.ctx.world;
    if (!w) return;
    w.setHeightfield?.(H);
    w.bounds = { minX: -146, maxX: 146, minZ: -146, maxZ: 146 };
    for (const b of this.B.boxes) w.addBox?.(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
    for (const k of Object.keys(this.boxIds)) { const d = this.boxIds[k]; d.id = w.addBox?.(new THREE.Vector3(d.b[0], d.b[1], d.b[2]), new THREE.Vector3(d.b[3], d.b[4], d.b[5])); }
    this.B.boxes.length = 0;
  }
  _removeBox(k) { const d = this.boxIds[k]; if (d && d.id != null) { try { this.ctx.world?.removeBox?.(d.id); } catch (e) { /* */ } d.id = null; } }

  // ------------------------------------------------------------------ hollows
  _spawnHollows() {
    const defs = [];
    const H_ = this.houses || [];
    const sideSpot = (h, s, t) => ({ x: h.x + s * (h.w / 2 + 0.62), z: h.z + t * h.d * 0.3, yaw: s * Math.PI / 2 });
    const byDist = (d) => H_.filter((h) => h.dist === d && !h.special);
    // west: church corner, a house side, Okafor living room
    defs.push({ x: -75.4, z: -15.0, yaw: Math.PI, d: 2 });
    const w = byDist(2); if (w[1]) defs.push({ ...sideSpot(w[1], 1, -0.5), d: 2 });
    const O = this.okafor; if (O) defs.push({ x: O.x - O.w / 2 + 0.9, z: O.z - O.face * (O.d / 2 - 0.75), yaw: O.face > 0 ? 0 : Math.PI, d: 2 });
    // central: two yards
    const c = byDist(1); if (c[0]) defs.push({ ...sideSpot(c[0], -1, 0.4), d: 1 }); if (c[3]) defs.push({ ...sideSpot(c[3], 1, 0), d: 1 });
    // tower base (wakes with the blackout)
    defs.push({ x: TOWER.x - 4.3, z: TOWER.z - 0.5, yaw: -Math.PI / 2, d: 3 });
    // east: house B (inside), behind the gas station shop, the substation shed
    const Hb = this.houseB; if (Hb) defs.push({ x: Hb.x - Hb.w / 2 + 0.78, z: Hb.z - Hb.face * (Hb.d / 2 - 1.4), yaw: Math.PI / 2, d: 0 });
    defs.push({ x: 39.7, z: 67, yaw: Math.PI / 2, d: 0 });
    defs.push({ x: 105.3, z: 20.5, yaw: -Math.PI / 2, d: 0 });
    this.hollowDefs = defs;
    if (!this.createCreature) return;
    for (const d of defs) {
      let cr = null;
      const ins = this._isInside(d.x, d.z), floor = ins === true ? 0.5 : (ins || 0);   // house floor 0.5, church floor 0.2
      try { cr = this.createCreature('hollow', this.ctx, { position: new THREE.Vector3(d.x, H(d.x, d.z) + floor, d.z), yaw: d.yaw, wake: 4, cullDist: 50 }); } catch (e) { console.warn('[L7] hollow', e); }
      if (cr) cr.wakeR = 4;
      this.creatures.push(cr); this.hollowD.push(d.d);
    }
    // the one at the top of the tower stairs: a local, scripted figure (never thinks)
    try {
      const th = this.createCreature('hollow', this.ctx, { position: new THREE.Vector3(TOWER.x + 2.8, DECK, TOWER.z + 2.9), yaw: Math.PI, wake: 0, cullDist: 0 });
      if (th) { th.object.visible = false; th.object.rotation.y = Math.PI; if (th.neck) th.neck.rotation.set(-0.15, Math.PI, 0); if (th.head) th.head.rotation.z = 0.35; this.towerHollow = th; }
    } catch (e) { /* */ }
  }
  _isInside(x, z) {
    for (const h of [this.okafor, this.houseB]) if (h && Math.abs(x - h.x) < h.w / 2 && Math.abs(z - h.z) < h.d / 2) return true;
    return x > CHURCH.x0 && x < CHURCH.x1 && z > CHURCH.z0 && z < CHURCH.z1 ? 0.2 : false;
  }

  _wakeDistrict(d, rad = 12) {
    if (!this.ctx.isHost) return;
    this.creatures.forEach((c, i) => {
      if (!c || (d !== -1 && this.hollowD[i] !== d)) return;
      c.wakeR = rad;
      let best = null, bd = rad * 1.6;
      for (const [, p] of this._players()) { if (!p?.position || p.downed) continue; const dd = p.position.distanceTo(c.position); if (dd < bd) { bd = dd; best = p; } }
      if (best && c.state === 'idle') { try { c.target = best; c.setState('investigate'); } catch (e) { /* */ } }
    });
  }

  // ------------------------------------------------------------------ scripted triggers (local)
  _triggers() {
    const ctx = this.ctx, add = (def) => { try { const rm = ctx.addTrigger?.(def); if (typeof rm === 'function') this.trigs.push(rm); } catch (e) { /* */ } };
    const V = (x, z, y) => new THREE.Vector3(x, y ?? H(x, z), z);
    // 1) something stands behind the curtain in the lit upstairs window
    if (this.curtainWin) add({ id: 'l7_curtain', pos: V(-3, 64), radius: 9, onEnter: () => { this.curtainT = 0; ctx.audio?.play?.('creak', { position: this._v.set(this.curtainWin.x, this.curtainWin.y, this.curtainWin.z).clone(), volume: 0.7 }); } });
    // 2) car alarm + headlights (everyone hears it)
    if (this.alarmCar) add({ id: 'l7_alarm', pos: V(this.alarmCar.pos.x, this.alarmCar.pos.z + 2), radius: 6, onEnter: () => { if (!this.st.alarm) ctx.levelEvent?.('caralarm', {}); } });
    // 3) a shape darts between the transformers
    add({ id: 'l7_subshadow', pos: V(SUB.x0 + 2, 10), radius: 3.5, onEnter: () => { ctx.scare?.('shadow', { force: true }); ctx.audio?.play?.('static', { position: this.arc.position.clone(), volume: 0.6 }); } });
    // 4) the church breathes
    add({ id: 'l7_churchin', pos: V(-77.5, -20, 0.2), radius: 2.2, onEnter: () => { ctx.scare?.('whisper', { force: true }); ctx.audio?.play?.('metal_groan', { position: V(-90, -20, 4), volume: 0.5, pitch: 0.6 }); } });
    // 5) under the canopy the tubes die for a second
    add({ id: 'l7_gas', pos: V(GAS.x, GAS.z), radius: 5, onEnter: () => { this.gasDropT = 1.4; ctx.scare?.('shadow'); ctx.audio?.play?.('static', { position: V(GAS.x, GAS.z, 5), volume: 0.5 }); } });
    // 6) the tower stair: a hollow waits at the top, gone when you get there
    add({ id: 'l7_towerseen', pos: V(TOWER.x + 2.8, TOWER.z - 2.8, DECK - 2.5), radius: 1.6, onEnter: () => {
      if (!this.towerHollow || this.st.tx) return;
      this.towerHollow.object.visible = true; this.towerSeenT = 0;
      ctx.audio?.play?.('creak', { position: V(TOWER.x + 2.8, TOWER.z + 2.9, DECK + 1.8), volume: 0.9, pitch: 0.5 });
      ctx.audio?.play?.('heartbeat', { volume: 0.8 });
    } });
    add({ id: 'l7_towerlunge', pos: V(TOWER.x + 2.8, TOWER.z + 0.6, DECK - 0.6), radius: 1.3, onEnter: () => {
      if (!this.towerHollow?.object.visible) return;
      this.towerHollow.object.visible = false;
      if (ctx.scare?.('lunge', { style: 'hollow', force: true })) ctx.fx?.shake?.(0.6, 0.5);
    } });
    // 7) the hill: whisper from the dark field
    // (not `once`: walking the hill road before the key must not use it up)
    add({ id: 'l7_hill', pos: V(0, -88), radius: 5, once: false, onEnter: () => { if (this.st.key && !this._hillDone) { this._hillDone = true; ctx.scare?.('whisper', { force: true }); } } });
  }

  // ------------------------------------------------------------------ audio
  _audio() {
    const ph = [];
    if (this.okafor) ph.push(new THREE.Vector3(this.okafor.x, 1.5, this.okafor.z));
    if (this.houseB) ph.push(this.ophonePos.clone());
    const others = (this.houses || []).filter((h) => !h.special);
    for (const k of [2, 7, 13]) if (others[k]) ph.push(new THREE.Vector3(others[k].x, 1.5, others[k].z));
    this.phones = ph.map((p, i) => ({ pos: p, rec: this._loop('phone_ring', p, 0.0), on: false, t: 1 + i * 2.3, vol: 0.75, church: false }));
    this.churchPhone = { pos: this.cphonePos.clone(), rec: this._loop('phone_ring', this.cphonePos.clone(), 0), on: false, t: 0, vol: 0.9, church: true };
    this.fluo = this._loop('fluorescent', new THREE.Vector3(GAS.x, 5, GAS.z), 0.55);
    this.windLoop = this._loop('wind', new THREE.Vector3(0, 30, 0), 0.12);
  }

  _loop(name, pos, volume) {
    const rec = { name, pos, volume, h: null, stopped: false,
      stop(f) { if (this.stopped) return; this.stopped = true; try { this.h?.stop?.(f); } catch (e) { /* */ } },
      setVolume(v) { this.volume = v; try { this.h?.setVolume?.(v); } catch (e) { /* */ } } };
    this._startLoop(rec);
    this.loops.push(rec); this._loopsDirty = true;
    return rec;
  }
  _startLoop(rec) { try { rec.h = this.ctx.audio?.loop?.(rec.name, { position: rec.pos, volume: rec.volume }) || null; } catch (e) { rec.h = null; } }
  _retryLoops() {
    const seen = new Map();
    for (const r of this.loops) if (!r.stopped && r.h) seen.set(r.h, (seen.get(r.h) || 0) + 1);
    let pending = false;
    for (const r of this.loops) { if (r.stopped || (r.h && seen.get(r.h) < 2)) continue; pending = true; this._startLoop(r); }
    return pending;
  }
  _at(delay, fn) { this.timeline.push({ at: this.clock + delay, fn }); }

  // ================================================================== state
  _allPower() { return this.st.br[0] && this.st.br[1] && this.st.br[2]; }
  _phase() { return !this._allPower() ? 'power' : !this.st.key ? 'church' : !this.st.tx ? 'tower' : 'finale'; }
  _syncInteract() {
    const ix = this.ctx.interact, s = this.st;
    this.breakers?.forEach((b, i) => ix?.setEnabled?.('l7_br' + i, !s.br[i]));
    ix?.setEnabled?.('l7_phone', !!(this._allPower() && !s.phone));
    ix?.setEnabled?.('l7_key', !!(s.phone && !s.key && this.vestryOpen));
    ix?.setEnabled?.('l7_gate', !!(s.key && !s.gate));
    ix?.setEnabled?.('l7_tx', !!(s.gate && !s.tx));
  }
  _objectiveText() {
    const s = this.st, n = s.br.filter(Boolean).length;
    switch (this._phase()) {
      case 'power': return `Restore power at the east substation (${n}/3 breakers)`;
      case 'church': return !s.phone ? "The tower is locked — find the key in St. Brigid's church (west)" : 'Take the tower key from the vestry';
      case 'tower': return !s.gate ? 'Unlock the radio tower gate on the hill (north)' : 'Climb the tower and transmit to Control';
      default: return 'Transmitting…';
    }
  }
  _refreshObjective(force) {
    const t = this._objectiveText();
    if (force || t !== this.lastObjective) { this.lastObjective = t; this.ctx.ui?.setObjective?.(t); }
  }

  _applyBreaker(i, silent) {
    if (this.st.br[i]) return;
    this.st.br[i] = 1;
    const b = this.breakers?.[i];
    if (b) { b.lampMat.color.setHex(0x30ff60); b.flip = silent ? 1 : 0.001; if (silent) b.piv.rotation.x = -0.9; }
    const t0 = this.clock;
    this.lamps.forEach((l) => { if (l.d === i) l.onAt = silent ? t0 - 5 : t0 + 0.25 + Math.random() * 1.3; });
    if (!this.hum) this.hum = this._loop('engine_hum', new THREE.Vector3(100, 2, 10), 0.5);
    if (this._allPower()) this._powerComplete(silent);
  }
  _powerComplete(silent) {
    this.churchOpen = true;
    this.churchDoors?.forEach((d) => { d.target = 1; if (silent) d.open = 1; });
    this._removeBox('church');
    this.sky.U.uGlowAmt.value = 0.55;
    if (!silent) this.phoneMuteUntil = this.clock + 9;
  }
  _applyPhone(pid, silent) {
    if (this.st.phone) return;
    this.st.phone = 1;
    if (silent) { this._openVestry(true); return; }
    this._at(8.4, () => this._openVestry(false));
  }
  _openVestry(silent) {
    if (this.vestryOpen) return;
    this.vestryOpen = true;
    this.vestryDoor.target = 1; if (silent) this.vestryDoor.open = 1;
    this._removeBox('vestry');
    if (!silent) this.ctx.audio?.play?.('door', { position: new THREE.Vector3(-94.4, 1.5, -24.4), volume: 0.8, pitch: 0.7 });
    this._syncInteract();
  }
  _applyKey(silent) {
    if (this.st.key) return;
    if (!this.st.phone) this._applyPhone(null, true);
    this.st.key = 1;
    if (this.keyMesh) this.keyMesh.visible = false;
    if (this.keyGlow) this.keyGlow.visible = false;
  }
  _applyGate(silent) {
    if (this.st.gate) return;
    this.st.gate = 1;
    this.gate.target = 1; if (silent) this.gate.open = 1;
    if (this.padlock) this.padlock.visible = false;
    this._removeBox('gate');
  }

  // ================================================================== events (all peers)
  onEvent(type, data, fromId) {
    const ctx = this.ctx, host = ctx.isHost;
    if (this.disposed) return;
    if (!data || typeof data !== 'object') data = {};
    const sub = (t, s, txt, d) => this._at(t, () => { ctx.ui?.subtitle?.(s, txt, d); ctx.audio?.speak?.(d * 0.6); });
    try {
      if (type === 'breaker') {
        const i = data.i | 0;
        if (i < 0 || i > 2 || this.st.br[i]) return;
        this._applyBreaker(i, false);
        const b = this.breakers[i];
        ctx.audio?.play?.('valve', { position: b.pos, volume: 0.9 });
        ctx.audio?.play?.('explosion', { position: b.pos, volume: 0.35, pitch: 1.6 });
        ctx.audio?.play?.('static', { position: b.pos, volume: 0.7 });
        this._at(0.3, () => { ctx.strobe?.({ duration: 1.3, hz: 9, color: 0xffb060, intensity: 0.45 }); ctx.fx?.shake?.(0.25, 0.6); ctx.audio?.play?.('metal_groan', { volume: 0.5, pitch: 0.7 }); });
        ctx.fx?.burst?.(b.pos.clone().setY(2.2), { count: 40, color: 0xbfe0ff, speed: 6, life: 0.6, size: 0.08 });
        const n = this.st.br.filter(Boolean).length;
        ctx.ui?.notify?.(`${DNAME[i]} DISTRICT — POWER RESTORED  ${n}/3`, 3);
        if (host) this._at(1.6, () => this._wakeDistrict(i, 12));
        if (n >= 3) {
          sub(2.2, 'HALE', 'Grid restored. The tower is drawing power.', 3.5);
          sub(6.2, 'HALE', '...Every phone in town just stopped ringing. At the same moment.', 4.5);
          sub(11.2, 'HALE', "The tower gate is locked. Parish records list the key with St. Brigid's church, on the west side.", 6);
          this._at(9.5, () => { if (!this.st.phone) ctx.audio?.play?.('phone', { position: this.cphonePos, volume: 0.6 }); });
        } else if (n === 1) sub(2.2, 'HALE', 'One district live. Did you see that? Something in the street turned its head.', 4.5);
        else sub(2.2, 'HALE', 'Two of three. Keep your light on them. They do not like it... no. They like it too much.', 5);
        this._syncInteract(); this._refreshObjective();
        if (host) ctx.checkpoint?.();
      } else if (type === 'log') {
        const i = data.i | 0, L = LOGS[i];
        if (!L || this.clock - this.logT[i] < 2) return;
        this.logT[i] = this.clock;
        const p = this.logPos[i];
        ctx.audio?.play?.(i === 1 || i === 3 ? 'pickup' : 'radio', { position: p, volume: 0.7 });
        if (i !== 1 && i !== 3) ctx.audio?.play?.('static', { position: p, volume: 0.4 });
        let t = 0.4;
        for (const [sp, txt, d] of L.lines) { sub(t, sp, txt, d); t += d + 0.3; }
        if (i === 0) this._at(t - 4, () => { if (this._localNear(p, 10)) ctx.scare?.('whisper'); });
      } else if (type === 'phone') {
        if (!this._allPower() || this.st.phone) return;
        this._applyPhone(data.pid, false);
        const p = this.cphonePos;
        this.handset.position.y += 0.25; this.handset.rotation.z = 0.4;
        ctx.audio?.play?.('click', { position: p, volume: 0.8 });
        this._at(0.2, () => ctx.audio?.play?.('static', { position: p, volume: 0.6 }));
        const names = (CONFIG.callsigns || ['VEGA', 'ORION', 'LYRA', 'ATLAS']).map((s) => s[0] + s.slice(1).toLowerCase());
        sub(0.6, 'PHONE', '...', 1.2);
        sub(2.0, 'PHONE (OKAFOR\'S VOICE)', `${names[0]}.`, 1.3);
        sub(3.2, 'PHONE (OKAFOR\'S VOICE)', `${names[1]}.`, 1.2);
        sub(4.3, 'PHONE (OKAFOR\'S VOICE)', `${names[2]}.`, 1.2);
        sub(5.4, 'PHONE (OKAFOR\'S VOICE)', `${names[3]}.`, 1.2);
        sub(6.6, 'PHONE', 'We have all of your names now. Welcome home.', 2.6);
        this._at(7.6, () => {
          if (String(data.pid) === String(ctx.localId)) { ctx.scare?.('face', { variant: 'stretched', force: true }); ctx.fx?.shake?.(0.6, 0.5); }
          else if (this._localNear(p, 28)) ctx.scare?.('whisper', { force: true });
          ctx.audio?.play?.('screech', { position: p, volume: 0.7, pitch: 0.8 });
        });
        sub(9.6, 'HALE', 'That line is not connected to anything. ...The vestry door just unlocked.', 4.5);
        this._syncInteract(); this._refreshObjective();
        if (host) ctx.checkpoint?.();
      } else if (type === 'key') {
        if (!this.st.phone || this.st.key) return;
        this._applyKey(false);
        ctx.audio?.play?.('pickup', { position: this.keyPos, volume: 0.8 });
        ctx.ui?.notify?.('TOWER KEY', 2.5);
        this._blackout();
        this._syncInteract(); this._refreshObjective();
        if (host) ctx.checkpoint?.();
      } else if (type === 'gate') {
        if (!this.st.key || this.st.gate) return;
        this._applyGate(false);
        ctx.audio?.play?.('gate', { position: this.gateAnchor.position, volume: 0.9 });
        ctx.audio?.play?.('creak', { position: this.gateAnchor.position, volume: 0.7 });
        sub(0.8, 'HALE', 'Gate open. The transmitter is on the platform, twenty metres up. Climb.', 4.5);
        this._syncInteract(); this._refreshObjective();
        if (host) ctx.checkpoint?.();
      } else if (type === 'tx') {
        if (!this.st.gate || this.st.tx) return;
        this.st.tx = 1;
        this._syncInteract(); this._refreshObjective();
        this._finale();
      } else if (type === 'caralarm') {
        if (this.st.alarm) return;
        this.st.alarm = 1;
        this.alarmT = 0;
        const p = this.alarmCar.pos.clone().setY(1);
        this.alarmLoop = this._loop('alarm_loop', p, 0.9);
        ctx.audio?.play?.('alarm', { position: p, volume: 1 });
        if (this._localNear(p, 14)) { ctx.fx?.flash?.(0xdfe8ff, 0.35, 0.25); ctx.scare?.('shadow', { force: true }); }
        if (host) this._wakeNear(p, 30);
      } else if (type === 'ophone') {
        if (this.ophoneUsed) return;
        this.ophoneUsed = true;
        ctx.interact?.remove?.('l7_ophone');
        ctx.audio?.play?.('click', { position: this.ophonePos, volume: 0.8 });
        ctx.audio?.play?.('static', { position: this.ophonePos, volume: 0.5 });
        sub(0.5, 'PHONE', '(breathing)', 2);
        sub(2.7, 'PHONE', '...come home... come home... come h—', 3);
        this._at(5.2, () => { if (String(data.pid) === String(ctx.localId)) { if (ctx.scare?.('lunge', { style: 'hollow', force: true })) ctx.fx?.shake?.(0.5, 0.4); } else if (this._localNear(this.ophonePos, 12)) ctx.scare?.('whisper'); });
      }
    } catch (e) { console.warn('[L7] onEvent', type, e); }
  }

  _wakeNear(p, r) {
    this.creatures.forEach((c) => {
      if (!c?.position || c.position.distanceTo(p) > r) return;
      c.wakeR = Math.max(c.wakeR || 0, 12);
      let best = null, bd = 30;
      for (const [, pl] of this._players()) { if (!pl?.position || pl.downed) continue; const d = pl.position.distanceTo(c.position); if (d < bd) { bd = d; best = pl; } }
      if (best && c.state === 'idle') { try { c.target = best; c.setState('investigate'); } catch (e) { /* */ } }
    });
  }

  _blackout() {
    const ctx = this.ctx;
    this.blackUntil = this.clock + 6.5;
    this._at(0.6, () => {
      ctx.audio?.play?.('metal_groan', { volume: 0.9, pitch: 0.5 }); ctx.audio?.play?.('static', { volume: 0.6 });
      ctx.scare?.('blackout', { force: true, duration: 3.2 });
      this.phones.forEach((p) => { p.forced = 5; });
    });
    this._at(0.9, () => ctx.ui?.subtitle?.('HALE', 'Power draw spiking— something is pulling the grid—', 3));
    this._at(6.6, () => { ctx.strobe?.({ duration: 1.1, hz: 10, color: 0xffa040, intensity: 0.4 }); ctx.audio?.play?.('valve', { volume: 0.5, pitch: 0.6 }); });
    this._at(7.5, () => { ctx.ui?.subtitle?.('HALE', 'Lights are back. Every one of them is awake. Go. The tower — north, up the hill.', 5); ctx.audio?.speak?.(3); });
    if (ctx.isHost) this._at(6.8, () => this._wakeDistrict(-1, 14));
  }

  _finale() {
    const ctx = this.ctx;
    const sub = (t, s, txt, d) => this._at(t, () => { ctx.ui?.subtitle?.(s, txt, d); ctx.audio?.speak?.(d * 0.6); });
    this.finT = 0;
    this.txLoop = this._loop('beacon', new THREE.Vector3(TOWER.x, DECK + 2, TOWER.z), 0.8);
    sub(0.2, 'HALE', 'Transmitting on every Control frequency...', 3);
    sub(3.4, 'HALE', 'No carrier. No Earth. The signal is reflecting back. From above.', 4);
    this._at(5.2, () => {
      ctx.strobe?.({ duration: 2.6, hz: 7, color: 0xff2010, intensity: 0.6 });
      ctx.fx?.shake?.(0.9, 3); ctx.fx?.pulseGlitch?.(0.6, 1.5);
      ctx.audio?.play?.('screech', { volume: 1, pitch: 0.45 }); ctx.audio?.play?.('stinger', { volume: 1 });
      ctx.audio?.play?.('thunder', { volume: 1, pitch: 0.6 });
      this.heartLoop = this._loop('heart_beat', new THREE.Vector3(TOWER.x, DECK + 40, TOWER.z - 60), 1);
      ctx.fx?.setGrade?.(GRADE_RED);
    });
    sub(8.0, 'HALE', 'It w-was never Earth. We never left.', 3.2);
    this._at(8.9, () => { if (ctx.scare?.('face', { variant: 'stretched', force: true })) ctx.fx?.shake?.(0.7, 0.6); });
    sub(11.0, 'HALE', 'We are still inside it.', 2.6);
    this._at(11.5, () => { ctx.strobe?.({ duration: 1.2, hz: 9, color: 0xff3020, intensity: 0.5 }); ctx.audio?.play?.('heartbeat', { volume: 1 }); });
    if (ctx.isHost) this._at(13.6, () => { if (!this.disposed && !this._noComplete) ctx.completeLevel?.(); });
  }

  _localNear(p, r) { const me = this.ctx.getLocalPlayer?.(); return !!(me?.position && p && me.position.distanceTo(p) < r); }
  _players() { const p = this.ctx.players; if (!p) return []; return p instanceof Map ? p : Object.entries(p); }

  // ================================================================== frame
  update(dt) {
    if (this.disposed) return;
    dt = Math.min(dt || 0, 0.1);
    this.clock += dt;
    const ctx = this.ctx, t = this.clock;
    try {
      if (this.timeline.length) for (let i = this.timeline.length - 1; i >= 0; i--) { const e = this.timeline[i]; if (e.at <= t) { this.timeline.splice(i, 1); try { e.fn(); } catch (err) { console.warn('[L7] timeline', err); } } }
      ctx.camera?.getWorldPosition?.(this._cam);
      const cam = this._cam;
      this.sky.update(dt, cam);
      this.mist.update(dt, cam, this.fog.color);
      this.drizzle.update(dt, cam);
      this._updateLamps(dt, t);
      this._updateProps(dt, t);
      this._updatePhones(dt, t);
      if (this.finT >= 0) this._updateFinale(dt);
      if (this._loopsDirty && (this._loopCheckT = (this._loopCheckT || 0) - dt) <= 0) { this._loopCheckT = 2; this._loopsDirty = this._retryLoops(); for (const r of this.loops) if (!r.stopped) r.setVolume(r.volume); }
      // tower stairs ring metallic
      const me = ctx.getLocalPlayer?.();
      if (me?.position) {
        const onTower = Math.abs(me.position.x - TOWER.x) < 3.7 && Math.abs(me.position.z - TOWER.z) < 3.7 && me.position.y > TY + 0.15;
        ctx.footstepSound = onTower ? 'footstep_metal' : 'footstep';
      }
    } catch (e) { if (!this._warned) { this._warned = true; console.warn('[L7] update', e); } }
    for (let i = 0; i < this.creatures.length; i++) { const c = this.creatures[i]; if (!c) continue; try { c.update?.(dt); } catch (e) { if (!this._cw) { this._cw = true; console.warn('[L7] creature', e); } } }
    try { this._updateTension(dt); } catch (e) { /* */ }
  }

  _updateLamps(dt, t) {
    if (!this.lamps.length) return;
    const black = t < this.blackUntil;
    const rf = !!this.ctx.settings?.reduceFlashing;   // Reduce flashing: lamps fade on / breathe instead of stuttering
    const q = Math.floor(t * 12);                       // stutter is time-quantised (<= 12 Hz), not per-frame
    let dirty = false;
    for (let i = 0; i < this.lamps.length; i++) {
      const l = this.lamps[i];
      let tgt = this.st.br[l.d] && t >= l.onAt ? 1 : 0;
      if (black) tgt = 0;
      let b = tgt;
      if (tgt && t - l.onAt < 1.0) {                                            // stutter on
        if (rf) b = (t - l.onAt);
        else { const h = Math.sin((q + i * 7.13) * 12.9898) * 43758.5453; b = h - Math.floor(h) < 0.45 ? 0 : 1; }
      }
      if (tgt && l.flick) {
        const k = Math.sin(t * 7.3 + l.ph) + Math.sin(t * 13.1 + l.ph * 2);
        if (rf) b *= 0.8 + 0.2 * Math.sin(t * 0.9 + l.ph);
        else if (k > 1.55 || (Math.random() < 0.012)) b = 0.1;
      }
      if (this.finT >= 0) b *= 0.55 + 0.45 * this.pulse;
      if (Math.abs(b - l.b) > 0.01) { l.b = b; this._lampColor(i, b); dirty = true; }
    }
    if (dirty || this._lampsDirty) {
      this._lampsDirty = false;
      for (const m of [this.lampBulbs, this.lampCones, this.lampPools]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
      this.glowPts.geometry.attributes.color.needsUpdate = true;
    }
    // three real lights follow the nearest lit lamps
    this.roamT -= dt;
    if (this.roamT <= 0) {
      this.roamT = 0.3;
      const cam = this._cam, best = [];
      for (let i = 0; i < this.lamps.length; i++) {
        const l = this.lamps[i]; if (!(this.st.br[l.d])) continue;
        const d = (l.hx - cam.x) ** 2 + (l.hz - cam.z) ** 2;
        if (d > 48 * 48) continue;
        best.push([d, i]);
      }
      best.sort((a, b) => a[0] - b[0]);
      const want = best.slice(0, 3).map((x) => x[1]);
      const free = this.roam.filter((r) => !want.includes(r.idx));
      for (const i of want) { if (this.roam.some((r) => r.idx === i)) continue; const r = free.shift(); if (r) { r.idx = i; const l = this.lamps[i]; r.l.position.set(l.hx, l.hy - 0.6, l.hz); } }
      for (const r of free) r.idx = -1;
    }
    // point lights shine through walls: inside the church / the two open houses the street lamps barely reach in
    this.camInside = !!this._isInside(this._cam.x, this._cam.z);
    const k = this.camInside ? 0.1 : 1;
    this.roamK = this.roamK == null ? k : this.roamK + (k - this.roamK) * Math.min(1, dt * 4);
    for (const r of this.roam) { const l = r.idx >= 0 ? this.lamps[r.idx] : null; r.l.intensity = l ? 150 * this.roamK * Math.max(0, l.b) : 0; if (l) r.l.color.copy(this.lampTint); }
  }

  _updateProps(dt, t) {
    const ctx = this.ctx;
    // doors
    for (const d of this.doors) { if (d.open !== d.target) { d.open += Math.sign(d.target - d.open) * Math.min(Math.abs(d.target - d.open), dt * 0.8); } d.piv.rotation.y = d.swing * d.open * 1.75; }
    // breaker levers
    for (const b of this.breakers || []) if (b.flip > 0 && b.flip < 1) { b.flip = Math.min(1, b.flip + dt * 3); b.piv.rotation.x = 0.9 - 1.8 * b.flip; }
    // gas canopy flicker + sign
    let g = 1;
    const rf = !!ctx.settings?.reduceFlashing;
    if (Math.random() < dt * 0.9) this.gasFl = 0.08 + Math.random() * 0.15;   // ~once a second, frame-rate independent
    if (this.gasFl > 0) { this.gasFl -= dt; g = rf ? 0.75 : Math.random() < 0.5 ? 0.15 : 0.8; }
    if (this.gasDropT > 0) { this.gasDropT -= dt; g = 0.02; }
    this.tubeMat.color.setRGB(1.4 * g, 1.8 * g, 1.55 * g);
    this.gasLight.intensity = 26 * g;
    this.gasSignMat.emissiveIntensity = 0.75 + (Math.random() < 0.03 ? -0.5 : 0);
    const fv = g > 0.5 ? 0.55 : 0.1; if (fv !== this._fv) { this._fv = fv; this.fluo?.setVolume?.(fv); }
    // church candles
    const cf = 0.8 + Math.sin(t * 9) * 0.08 + Math.random() * 0.15;
    this.churchLight.intensity = 3.2 * cf * (t < this.blackUntil ? 0.05 : 1);
    for (const f of this.flames) f.scale.y = 1.6 + Math.random() * 0.8;
    this.stainMat.emissiveIntensity = 0.55 + cf * 0.35;
    // substation arc (only before the first breaker)
    if (!this.st.br.some(Boolean)) {
      this.arcT -= dt;
      if (this.arcT <= 0) { this.arcT = 2.5 + Math.random() * 4; this.arcOn = 0.35; if (this._cam.distanceTo(this.arc.position) < 60) ctx.audio?.play?.('static', { position: this.arc.position, volume: 0.45 }); }
      if (this.arcOn > 0) { this.arcOn -= dt; this.arc.material.opacity = rf ? 0.5 : Math.random() < 0.5 ? 0.9 : 0.2; } else this.arc.material.opacity = 0;
    } else this.arc.material.opacity = 0;
    // tower beacons (blink) + red light
    const blink = (t % 1.6) < 0.5 ? 1 : 0;
    this.beacons.forEach((b, i) => { const on = i === 0 ? blink : ((t + 0.8) % 1.6) < 0.5 ? 1 : 0; b.s.material.opacity = on ? 1 : 0.04; b.b.visible = !!on; });
    if (this.finT < 0) this.redLight.intensity = this.st.br[1] ? blink * 18 : blink * 6;
    // console screen
    if (this.screenMat) { if (this.finT > 3) { const v = rf ? 0.8 : 0.4 + Math.random() * 0.8; this.screenMat.color.setRGB(v * 1.4, v * 0.12, v * 0.1); } else { const on = this.st.gate ? 0.8 : 0.2; this.screenMat.color.setRGB(0.12 * on, (0.7 + Math.sin(t * 3) * 0.1) * on, 0.45 * on); } }
    // Okafor house
    if (this.machineLed) this.machineLed.visible = (t % 1.2) < 0.6;
    if (this.lampShadeMesh) this.lampShadeMesh.visible = t >= this.blackUntil;
    if (this.tvMat) { const v = 0.25 + Math.random() * 0.45; this.tvMat.color.setRGB(v * 0.9, v, v * 1.15); }
    if (this.radioGlow) this.radioGlow.visible = Math.random() > 0.03;
    if (this.keyGlow?.visible) this.keyGlow.material.opacity = 0.35 + Math.sin(t * 3) * 0.15;
    this.litMat.emissiveIntensity = t < this.blackUntil ? 0.05 : 1.25;
    // the curtain scare
    if (this.curtainT >= 0 && this.curtainWin) {
      this.curtainT += dt;
      const ct = this.curtainT, cw = this.curtainWin;
      cw.sil.material.opacity = ct < 0.6 ? ct / 0.6 * 0.95 : ct < 3.4 ? 0.95 : Math.max(0, 0.95 - (ct - 3.4) * 2);
      cw.sil.position.x = cw.x - 0.1 + Math.min(ct, 3) * 0.06;
      cw.sil.scale.y = 1 + Math.max(0, ct - 2.2) * 0.12;
      if (ct > 3.2 && ct < 3.3) ctx.audio?.play?.('whisper', { position: this._v.set(cw.x, cw.y, cw.z).clone(), volume: 0.6 });
      if (ct > 3.8) { this.sheerMat.emissiveIntensity = 0.02; }
      if (ct > 5) this.curtainT = -1;
    }
    // car alarm: honk-flash for ~7 s
    if (this.alarmT >= 0) {
      this.alarmT += dt;
      const on = (rf || (this.alarmT % 0.7) < 0.35) && this.alarmT < 7;
      this.headMat.color.setRGB(on ? 3 : 0.1, on ? 3 : 0.1, on ? 3.2 : 0.1);
      this.headCone.material.opacity = on ? 0.35 : 0;
      if (this.alarmT >= 7) { this.alarmT = -1; this.alarmLoop?.stop?.(0.4); this.headCone.material.opacity = 0; this.headMat.color.setRGB(0.1, 0.1, 0.1); }
    }
    // tower hollow: stares, head ticks
    if (this.towerHollow?.object.visible) {
      this.towerSeenT = (this.towerSeenT || 0) + dt;
      if (this.towerHollow.head) this.towerHollow.head.rotation.z = 0.35 + (Math.random() < 0.04 ? (Math.random() - 0.5) * 0.5 : 0);
      if (this.towerSeenT > 14) this.towerHollow.object.visible = false;
    }
  }

  _updatePhones(dt, t) {
    const mute = t < this.phoneMuteUntil || this.finT >= 0;
    const near = (p) => this._cam.distanceTo(p) < 5;
    for (const p of this.phones) {
      p.t -= dt;
      if (p.forced > 0) { p.forced -= dt; if (p.cur !== p.vol) { p.cur = p.vol; p.rec.setVolume(p.vol); } continue; }
      if (p.t <= 0) { p.on = !p.on; p.t = p.on ? 7 + Math.random() * 8 : 4 + Math.random() * 9; }
      const want = p.on && !mute && !near(p.pos) && !this._allPower() ? p.vol : 0; // after the grid returns, only the church phone rings
      if (want !== p.cur) { p.cur = want; p.rec.setVolume(want); }
    }
    const cp = this.churchPhone;
    if (cp) {
      const want = this._allPower() && !this.st.phone && !mute ? cp.vol : 0;
      if (want !== cp.cur) { cp.cur = want; cp.rec.setVolume(want); }
    }
  }

  _updateFinale(dt) {
    this.finT += dt;
    const f = this.finT, U = this.sky.U;
    const bt = f * 1.25;
    this.pulse = Math.pow(Math.max(0, Math.sin(bt * Math.PI * 2)), 6) + 0.6 * Math.pow(Math.max(0, Math.sin(bt * Math.PI * 2 - 0.9)), 6);
    U.uPulse.value = this.pulse;
    const k = Math.max(0, f - 5.0);
    U.uFlesh.value = Math.min(1, k / 3.5);
    U.uTear.value = Math.min(1, Math.pow(k / 4.5, 1.6));
    U.uLook.value.set(Math.sin(f * 0.7) * 0.2, Math.cos(f * 0.53) * 0.1);
    const red = Math.min(1, k / 3);
    this.fog.color.copy(this.fogBase).lerp(this.fogRed, red * (0.7 + 0.3 * this.pulse));
    this.fog.density = 0.024 - red * 0.008;
    this.hemi.color.setRGB(0.29 + red * 0.6 * (0.6 + 0.4 * this.pulse), 0.35 - red * 0.3, 0.45 - red * 0.4);
    this.hemi.intensity = 0.42 + red * 0.5 * this.pulse;
    this.lampTint.set(SODIUM).lerp(this._c.set(0xff2010), red);
    this.redLight.distance = 26 + red * 40;
    this.redLight.intensity = 10 + red * 70 * (0.4 + 0.6 * this.pulse);
    if (red > 0 && Math.random() < dt * 2) this.ctx.fx?.shake?.(0.15 + 0.2 * this.pulse, 0.3);
  }

  _updateTension(dt) {
    this.tensionT -= dt;
    if (this.tensionT > 0) return;
    this.tensionT = 0.2;
    const me = this.ctx.getLocalPlayer?.(), pos = me?.position || this._cam;
    let target = 0;
    for (const c of this.creatures) {
      if (!c?.position) continue;
      const d = c.position.distanceTo(pos); if (d > 26) continue;
      const hot = c.state === 'chase' || c.state === 'attack' || c.state === 'investigate';
      target = Math.max(target, hot ? 0.55 + 0.45 * (1 - d / 26) : 0.3 * (1 - d / 26));
    }
    if (this.finT >= 0) target = Math.max(target, 0.8);
    else if (this.blackUntil > this.clock) target = Math.max(target, 0.6);
    this.tension += (target - this.tension) * 0.35;
    if (this.tension < 0.01 && target === 0) this.tension = 0;
    this.ctx.audio?.setTension?.(this.tension);
  }

  // ================================================================== net + save
  getState() {
    const cr = new Array(this.creatures.length);
    for (let i = 0; i < this.creatures.length; i++) { try { cr[i] = this.creatures[i]?.getNetState?.() ?? null; } catch (e) { cr[i] = null; } }
    const s = this.st;
    return { br: s.br.slice(), ph: s.phone, k: s.key, g: s.gate, tx: s.tx, al: s.alarm, c: cr };
  }

  applyState(s) {
    if (!s || this.disposed) return;
    try {
      if (Array.isArray(s.br)) s.br.forEach((v, i) => { if (v && !this.st.br[i]) this._applyBreaker(i, true); });
      if (s.ph && !this.st.phone) this._applyPhone(null, true);
      if (s.k && !this.st.key) this._applyKey(true);
      if (s.g && !this.st.gate) this._applyGate(true);
      if (s.al) this.st.alarm = 1;
      if (s.tx && !this.st.tx) { this.st.tx = 1; this._finale(); }
      this._syncInteract(); this._refreshObjective();
      if (Array.isArray(s.c)) for (let i = 0; i < s.c.length; i++) { const c = this.creatures[i]; if (c && s.c[i] != null) try { c.setNetState?.(s.c[i]); } catch (e) { /* */ } }
    } catch (e) { console.warn('[L7] applyState', e); }
  }

  getSaveData() { const s = this.st; return { br: s.br.slice(), phone: s.phone, key: s.key, gate: s.gate, alarm: s.alarm }; }

  spawnPoints() {
    const pts = [], ph = this._phase();
    const mk = (x, z, yaw) => pts.push({ x, y: H(x, z) + 0.05, z, yaw });
    if (ph === 'church') for (let i = 0; i < 4; i++) mk(-62 + (i % 2) * 2, -21.5 + i * 1.1, Math.PI / 2);
    else if (ph === 'tower' || ph === 'finale') for (let i = 0; i < 4; i++) mk(-3 + i * 2, -92, 0);
    else for (let i = 0; i < 4; i++) mk(-3 + i * 2, 132 + (i % 2), 0);
    return pts;
  }

  autoplayTarget() { return null; }

  // player.js hook: pale clapboard / white church walls blow out under the full beam at room range
  get flashlightScale() { return this.camInside ? 0.45 : 0.85; }

  dispose() {
    this.disposed = true;
    for (const l of this.loops) { try { l?.stop?.(0.4); } catch (e) { /* */ } }
    this.loops.length = 0;
    for (const rm of this.trigs) { try { rm(); } catch (e) { /* */ } }
    this.trigs.length = 0;
    for (const c of this.creatures) { try { c?.dispose?.(); } catch (e) { /* */ } }
    this.creatures.length = 0;
    try { this.towerHollow?.dispose?.(); } catch (e) { /* */ }
    this.timeline.length = 0;
    try { this.ctx.audio?.setTension?.(0); this.ctx.fx?.setGrade?.({ saturation: 1, exposure: 1, tint: [1, 1, 1] }); this.ctx.footstepSound = 'footstep'; } catch (e) { /* */ }
    try {
      this.root.parent?.remove(this.root);
      const mats = new Set();
      this.root.traverse((o) => { o.geometry?.dispose?.(); const m = o.material; if (Array.isArray(m)) m.forEach((x) => mats.add(x)); else if (m) mats.add(m); });
      for (const m of mats) { for (const k of ['map', 'emissiveMap', 'alphaMap', 'roughnessMap']) m[k]?.dispose?.(); m.dispose?.(); }
    } catch (e) { /* */ }
    if (this.ctx.scene?.fog === this.fog) this.ctx.scene.fog = null;
  }
}
