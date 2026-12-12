// CHAPTER III — THE HIVE  (owner: L4)
// Inside the Harvester: a wet, breathing organic labyrinth. Sever 4 nerve stems (each cut = hive alarm: red strobe,
// screams, a brood swarm pours out of the walls, the next membrane peels open), then ride the bone lift down the spine.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  CELL, TUN_H, MAP, H, W, DIRS, ch, isWalk, cx, cz, cellH, isChamber, bfs, mulberry32,
  makeTextures, buildShellGeometry, buildColliders, patchShell, patchPulse, patchStem, HiveFx,
} from './l4/hive.js';

const V = (c, r, y = 0) => new THREE.Vector3(cx(c), y, cz(r));
const VEIN = new THREE.Color(0x2fe0cc), RED = new THREE.Color(0xff2414), FOG_ALARM = new THREE.Color(0x290303);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };

// nerve stems in cut order: nursery (W), cocoon gallery (E), ganglion (N), gut (far NW)
const STEMS = [[6, 16], [33, 16], [31, 3], [6, 3]];
const WHERE = ['the egg nursery, west of the junction', 'the cocoon gallery, east', 'the ganglion, north', 'the gut, far west'];
const VENTS = [[[3, 13], [9, 19], [3, 19]], [[30, 14], [36, 18], [31, 19]], [[27, 3], [35, 4], [30, 1]], [[3, 2], [9, 5], [4, 5]]];
const SWARM_N = 3; // 4 swarms x 3 brood = 12
const SWARM_ROUTE = [[[6, 24], [6, 18], [19, 16], [19, 25]], [[33, 18], [24, 16], [19, 16], [33, 13]], [[31, 5], [29, 9], [16, 9]], [[6, 5], [6, 9], [18, 9], [18, 5]]];
const SLOT_SWARM = 3, NSLOTS = SLOT_SWARM + 4 * SWARM_N;
const RESPAWN = [
  [[[16, 24], [17, 24], [16, 25], [17, 25]], -0.75],
  [[[17, 16], [18, 16], [17, 17], [18, 17]], -Math.PI / 2],
  [[[33, 13], [34, 13], [33, 14], [34, 14]], 0],
  [[[28, 5], [29, 5], [28, 4], [29, 4]], Math.PI],
  [[[17, 9], [19, 9], [18, 8], [16, 9]], 0],
];
const LUNGS = [[1, 3], [11, 11], [13, 13], [38, 15]];
const TOXIC = [[cx(13), cz(9), 8.5], [cx(34), cz(9), 4.6], [cx(12.5), cz(22.5), 5.5]];
const SHAFTS = [[4, 14], [8, 18], [31, 14], [35, 17], [19, 16], [28, 3], [34, 3], [4, 3], [8, 4], [18, 25], [22, 23]];
const BATS = [[16, 26], [5, 24], [24, 7]];
const HUMAN_COCOON = [37, 14], TWITCH_COCOON = [35, 12];

const INTRO = [
  ['HALE', 'Ark hull integrity... zero. We were swallowed. This is the inside of the Harvester.', 5.5],
  ['HALE', 'Four nerve trunks carry its senses through this section. Sever them and it goes blind.', 5.5],
  ['HALE', 'The air is toxic. Breathe at the lung alcoves. And move quietly: the small ones hunt by sound.', 6],
];
const CUT_LINES = [
  [['HALE', 'It felt that. Signal traffic is rerouting... a membrane just peeled open east of the junction.', 5.5]],
  [['HALE', 'Two down. The ganglion north of the gallery is carrying the load now. Something else is waking.', 5.5]],
  [['HALE', 'It is screaming through the walls. Last trunk: the gut, far west. The passage south of the ganglion is open.', 6]],
  [['HALE', 'It is blind. The spinal shaft just opened, north off the long corridor.', 4.5],
    ['HALE', 'Reading a cavity at the bottom of the spine. Metal. Human-made. Take the lift down.', 5]],
];
const LOGS = [
  [['KESTREL · DR. SATO', 'They lay them in the dark, by the thousand. When one hatches, the rest listen.', 5.5],
    ['KESTREL · DR. SATO', 'They hunt by sound. Walk slow. If they swarm you, light them up. They hate the light more than they love the meat.', 7]],
  [['KESTREL · LT. IBARRA', "Ibarra... day... I can't feel my legs anymore. It keeps me warm. Why does it keep me warm?", 6.5],
    ['KESTREL · LT. IBARRA', 'There are others in here with me. Not human. All of them still breathing.', 5.5],
    ['HALE', 'Biosign... faint. No. That was the cocoon breathing.', 4.5]],
  [['KESTREL · CMDR. VOSS', 'The nerves run floor to ceiling, thick as a man. Cut one and the whole ship screams.', 6],
    ['KESTREL · CMDR. VOSS', 'Cut all four and it cannot see you. Then the spine. The spine goes all the way down.', 6]],
  [['KESTREL · ENG. MARLOW', 'Marlow. Voss rode the spine down. Her light went out at four hundred meters. I am going after her.', 6.5],
    ['KESTREL · ENG. MARLOW', "If anyone hears this... the bottom isn't the bottom.", 5]],
];
const LOG_SPOTS = [[7, 24, 0.5, 0.6], null, [22, 6, -0.6, -0.6], [2, 4, -0.4, 0.5]];

export default class Level4 {
  static id = 'l4'; static title = 'CHAPTER III'; static subtitle = 'THE HIVE';

  constructor(ctx) {
    this.ctx = ctx; this.t = 0; this.clock = 0; this.tl = [];
    this.st = { cut: [0, 0, 0, 0], cocoon: 0, sac: 0, bats: [0, 0, 0], lift: 0 };
    this.cutFx = [false, false, false, false];
    this.creatures = new Array(NSLOTS).fill(null);
    this.disp = []; this.loops = []; this.loopRecs = []; this.loopRetryT = 2; this.trigs = [];
    this.subQ = []; this.subT = 0; this.lastObj = null; this.logT = [-99, -99, -99, -99];
    this.alarm = 0; this.netT = 0; this.tenT = 0; this.ambT = 2; this.creakT = 9; this.growlT = 25; this.breathT = 3;
    this.desc = -1; this.completed = false; this.cocT = -1; this.sentCoc = false; this.sentSac = false;
    this.U = { uL4T: { value: 0 }, uL4Br: { value: 1 }, uL4Alarm: { value: 0 }, uL4Dim: { value: 1 }, uL4Src: { value: new THREE.Vector3() } };
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3();
    this._e = new THREE.Euler(); this._c = new THREE.Color();
    this.createCreature = null;
  }
  get nCut() { return this.st.cut[0] + this.st.cut[1] + this.st.cut[2] + this.st.cut[3]; }

  // ================================================================== build
  async build(save) {
    const ctx = this.ctx;
    ctx.setOxygenDrain?.(0.25); ctx.footstepSound = 'footstep'; ctx.setGravity?.(-18);
    ctx.scareDirector = { enabled: true, minGap: 75, maxGap: 170 };
    try { const m = await import('../creatures/creatures.js'); this.createCreature = m.createCreature || null; } catch (e) { console.warn('[L4] creatures unavailable', e); }
    if (this._disposed) return;
    this.low = ctx.quality === 'low';
    this.R = mulberry32(0x4817E);
    this.root = new THREE.Group(); this.root.name = 'L4'; ctx.scene.add(this.root);
    this.floorCells = []; for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (isWalk(c, r) && ch(c, r) !== 'L') this.floorCells.push([c, r]);
    const steps = ['_buildMaterials', '_buildEnv', '_buildShell', '_buildRibs', '_buildDetails', '_buildEggs', '_buildCocoons', '_buildStems',
      '_buildGates', '_buildLungs', '_buildWreck', '_buildLift', '_buildPickups', '_buildFx', '_buildAudio'];
    for (const s of steps) { try { this[s](); } catch (e) { console.error('[L4] build step failed', s, e); } }
    try { buildColliders(ctx.world); } catch (e) { console.error('[L4] colliders', e); }
    // restore checkpoint ({cut,...} or a whole store record {levelSave:{cut}})
    const sv = save && typeof save === 'object' ? (Array.isArray(save.cut) ? save : (save.levelSave && Array.isArray(save.levelSave.cut) ? save.levelSave : null)) : null;
    if (sv) {
      for (let i = 0; i < 4; i++) if (sv.cut[i]) { this._applyCut(i, true); this.cutFx[i] = true; }
      if (sv.cocoon) this._burstCocoon(true);
      if (sv.sac) this._burstSac(true);
      if (Array.isArray(sv.bats)) sv.bats.forEach((v, i) => { if (v) this._takeBat(i, true); });
    }
    for (const s of [0, 1]) this._ensureCreature(s);
    this._refreshInteract(); this._updateSrc();
    this._buildTriggers();
    ctx.fx?.setGrade?.({ saturation: 0.9, exposure: 0.97, tint: [1.07, 0.92, 0.96] });
    ctx.audio?.setTension?.(0.15);
    const n = this.nCut;
    this.subT = 3.5;
    if (n === 0) this._queue(INTRO);
    else if (n < 4) this._queue([['HALE', `Systems back. ${n} of 4 nerve trunks severed. Next: ${WHERE[n]}.`, 5]]);
    else this._queue([['HALE', 'It is still blind. Get to the spinal shaft and ride the lift down.', 4.5]]);
  }

  _keep(o) { this.disp.push(o); return o; }
  _mat(m) { this.disp.push(m); return m; }

  _buildMaterials() {
    const U = this.U, tx = this.tx = makeTextures(this.R, (t) => this.disp.push(t));
    tx.flesh.repeat.set(1.6, 1.6); tx.fleshE.repeat.set(1.6, 1.6);
    this.wallMat = this._mat(new THREE.MeshStandardMaterial({ map: tx.flesh, emissiveMap: tx.fleshE, emissive: VEIN.clone(), emissiveIntensity: 0.85, roughness: 0.42, metalness: 0.08, bumpMap: tx.flesh, bumpScale: 3.2 }));
    this.floorMat = this._mat(new THREE.MeshStandardMaterial({ map: tx.floor, emissiveMap: tx.floorE, emissive: VEIN.clone(), emissiveIntensity: 0.4, roughness: 0.32, metalness: 0.12, bumpMap: tx.floor, bumpScale: 2.6 }));
    this.ceilMat = this._mat(new THREE.MeshStandardMaterial({ map: tx.flesh, emissiveMap: tx.fleshE, emissive: VEIN.clone(), emissiveIntensity: 0.55, color: 0xa08890, roughness: 0.5, metalness: 0.05, bumpMap: tx.flesh, bumpScale: 3 }));
    patchShell(this.wallMat, U, 0); patchShell(this.floorMat, U, 1); patchShell(this.ceilMat, U, 2);
    this.shaftWallMat = this._mat(new THREE.MeshStandardMaterial({ map: tx.flesh, emissiveMap: tx.fleshE, emissive: VEIN.clone(), emissiveIntensity: 0.7, roughness: 0.78, bumpMap: tx.flesh, bumpScale: 3, side: THREE.BackSide })); // always face-on and ~1.6 m from the riders: rough, or the flashlight blooms it white
    this.boneMat = this._mat(new THREE.MeshStandardMaterial({ color: 0x6a5a46, roughness: 0.62, metalness: 0.04, bumpMap: tx.flesh, bumpScale: 1.4 }));
    this.chitinMat = this._mat(new THREE.MeshStandardMaterial({ color: 0x150f10, roughness: 0.22, metalness: 0.45 }));
    this.tendrilMat = this._mat(new THREE.MeshStandardMaterial({ color: 0x3a1018, roughness: 0.3, metalness: 0.05, bumpMap: tx.flesh, bumpScale: 1 }));
    this.veinMat = this._mat(new THREE.MeshStandardMaterial({ color: 0x050505, emissive: VEIN.clone(), emissiveIntensity: 2.4 }));
    this.sacMat = this._mat(new THREE.MeshStandardMaterial({ color: 0x8a6440, map: tx.mem, emissive: 0xff7a22, emissiveIntensity: 0.32, roughness: 0.12, metalness: 0.0 }));
    patchPulse(this.sacMat, U, 'sac', 0.05, 2.1, 0.7);
    this.lungMat = this._mat(new THREE.MeshStandardMaterial({ color: 0xc86a7c, map: tx.mem, emissive: 0xff5a7a, emissiveIntensity: 0.45, roughness: 0.18 }));
    patchPulse(this.lungMat, U, 'lung', 0.16, 1.15, 0.9);
    this.silkMat = this._mat(new THREE.MeshStandardMaterial({ map: tx.silk, color: 0x8a8272, roughness: 0.82, metalness: 0, bumpMap: tx.silk, bumpScale: 2.5 }));
    this.memMat = this._mat(new THREE.MeshStandardMaterial({ map: tx.mem, color: 0x6a3038, emissiveMap: tx.fleshE, emissive: 0xff3a50, emissiveIntensity: 0.4, side: THREE.DoubleSide, roughness: 0.88, metalness: 0 })); // face-on to the eye-mounted flashlight: keep it rough or it blooms white
    // decorative nerve cords: dark wet flesh with cyan pulses climbing them (bright + smooth read as neon tubes)
    this.stemDecoMat = this._mat(new THREE.MeshStandardMaterial({ color: 0x2a1218, emissive: VEIN.clone(), emissiveIntensity: 0.5, roughness: 0.55, metalness: 0.05, bumpMap: tx.flesh, bumpScale: 1.5 }));
    patchStem(this.stemDecoMat, U, 'd', { value: 0 });
    this.pulseMats = [this.wallMat, this.floorMat, this.ceilMat, this.veinMat, this.stemDecoMat, this.shaftWallMat];
  }

  _buildEnv() {
    const ctx = this.ctx;
    this.fogBase = new THREE.Color(0x0a0306);
    this.fog = new THREE.FogExp2(this.fogBase.clone(), this.low ? 0.07 : 0.066); ctx.scene.fog = this.fog; ctx.scene.background = this.fog.color;
    this.hemi = new THREE.HemisphereLight(0x6a7a88, 0x3a0c14, 0.3); this.root.add(this.hemi);
  }

  _buildShell() {
    const g = buildShellGeometry(this.R);
    for (const [geo, mat] of [[g.walls, this.wallMat], [g.floors, this.floorMat], [g.ceils, this.ceilMat]]) {
      this._keep(geo); const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.receiveShadow = true; this.root.add(m);
    }
  }

  _inst(geo, mat, list, fn, keepGeo = true) {
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((it, i) => { fn(it, this._m, i); mesh.setMatrixAt(i, this._m); });
    mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere?.();
    this.root.add(mesh); if (keepGeo) this._keep(geo); return mesh;
  }

  // corridor rib arches on cell boundaries + big chamber ribs vaulting toward each chamber's centre
  _buildRibs() {
    const R = this.R;
    const parts = [];
    const tor = new THREE.TorusGeometry(1.56, 0.13, 6, 16, Math.PI); tor.translate(0, 1.84, 0); parts.push(tor);
    for (const s of [-1, 1]) { const p = new THREE.CylinderGeometry(0.13, 0.2, 1.84, 6); p.translate(s * 1.56, 0.92, 0); parts.push(p); }
    for (let k = 1; k < 8; k++) { const a = (k / 8) * Math.PI, s = new THREE.SphereGeometry(0.2, 6, 4); s.scale(1, 0.7, 1.3); s.translate(Math.cos(a) * 1.56, 1.84 + Math.sin(a) * 1.56, 0); parts.push(s); }
    const arch = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p))); parts.forEach((p) => p.dispose());
    const arches = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      if (!isWalk(c, r) || isChamber(c, r)) continue;
      if (isWalk(c + 1, r) && !isChamber(c + 1, r)) arches.push([cx(c) + CELL / 2, cz(r), Math.PI / 2]);
      if (isWalk(c, r + 1) && !isChamber(c, r + 1)) arches.push([cx(c), cz(r) + CELL / 2, 0]);
    }
    this._inst(arch, this.boneMat, arches, ([x, z, ry], m) => { m.makeRotationY(ry + (R() - 0.5) * 0.08); m.setPosition(x, 0, z); });
    // chamber ribs
    const seen = new Set(), ribs = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      if (!isChamber(c, r) || seen.has(r * W + c)) continue;
      const comp = [], q = [[c, r]]; seen.add(r * W + c);
      while (q.length) { const [a, b] = q.pop(); comp.push([a, b]); for (const [dc, dr] of DIRS) { const nc = a + dc, nr = b + dr; if (isChamber(nc, nr) && !seen.has(nr * W + nc)) { seen.add(nr * W + nc); q.push([nc, nr]); } } }
      if (comp.length < 6) continue;
      let mx = 0, mz = 0; for (const [a, b] of comp) { mx += cx(a); mz += cz(b); } mx /= comp.length; mz /= comp.length;
      for (const [a, b] of comp) for (const [dc, dr] of DIRS) {
        if (isWalk(a + dc, b + dr) || R() < 0.45) continue;
        const h = cellH(a, b), x0 = cx(a) + dc * 1.55, z0 = cz(b) + dr * 1.55;
        const ex = x0 + (mx - x0) * 0.6, ez = z0 + (mz - z0) * 0.6;
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x0, -0.1, z0), new THREE.Vector3(x0 - dc * 0.35, h * 0.55, z0 - dr * 0.35),
          new THREE.Vector3(x0 + (ex - x0) * 0.25, h + 0.5, z0 + (ez - z0) * 0.25), new THREE.Vector3(ex, h + 1.5, ez)]);
        ribs.push(new THREE.TubeGeometry(curve, 18, 0.16 + R() * 0.1, 6, false));
      }
    }
    if (ribs.length) { const g = this._keep(mergeGeometries(ribs)); ribs.forEach((x) => x.dispose()); this.root.add(new THREE.Mesh(g, this.boneMat)); }
  }

  _buildDetails() {
    const R = this.R, low = this.low;
    // bioluminescent pustules along floor and ceiling seams
    const pus = [];
    for (const [c, r] of this.floorCells) for (const [a, b] of DIRS) {
      if (isWalk(c + a, r + b)) continue;
      const h = cellH(c, r), n = R() < 0.55 ? 2 + (R() * 3 | 0) : 0;
      for (let i = 0; i < n; i++) {
        const t = (R() - 0.5) * 3.0, ceil = R() < 0.3, x = cx(c) + a * 1.62 + (-b) * t, z = cz(r) + b * 1.62 + a * t;
        pus.push([x, ceil ? h - 0.05 : 0.04, z, 0.05 + R() * 0.11]);
      }
    }
    const pg = new THREE.SphereGeometry(1, 7, 5);
    this._inst(pg, this.veinMat, pus, ([x, y, z, s], m) => { m.makeScale(s, s * 0.7, s); m.setPosition(x, y, z); });
    // hanging tendrils with glowing tips (tunnels + chambers). Own RNG: their count depends on the quality setting,
    // and the deco stems below add colliders, which must come out identical on every peer.
    const tubes = [], tips = [], RT = mulberry32(6262);
    for (const [c, r] of this.floorCells) {
      const ch0 = isChamber(c, r), n = RT() < (low ? 0.35 : 0.65) ? 1 + (RT() < 0.35 ? 1 : 0) : 0;
      for (let i = 0; i < n; i++) {
        const top = cellH(c, r) + (ch0 ? 1.0 : -0.15), x = cx(c) + (RT() - 0.5) * 3, z = cz(r) + (RT() - 0.5) * 3;
        const len = ch0 ? 1.5 + RT() * 3.5 : 0.5 + RT() * 1.2;
        const a = new THREE.Vector3(x, top, z), b = new THREE.Vector3(x + (RT() - 0.5) * 0.7, top - len * 0.55, z + (RT() - 0.5) * 0.7), e = new THREE.Vector3(x + (RT() - 0.5) * 0.4, top - len, z + (RT() - 0.5) * 0.4);
        tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, b, e]), 6, 0.025 + RT() * 0.05, 4, false)); tips.push(e);
      }
    }
    if (tubes.length) { const tg = this._keep(mergeGeometries(tubes)); tubes.forEach((t) => t.dispose()); this.root.add(new THREE.Mesh(tg, this.tendrilMat)); }
    this._inst(new THREE.SphereGeometry(0.06, 6, 4), this.veinMat, tips, (p, m) => m.makeTranslation(p.x, p.y, p.z));
    // decorative nerve stems floor-to-ceiling in the chambers
    const avoid = [...STEMS, ...VENTS.flat(), HUMAN_COCOON, TWITCH_COCOON];
    const deco = [];
    for (const [c, r] of this.floorCells) {
      if (!isChamber(c, r) || ch(c, r) === 'S' || ch(c, r) === 'h' || R() > 0.2) continue;
      if (avoid.some(([a, b]) => Math.abs(a - c) + Math.abs(b - r) < 2)) continue;
      const x = cx(c) + (R() - 0.5) * 1.6, z = cz(r) + (R() - 0.5) * 1.6, rad = 0.09 + R() * 0.14;
      deco.push([x, z, rad, cellH(c, r) + 1.6]);
      this.ctx.world?.addBox?.(new THREE.Vector3(x - rad - 0.1, 0, z - rad - 0.1), new THREE.Vector3(x + rad + 0.1, 14, z + rad + 0.1));
    }
    const dg = new THREE.CylinderGeometry(1, 1.25, 1, 8, 12, true); dg.translate(0, 0.5, 0);
    this._inst(dg, this.stemDecoMat, deco, ([x, z, rad, h], m) => { m.makeScale(rad, h, rad); m.setPosition(x, 0, z); });
    this.decoStems = deco;
  }

  // hundreds of instanced egg sacs in the nursery + a few spilling into the tunnel; one special sac bursts
  _buildEggs() {
    const R = mulberry32(5150), low = this.low, cap = low ? 240 : 430, out = [];
    const nursery = this.floorCells.filter(([c, r]) => (ch(c, r) === 'e' || ch(c, r) === 'a'));
    const stem = STEMS[0];
    for (const [c, r] of nursery) {
      const h = cellH(c, r);
      for (const [a, b] of DIRS) {
        if (isWalk(c + a, r + b)) continue;
        const n = 5 + (R() * 6 | 0);
        for (let i = 0; i < n; i++) {
          // wall bulge ~ 0.4*sin(pi*v)*taper (see hive.js panel); half-embed each sac in it
          const t = (R() - 0.5) * 3.0, up = R() < 0.4 ? 0.3 + R() * (h - 2) : 0, s = 0.34 + R() * 0.42 + (up > 0 ? 0 : 0.1);
          const v = clamp01(up / h), taper = Math.pow(Math.max(0.05, Math.cos(Math.PI * t / CELL)), 0.75);
          const bul = (0.38 * Math.sin(Math.PI * v) + 0.12) * taper;
          const inset = CELL / 2 - bul - 0.12 * s;
          out.push([cx(c) + a * inset + (-b) * t, Math.max(0, up - 0.3 * s), cz(r) + b * inset + a * t, s, R() * 6.28, up > 0 ? (0.9 + R() * 0.4) * 1 : 0, a, b]);
        }
      }
      // ceiling clusters
      if (R() < 0.55) for (let i = 0; i < 4; i++) out.push([cx(c) + (R() - 0.5) * 2.6, h - 0.2 + 1.0 * R(), cz(r) + (R() - 0.5) * 2.6, 0.2 + R() * 0.2, R() * 6.28, Math.PI]);
      // floor mounds away from the main path and the stem
      const md = Math.abs(c - stem[0]) + Math.abs(r - stem[1]);
      if (md >= 2 && r !== 16 && R() < 0.45) {
        const x0 = cx(c) + (R() - 0.5) * 1.2, z0 = cz(r) + (R() - 0.5) * 1.2;
        for (let i = 0; i < 7; i++) { const a = R() * 6.28, d = R() * 0.7; out.push([x0 + Math.cos(a) * d, 0, z0 + Math.sin(a) * d, 0.24 + R() * 0.34, R() * 6.28, 0]); }
        this.ctx.world?.addBox?.(new THREE.Vector3(x0 - 0.75, 0, z0 - 0.75), new THREE.Vector3(x0 + 0.75, 0.85, z0 + 0.75));
      }
    }
    // spill into the west tunnel
    for (let c = 11; c <= 15; c++) for (const b of [-1, 1]) for (let i = 0; i < 3; i++) out.push([cx(c) + (R() - 0.5) * 3, 0, cz(16) + b * (1.3 - R() * 0.15), 0.18 + R() * 0.2, R() * 6.28, 0]);
    while (out.length > cap) out.splice((R() * out.length) | 0, 1);
    const g = new THREE.SphereGeometry(0.5, 14, 10); g.scale(1, 1.3, 1); g.translate(0, 0.52, 0);
    // wall sacs tilt out of the wall (their +Y points into the tunnel), floor sacs stand upright
    const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
    this.sacs = this._inst(g, this.sacMat, out, ([x, y, z, s, ry, tilt, a, b], m) => {
      if (tilt && a !== undefined) { dir.set(-a * Math.sin(tilt), Math.cos(tilt), -b * Math.sin(tilt)).normalize(); this._q.setFromUnitVectors(up, dir); }
      else { this._e.set(tilt || 0, ry, 0); this._q.setFromEuler(this._e); }
      m.compose(this._v.set(x, y, z), this._q, this._s.set(s, s * (0.9 + (ry % 0.3)), s));
    });
    this.sacs.frustumCulled = false;
    // the sac that bursts as you pass (west tunnel, north wall)
    const bs = new THREE.Mesh(g, this.sacMat); bs.position.set(cx(13) + 0.6, 0, cz(16) - 1.05); bs.scale.set(1.35, 1.45, 1.35); this.root.add(bs);
    this.burstSac = bs; this.sacPos = bs.position.clone().setY(0.9);
    const ring = new THREE.TorusGeometry(0.6, 0.12, 6, 14); ring.rotateX(Math.PI / 2); this._keep(ring);
    this.sacRim = new THREE.Mesh(ring, this.tendrilMat); this.sacRim.position.set(bs.position.x, 0.08, bs.position.z); this.root.add(this.sacRim);
  }

  _buildCocoons() {
    const R = mulberry32(8080), out = [], claws = [], strands = [];
    const prof = []; for (let i = 0; i <= 16; i++) { const y = i / 16; prof.push(new THREE.Vector2(Math.max(0.001, 0.5 * Math.pow(Math.sin(Math.PI * y), 0.75) * (1 + 0.07 * Math.sin(y * 31))), y)); }
    const cg = new THREE.LatheGeometry(prof, 14); this._keep(cg);
    const gallery = this.floorCells.filter(([c, r]) => ch(c, r) === 'g' || ch(c, r) === 'b');
    const avoid = [HUMAN_COCOON, TWITCH_COCOON, STEMS[1], ...VENTS[1], [34, 12], [29, 17]];
    for (const [c, r] of gallery) {
      if (avoid.some(([a, b]) => Math.abs(a - c) + Math.abs(b - r) < 2)) continue;
      const h = cellH(c, r);
      for (const [a, b] of DIRS) {
        if (isWalk(c + a, r + b) || R() < 0.25) continue;
        const t = (R() - 0.5) * 2.2, x = cx(c) + a * 1.05 + (-b) * t, z = cz(r) + b * 1.05 + a * t;
        const hang = R() < 0.5, len = hang ? 2.2 + R() * 1.4 : 1.7 + R() * 1.1, rad = 0.65 + R() * 0.7;
        const y = hang ? h - 0.4 - len - R() * 0.8 : 0;
        out.push([x, y, z, rad, len, R() * 6.28, hang ? 0 : -0.12 * 1, a, b]);
        if (hang) strands.push([x, y + len, z, h + 1.5 - (y + len)]);
        else this.ctx.world?.addBox?.(new THREE.Vector3(x - 0.4 * rad, 0, z - 0.4 * rad), new THREE.Vector3(x + 0.4 * rad, len, z + 0.4 * rad));
        if (R() < 0.45) for (let k = 0; k < 2 + (R() * 3 | 0); k++) claws.push([x, y + len * (0.3 + R() * 0.5), z, R() * 6.28, 0.5 + R() * 0.7, rad]);
      }
    }
    this.cocoons = this._inst(cg, this.silkMat, out, ([x, y, z, rad, len, ry, tilt, a, b], m) => {
      this._e.set(b * tilt, ry, -a * tilt); this._q.setFromEuler(this._e); m.compose(this._v.set(x, y, z), this._q, this._s.set(rad, len, rad));
    }, false);
    this.cocoonData = out;
    const sg = new THREE.CylinderGeometry(0.03, 0.05, 1, 4); sg.translate(0, 0.5, 0);
    this._inst(sg, this.silkMat, strands, ([x, y, z, l], m) => { m.makeScale(1, Math.max(0.1, l), 1); m.setPosition(x, y, z); });
    const kg = new THREE.ConeGeometry(0.05, 1, 5); kg.translate(0, 0.5, 0); kg.rotateZ(-Math.PI / 2 + 0.3);
    this._inst(kg, this.chitinMat, claws, ([x, y, z, ry, l, rad], m) => { this._e.set(0, ry, (Math.random() - 0.5) * 0.6); this._q.setFromEuler(this._e); m.compose(this._v.set(x, y, z), this._q, this._s.set(l, 1, 1)); const off = this._v2.set(0.35 * rad, 0, 0).applyQuaternion(this._q); m.elements[12] += off.x; m.elements[14] += off.z; });
    // the human cocoon (Kestrel crew) against the east wall, recorder in a free hand
    {
      const [c, r] = HUMAN_COCOON, g = new THREE.Group(); g.position.set(cx(c) + 1.05, 0, cz(r)); g.rotation.y = Math.PI / 2; g.rotation.x = 0;
      const body = new THREE.Mesh(cg, this.silkMat); body.scale.set(0.62, 1.95, 0.55); body.rotation.x = -0.1; g.add(body);
      const helm = this._keep(new THREE.SphereGeometry(0.2, 16, 12)), visG = this._keep(new THREE.SphereGeometry(0.17, 16, 10, -1.1, 2.2, 0.9, 1.1));
      const suit = this._mat(new THREE.MeshStandardMaterial({ color: 0x8a847a, roughness: 0.78, bumpMap: this.tx.silk, bumpScale: 0.6 })); // grimy: a white helmet blooms in the flashlight
      const vis = this._mat(new THREE.MeshStandardMaterial({ color: 0x3a2a08, metalness: 1, roughness: 0.12, emissive: 0x1a0c00 }));
      const hm = new THREE.Mesh(helm, suit); hm.position.set(0, 1.62, 0.12); g.add(hm);
      const vm = new THREE.Mesh(visG, vis); vm.position.set(0, 1.6, 0.17); g.add(vm);
      const armG = this._keep(new THREE.CapsuleGeometry(0.065, 0.5, 3, 8)); const arm = new THREE.Mesh(armG, suit); arm.position.set(0.28, 1.05, 0.25); arm.rotation.set(0.9, 0, -0.5); g.add(arm);
      const recG = this._keep(new THREE.BoxGeometry(0.2, 0.08, 0.26)); this.recM = this._mat(new THREE.MeshStandardMaterial({ color: 0xbdb6a6, roughness: 0.6 }));
      const rec = new THREE.Mesh(recG, this.recM); rec.position.set(0.42, 0.82, 0.52); rec.rotation.y = 0.5; g.add(rec);
      this.recLed = this._mat(new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffa020, emissiveIntensity: 2 }));
      const led = new THREE.Mesh(this._keep(new THREE.SphereGeometry(0.025, 6, 4)), this.recLed); led.position.set(0.45, 0.88, 0.58); g.add(led);
      this.root.add(g); this.humanCocoon = g;
      this.ctx.world?.addBox?.(new THREE.Vector3(g.position.x - 0.5, 0, g.position.z - 0.5), new THREE.Vector3(g.position.x + 0.5, 1.9, g.position.z + 0.5));
      this.ctx.interact?.add?.({ id: 'l4_log1', object: rec, radius: 2.4, prompt: 'Take the recorder from the cocoon', holdTime: 0, enabled: true, onInteract: () => this.ctx.levelEvent?.('log', { i: 1 }) });
    }
    // the cocoon that twitches and bursts (north exit of the gallery)
    {
      const [c, r] = TWITCH_COCOON, g = new THREE.Group(); g.position.set(cx(c) + 0.85, 0, cz(r) - 0.2);
      const body = new THREE.Mesh(cg, this.silkMat); body.scale.set(1.45, 2.7, 1.3); g.add(body);
      const torn = this._mat(new THREE.MeshStandardMaterial({ map: this.tx.silk, color: 0x6a5f50, roughness: 0.7, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }));
      const tg = this._keep(new THREE.LatheGeometry(prof.slice(0, 10), 14, 0, Math.PI * 1.4));
      const tm = new THREE.Mesh(tg, torn); tm.scale.set(1.5, 2.7, 1.35); tm.visible = false; g.add(tm);
      const goo = this._mat(new THREE.MeshStandardMaterial({ color: 0x2a3a10, emissive: 0x3a5a10, emissiveIntensity: 0.4, roughness: 0.05, transparent: true, opacity: 0.85 }));
      const gm = new THREE.Mesh(this._keep(new THREE.CircleGeometry(1.4, 20)), goo); gm.rotation.x = -Math.PI / 2; gm.position.y = 0.02; gm.visible = false; g.add(gm);
      this.root.add(g); this.twitch = { g, body, torn: tm, goo: gm, pos: g.position.clone().setY(1.2) };
      this.twitchBox = this.ctx.world?.addBox?.(new THREE.Vector3(g.position.x - 0.55, 0, g.position.z - 0.55), new THREE.Vector3(g.position.x + 0.55, 2.6, g.position.z + 0.55));
    }
  }

  _buildStems() {
    this.stems = [];
    const R = mulberry32(3131);
    STEMS.forEach(([c, r], i) => {
      const x = cx(c), z = cz(r), top = cellH(c, r) + 2.2, cutY = 1.3;
      const g = new THREE.Group(); g.position.set(x, 0, z); this.root.add(g);
      const sev = { value: 0 };
      const mat = this._mat(new THREE.MeshStandardMaterial({ color: 0x0c2624, emissive: VEIN.clone(), emissiveIntensity: 1.5, roughness: 0.55, metalness: 0.05, bumpMap: this.tx.flesh, bumpScale: 1.2 }));
      patchStem(mat, this.U, 'h', sev);
      const lumpy = (geo, amp) => { const p = geo.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k), a = Math.atan2(p.getZ(k), p.getX(k)), f = 1 + amp * Math.sin(y * 2.3 + a * 3) * Math.sin(y * 0.7 + i); p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); } geo.computeVertexNormals(); return geo; };
      const lowG = lumpy(new THREE.CylinderGeometry(0.44, 0.66, cutY, 16, 6), 0.08); lowG.translate(0, cutY / 2, 0); this._keep(lowG);
      const upL = top - cutY, upG = lumpy(new THREE.CylinderGeometry(0.62, 0.44, upL, 16, 24), 0.1); upG.translate(0, -upL / 2, 0); this._keep(upG);
      const lower = new THREE.Mesh(lowG, mat); g.add(lower);
      const upper = new THREE.Mesh(upG, mat); upper.position.y = top; g.add(upper);
      // root tendrils spreading over floor and ceiling
      const roots = [];
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2 + R() * 0.4, d = 1.6 + R() * 1.8, ceil = k % 2 === 1, y0 = ceil ? top - 2.4 : 0.35, y1 = ceil ? top - 2.0 : 0.04;
        const pts = [new THREE.Vector3(0, ceil ? y0 - 0.6 : y0 + 0.5, 0), new THREE.Vector3(Math.cos(a) * d * 0.4, y0, Math.sin(a) * d * 0.4), new THREE.Vector3(Math.cos(a + 0.3) * d, y1, Math.sin(a + 0.3) * d)];
        roots.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.09 + R() * 0.06, 5, false));
      }
      const rg = this._keep(mergeGeometries(roots)); roots.forEach((x) => x.dispose());
      const rootM = new THREE.Mesh(rg, this.tendrilMat); g.add(rootM);
      const ringG = this._keep(new THREE.TorusGeometry(0.62, 0.06, 8, 28)); ringG.rotateX(Math.PI / 2);
      const ringM = this._mat(new THREE.MeshBasicMaterial({ color: 0x9ffff0 }));
      const ring = new THREE.Mesh(ringG, ringM); ring.position.y = cutY; g.add(ring);
      const light = new THREE.PointLight(VEIN.clone(), 7, 13, 2); light.position.set(0, 2.4, 0); g.add(light);
      this.ctx.world?.addBox?.(new THREE.Vector3(x - 0.62, 0, z - 0.62), new THREE.Vector3(x + 0.62, 14, z + 0.62));
      this.ctx.interact?.add?.({ id: 'l4_stem' + i, object: ring, radius: 2.5, prompt: 'Sever the nerve stem', holdTime: 3, enabled: false,
        onInteract: () => { if (!this.st.cut[i] && i === this.nCut && !this.st.lift) this.ctx.levelEvent?.('cut', { i }); } });
      this.stems.push({ g, lower, upper, ring, ringM, light, mat, sev, top, cut: false, cutT: -1, pos: new THREE.Vector3(x, cutY, z) });
    });
  }

  _buildGates() {
    this.gates = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const k = ch(c, r); if (!'1234'.includes(k)) continue;
      const ns = isWalk(c, r - 1) && isWalk(c, r + 1), x = cx(c), z = cz(r);
      const box = this.ctx.world?.addBox?.(ns ? new THREE.Vector3(x - 1.75, 0, z - 0.35) : new THREE.Vector3(x - 0.35, 0, z - 1.75), ns ? new THREE.Vector3(x + 1.75, TUN_H, z + 0.35) : new THREE.Vector3(x + 0.35, TUN_H, z + 1.75));
      this.gates[+k - 1] = { x, z, ry: ns ? 0 : Math.PI / 2, open: 0, target: 0, box, pos: new THREE.Vector3(x, 1.6, z), sounded: false };
    }
    // one petal = a cupped 60-degree sector around +X; 6 per gate
    const pos = [], idx = [], uv = [], RS = 5, AS = 6;
    for (let i = 0; i <= RS; i++) for (let j = 0; j <= AS; j++) {
      const rr = 0.04 + 0.96 * i / RS, a = (j / AS - 0.5) * (Math.PI / 3); // never collapse ring 0 (zero normals -> NaN bloom)
      pos.push(Math.cos(a) * rr, Math.sin(a) * rr, 0.22 * (1 - rr * rr)); uv.push(0.5 + Math.cos(a) * rr * 0.5, 0.5 + Math.sin(a) * rr * 0.5);
    }
    for (let i = 0; i < RS; i++) for (let j = 0; j < AS; j++) { const a = i * (AS + 1) + j, b = a + 1, c = a + AS + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); pg.setIndex(idx); pg.computeVertexNormals();
    this.petals = this._inst(pg, this.memMat, new Array(this.gates.length * 6).fill(0), (_, m) => m.identity());
    this.petals.frustumCulled = false;
    const rim = new THREE.TorusGeometry(1, 0.13, 8, 32);
    this._inst(rim, this.tendrilMat, this.gates, (gt, m) => { this._e.set(0, gt.ry, 0); this._q.setFromEuler(this._e); m.compose(this._v.set(gt.x, 1.62, gt.z), this._q, this._s.set(1.72, 1.62, 1.6)); });
    this._updateGates(0, true);
  }
  _updateGates(dt, force) {
    if (!this.gates || !this.petals) return;
    const m = this._m, t1 = this._t1 || (this._t1 = new THREE.Matrix4()), t2 = this._t2 || (this._t2 = new THREE.Matrix4());
    for (let gi = 0; gi < this.gates.length; gi++) {
      const gt = this.gates[gi]; if (!gt) continue;
      gt.target = this.nCut >= gi + 1 ? 1 : 0;
      if (gt.open !== gt.target) {
        gt.open = Math.min(1, gt.open + dt / 2.6);
        if (!gt.sounded) { gt.sounded = true; this.ctx.audio?.play?.('squelch', { position: gt.pos, volume: 0.9 }); this.ctx.audio?.play?.('door', { position: gt.pos, volume: 0.7, pitch: 0.6 }); this.ctx.audio?.play?.('creak', { position: gt.pos, volume: 0.6 }); }
        if (gt.open > 0.55 && gt.box != null) { this.ctx.world?.removeBox?.(gt.box); gt.box = null; }
      }
      const o = smooth(gt.open), wob = gt.target === 0 ? 0.035 * Math.sin(this.t * 1.7 + gi) : 0; // closed membranes breathe
      for (let k = 0; k < 6; k++) {
        const ang = k * Math.PI / 3 + Math.PI / 6, chord = 0.866;
        this._e.set(0, gt.ry, 0); this._q.setFromEuler(this._e);
        m.compose(this._v.set(gt.x, 1.62, gt.z), this._q, this._s.set(1.74 * (1 + wob), 1.62, 1));
        m.multiply(t1.makeRotationZ(ang));
        m.multiply(t1.makeTranslation(chord, 0, 0)).multiply(t2.makeRotationY(-o * 2.0)).multiply(t1.makeScale(1 - o * 0.55, 1 - o * 0.3, 1)).multiply(t2.makeTranslation(-chord, 0, 0));
        this.petals.setMatrixAt(gi * 6 + k, m);
      }
    }
    this.petals.instanceMatrix.needsUpdate = true;
  }

  _buildLungs() {
    const R = mulberry32(2626), alv = [];
    this.lungs = LUNGS.map(([c, r]) => {
      const x = cx(c), z = cz(r);
      for (const [a, b] of DIRS) {
        if (isWalk(c + a, r + b)) continue;
        for (let i = 0; i < 6; i++) { const t = (R() - 0.5) * 2.6, y = 0.3 + R() * 2.6; alv.push([x + a * 1.35 + (-b) * t, y, z + b * 1.35 + a * t, 0.25 + R() * 0.32]); }
      }
      for (let i = 0; i < 5; i++) alv.push([x + (R() - 0.5) * 2.2, TUN_H - 0.2, z + (R() - 0.5) * 2.2, 0.25 + R() * 0.25]);
      const pos = new THREE.Vector3(x, 1.0, z);
      this.ctx.addOxygenZone?.(pos, 2.4);
      return { pos };
    });
    const g = new THREE.SphereGeometry(1, 12, 9);
    this._inst(g, this.lungMat, alv, ([x, y, z, s], m) => { m.makeScale(s, s * 0.85, s); m.setPosition(x, y, z); });
  }

  _buildWreck() {
    const g = new THREE.Group(); g.position.set(cx(21.3), 0, cz(25.4)); g.rotation.y = 0.5; this.root.add(g); this.wreck = g;
    // grimy, flesh-stained hull: a pale smooth hull face-on to the eye-mounted flashlight tone-maps to a white blob
    const hull = this._mat(new THREE.MeshStandardMaterial({ color: 0x58524b, roughness: 0.8, metalness: 0.25, bumpMap: this.tx.flesh, bumpScale: 0.8 }));
    const scorch = this._mat(new THREE.MeshStandardMaterial({ color: 0x241e1a, roughness: 0.85, metalness: 0.2 }));
    const red = this._mat(new THREE.MeshStandardMaterial({ color: 0x8a1c14, roughness: 0.6 }));
    const add = (geo, mat, x, y, z, rx, ry, rz) => { this._keep(geo); const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); g.add(m); return m; };
    // crumpled body: three segments buckled at angles, nose cone torn off
    const crumple = (geo, amp, seed) => { const R = mulberry32(seed), p = geo.attributes.position; for (let k = 0; k < p.count; k++) { const f = 1 - amp * R(); p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * (1 - amp * R())); } geo.computeVertexNormals(); return geo; };
    add(crumple(new THREE.CylinderGeometry(1.4, 1.4, 2.6, 20, 4), 0.18, 1), scorch, 0, 1.25, 0, Math.PI / 2 - 0.15, 0, 0.1);
    add(crumple(new THREE.CylinderGeometry(1.4, 1.35, 2.2, 20, 4), 0.25, 2), hull, 0.4, 1.0, 2.3, Math.PI / 2 + 0.35, 0.3, 0);
    add(crumple(new THREE.CylinderGeometry(1.42, 1.42, 0.3, 20), 0.1, 3), red, 0.2, 1.15, 1.3, Math.PI / 2 + 0.1, 0.15, 0);
    add(crumple(new THREE.ConeGeometry(1.35, 2.4, 20, 3), 0.2, 4), hull, -2.6, 0.9, -1.8, 1.9, 0.6, 0.4);
    add(new THREE.BoxGeometry(0.1, 1.4, 1.1), hull, 1.5, 0.7, -0.6, 0, 0, 0.5);
    add(new THREE.BoxGeometry(0.1, 1.2, 1.0), scorch, -1.3, 0.4, 0.8, 0.3, 0, -1.2);
    // Ark chitin plates jutting from the floor around it, flesh grown over everything
    for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3, d = 3.2 + (k % 3) * 0.6; add(new THREE.CylinderGeometry(1.6, 1.6, 0.4 + (k % 2) * 0.4, 12, 1, true, 0, 1.4), this.chitinMat, Math.cos(a) * d, 0.6, Math.sin(a) * d, 0.3 * (k % 2 ? 1 : -1), a, 0.5).material.side = THREE.DoubleSide; }
    const R = mulberry32(99), tubes = [];
    for (let k = 0; k < 14; k++) {
      const a = R() * 6.28, b = new THREE.Vector3(Math.cos(a) * 4.5, 0.05, Math.sin(a) * 4.5);
      tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([b, new THREE.Vector3(Math.cos(a) * 2.2, 1.6 + R(), Math.sin(a) * 2.2), new THREE.Vector3((R() - 0.5) * 1.5, 2.2 + R() * 0.4, (R() - 0.5) * 3)]), 12, 0.08 + R() * 0.1, 5, false));
    }
    const tg = this._keep(mergeGeometries(tubes)); tubes.forEach((x) => x.dispose()); g.add(new THREE.Mesh(tg, this.tendrilMat));
    g.updateMatrixWorld(true);
    this.sparkPos = new THREE.Vector3(1.2, 2.0, 1.4).applyMatrix4(g.matrixWorld);
    this.wreckLight = new THREE.PointLight(0xff8a3a, 6, 16, 2); this.wreckLight.position.copy(this.sparkPos).add(new THREE.Vector3(0, 0.8, 0)); this.root.add(this.wreckLight);
    const wp = g.position;
    this.ctx.world?.addBox?.(new THREE.Vector3(wp.x - 1.9, 0, wp.z - 2.2), new THREE.Vector3(wp.x + 1.9, 2.4, wp.z + 2.4));
    this.ctx.world?.addBox?.(new THREE.Vector3(wp.x - 3.6, 0, wp.z - 2.8), new THREE.Vector3(wp.x - 1.6, 1.6, wp.z - 0.8));
    this.sparkT = 1; this.sparkN = 0;
  }

  _buildLift() {
    const lc = MAP.findIndex((row) => row.includes('L')), c = MAP[lc].indexOf('L');
    const x = cx(c), z = cz(lc); this.liftXZ = [x, z];
    const g = new THREE.Group(); g.position.set(x, 0, z); this.root.add(g); this.liftG = g;
    const plat = this._keep(new THREE.CylinderGeometry(1.66, 1.4, 0.4, 28)); const pm = new THREE.Mesh(plat, this.boneMat); pm.position.y = -0.2; g.add(pm);
    const spikes = [];
    for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2, s = new THREE.ConeGeometry(0.09, 0.5 + (k % 3) * 0.25, 5); s.translate(0, 0.25, 0); s.rotateZ(-0.5); s.rotateY(-a); s.translate(Math.cos(a) * 1.55, 0, Math.sin(a) * 1.55); spikes.push(s.toNonIndexed()); s.dispose(); }
    const sg = this._keep(mergeGeometries(spikes)); spikes.forEach((s) => s.dispose()); g.add(new THREE.Mesh(sg, this.boneMat));
    // tendon cables up into the spine (long enough to stay visible all the way down)
    const cab = this._keep(new THREE.CylinderGeometry(0.07, 0.07, 90, 5)); cab.translate(0, 45, 0);
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 + 0.4, m = new THREE.Mesh(cab, this.tendrilMat); m.position.set(Math.cos(a) * 1.3, 0, Math.sin(a) * 1.3); g.add(m); }
    // the control node: a glowing nerve bulb
    this.bulbMat = this._mat(new THREE.MeshStandardMaterial({ color: 0x200508, emissive: 0xff3a2a, emissiveIntensity: 0.4, roughness: 0.15 }));
    const bulb = new THREE.Mesh(this._keep(new THREE.SphereGeometry(0.32, 16, 12)), this.bulbMat); bulb.position.y = 0.75; bulb.scale.set(1, 1.25, 1); g.add(bulb);
    const st = new THREE.Mesh(this._keep(new THREE.CylinderGeometry(0.08, 0.16, 0.6, 6)), this.tendrilMat); st.position.y = 0.3; g.add(st);
    this.bulb = bulb;
    this.liftLight = new THREE.PointLight(0xff5030, 4, 12, 2); this.liftLight.position.set(0, 2.2, 0); g.add(this.liftLight);
    this.liftBox = this.ctx.world?.addBox?.(new THREE.Vector3(x - 1.73, -0.6, z - 1.73), new THREE.Vector3(x + 1.73, 0, z + 1.73));
    this.liftY = 0;
    this.ctx.interact?.add?.({ id: 'l4_lift', object: bulb, radius: 2.6, prompt: 'Ride the bone lift down', holdTime: 2, enabled: false,
      onInteract: () => {
        if (this.nCut < 4 || this.st.lift) return;
        // co-op: nobody gets left behind in the hive; every standing player must be in the shaft room
        let far = 0;
        for (const p of this.ctx.players?.values?.() || []) if (p && !p.downed && p.position && Math.hypot(p.position.x - x, p.position.z - z) > 5.5) far++;
        if (far) { this.ctx.levelEvent?.('liftwait', { n: far }); return; }
        this.ctx.levelEvent?.('descend', {});
      } });
    // the spinal shaft: flesh tube + vertebra rings below the room and above it
    const tube = this._keep(new THREE.CylinderGeometry(1.78, 1.78, 70, 24, 1, true)); const tuv = tube.attributes.uv; for (let k = 0; k < tuv.count; k++) tuv.setXY(k, tuv.getX(k) * 3, tuv.getY(k) * 20);
    const down = new THREE.Mesh(tube, this.shaftWallMat); down.position.set(x, -35, z); this.root.add(down);
    const up = new THREE.Mesh(tube, this.shaftWallMat); up.position.set(x, 11 + 35, z); this.root.add(up);
    const ring = new THREE.TorusGeometry(1.74, 0.3, 8, 28); ring.rotateX(Math.PI / 2);
    const rings = []; for (let y = -1.2; y > -66; y -= 2.3) rings.push(y); for (let y = 11.5; y < 50; y += 2.6) rings.push(y);
    this._inst(ring, this.boneMat, rings, (y, m) => { m.makeRotationY(y * 0.7); m.setPosition(x, y, z); });
    // floor collar around the hole
    const sh = new THREE.Shape(); sh.moveTo(-1.75, -1.75); sh.lineTo(1.75, -1.75); sh.lineTo(1.75, 1.75); sh.lineTo(-1.75, 1.75); sh.lineTo(-1.75, -1.75);
    const hole = new THREE.Path(); hole.absarc(0, 0, 1.72, 0, Math.PI * 2, true); sh.holes.push(hole);
    const col = this._keep(new THREE.ShapeGeometry(sh, 24)); col.rotateX(-Math.PI / 2);
    const cm = new THREE.Mesh(col, this.tendrilMat); cm.position.set(x, 0.005, z); this.root.add(cm);
    const lip = this._keep(new THREE.TorusGeometry(1.76, 0.16, 8, 32)); lip.rotateX(Math.PI / 2); const lm = new THREE.Mesh(lip, this.boneMat); lm.position.set(x, 0.02, z); this.root.add(lm);
  }

  _buildPickups() {
    const bodyG = this._keep(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 10)), capG = this._keep(new THREE.CylinderGeometry(0.118, 0.118, 0.08, 10));
    const bodyM = this._mat(new THREE.MeshStandardMaterial({ color: 0x2a2f33, metalness: 0.7, roughness: 0.35 }));
    const capM = this._mat(new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: 0x6fe8ff, emissiveIntensity: 2.2 }));
    this.batObjs = BATS.map(([c, r], i) => {
      const g = new THREE.Group(); g.position.set(cx(c) + 0.5, 0.9, cz(r) - 0.5);
      g.add(new THREE.Mesh(bodyG, bodyM)); const cap = new THREE.Mesh(capG, capM); cap.position.y = 0.2; g.add(cap);
      this.root.add(g);
      this.ctx.interact?.add?.({ id: 'l4_bat' + i, object: g, radius: 2.0, prompt: 'Take battery cell', holdTime: 1, enabled: true,
        onInteract: (pid) => { if (this.st.bats[i]) return; this.ctx.givePlayer?.(pid, { battery: 60 }); this.ctx.levelEvent?.('bat', { i }); } });
      return g;
    });
    const recG = this._keep(new THREE.BoxGeometry(0.34, 0.16, 0.44)), pedG = this._keep(new THREE.CylinderGeometry(0.12, 0.3, 0.9, 7)), ledG = this._keep(new THREE.SphereGeometry(0.035, 6, 4));
    LOG_SPOTS.forEach((sp, i) => {
      if (!sp) return;
      const g = new THREE.Group(); g.position.set(cx(sp[0]) + sp[2], 0, cz(sp[1]) + sp[3]);
      const p = new THREE.Mesh(pedG, this.tendrilMat); p.position.y = 0.45; g.add(p);
      const rec = new THREE.Mesh(recG, this.recM || bodyM); rec.position.y = 0.98; rec.rotation.y = 0.5 + i; g.add(rec);
      const led = new THREE.Mesh(ledG, this.recLed || capM); led.position.set(0.1, 1.08, 0.1); g.add(led);
      this.root.add(g);
      this.ctx.interact?.add?.({ id: 'l4_log' + i, object: g, radius: 2.2, prompt: 'Play Kestrel recording', holdTime: 0, enabled: true, onInteract: () => this.ctx.levelEvent?.('log', { i }) });
    });
  }

  _buildFx() {
    const glows = [];
    this.stemGlow = [];
    for (const s of this.stems || []) { this.stemGlow.push(glows.length); glows.push({ x: s.pos.x, y: 1.3, z: s.pos.z, w: 3.2, h: 3.2, color: 0x6ffff0, i: 1.2 }); glows.push({ x: s.pos.x, y: s.top - 2.6, z: s.pos.z, w: 4.5, h: 4.5, color: 0x2fe0cc, i: 0.8 }); }
    for (const l of this.lungs || []) glows.push({ x: l.pos.x, y: 1.6, z: l.pos.z, w: 3.2, h: 3.2, color: 0xff5a80, i: 0.55 });
    this.wreckGlow = glows.length; glows.push({ x: this.sparkPos.x, y: this.sparkPos.y, z: this.sparkPos.z, w: 2.4, h: 2.4, color: 0xff8030, i: 1, fast: true });
    this.liftGlow = glows.length; glows.push({ x: this.liftXZ[0], y: 0.9, z: this.liftXZ[1], w: 1.8, h: 1.8, color: 0xff4030, i: 0.6 });
    if (this.sacPos) glows.push({ x: this.sacPos.x, y: 0.8, z: this.sacPos.z, w: 1.6, h: 1.6, color: 0xff9a30, i: 0.5 });
    const shafts = [], ori = [];
    for (const [c, r] of SHAFTS) { const h = cellH(c, r) + 1.2, x = cx(c) + 0.3, z = cz(r) - 0.2; shafts.push([x, z, h, 0.45, 1.5]); ori.push([x, h, z]); glows.push({ x, y: h - 0.4, z, w: 2.2, h: 2.2, color: 0x7ff0e0, i: 0.7 }); }
    this.hfx = new HiveFx(this);
    this.hfx.build({ floorCells: this.floorCells, shafts, glows, toxic: TOXIC });
    // ceiling orifices (sphincters) the shafts fall from
    const tg = new THREE.TorusGeometry(0.62, 0.2, 8, 18); tg.rotateX(Math.PI / 2);
    this._inst(tg, this.veinMat, ori, ([x, y, z], m) => { m.makeScale(1, 1.4, 1); m.setPosition(x, y - 0.1, z); });
    this.abyss = this.hfx.abyss(this.liftXZ[0], -68, this.liftXZ[1], 1.76);
  }

  // Positional loop behind a proxy: if audio isn't initialised yet (no user gesture) audio.loop() hands back an inert
  // stub, so the real loop is (re)created later from update() via _retryLoops().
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
  _retryLoops(dt) { this.loopRetryT -= dt; if (this.loopRetryT > 0) return; this.loopRetryT = 2; for (const rec of this.loopRecs) if (!rec.h && !rec.stopped) this._tryLoop(rec); }

  _buildAudio() {
    this.fireLoop = this._loop('fire', this.sparkPos, 0.55);
    this.stemLoops = (this.stems || []).map((s) => this._loop('warp_core', s.pos, 0.22));
    for (const [x, z] of TOXIC) this._loop('steam', new THREE.Vector3(x, 1.5, z), 0.35);
    this.heartLoop = this._loop('heart_beat', new THREE.Vector3(this.liftXZ[0], -4, this.liftXZ[1]), 0.8);
    this.windLoop = this._loop('wind', new THREE.Vector3(this.liftXZ[0], 5, this.liftXZ[1]), 0.35);
    for (const [c, r] of [[6, 13], [33, 19], [31, 1], [12, 16], [19, 14]]) this._loop('creature_breath', V(c, r, 2.5), 0.18);
  }

  // ================================================================== creatures (fixed slots, identical on every peer)
  _route(legs, open) {
    let pts = [];
    for (let k = 0; k < legs.length - 1; k++) { const p = bfs(legs[k], legs[k + 1], open); pts = pts.concat(k ? p.slice(1) : p); }
    const out = pts.map(([c, r]) => V(c, r));
    return out.concat(out.slice(1, -1).reverse());
  }
  _spec(slot) {
    if (slot === 0) return { type: 'crawler', pos: V(31, 17), patrol: this._route([[30, 15], [36, 14], [35, 18], [31, 18], [30, 15]], 0), opts: { aggression: 0.9 } };
    if (slot === 1) return { type: 'crawler', pos: V(20, 9), patrol: this._route([[7, 9], [16, 9], [16, 11], [16, 9], [28, 9], [26, 9], [26, 11]], 2), opts: {} };
    if (slot === 2) { const [c, r] = TWITCH_COCOON; return { type: 'crawler', pos: V(c, r + 1), patrol: this._route([[34, 12], [33, 17], [29, 17], [25, 19], [25, 16]], 4), opts: { speed: 5.8 } }; }
    const k = slot - SLOT_SWARM, i = (k / SWARM_N) | 0, j = k % SWARM_N;
    const [vc, vr] = VENTS[i][j], [sc, sr] = STEMS[i];
    const p = V(vc, vr), d = this._v.set(cx(sc) - p.x, 0, cz(sr) - p.z); if (d.lengthSq() > 0.01) d.normalize();
    p.addScaledVector(d, 0.6);
    return { type: 'brood', pos: p, patrol: this._route(SWARM_ROUTE[i], i + 1), opts: {} };
  }
  _ensureCreature(slot) {
    if (slot < 0 || slot >= NSLOTS || this.creatures[slot] || !this.createCreature) return this.creatures[slot] || null;
    let c = null;
    try { const s = this._spec(slot); c = this.createCreature(s.type, this.ctx, Object.assign({ position: s.pos.clone(), patrol: s.patrol.map((p) => p.clone()) }, s.opts)); } catch (e) { console.warn('[L4] creature spawn failed', slot, e); }
    this.creatures[slot] = c;
    return c;
  }
  _spawnSwarm(i, converge) {
    const stem = this.stems?.[i];
    for (let j = 0; j < SWARM_N; j++) {
      const slot = SLOT_SWARM + i * SWARM_N + j, fresh = !this.creatures[slot], c = this._ensureCreature(slot);
      if (fresh && converge && c && stem) {
        if (this.ctx.isHost) { try { c.hearNoise?.(stem.pos, 6); } catch (e) { /* */ } }
        const [vc, vr] = VENTS[i][j];
        this.ctx.fx?.burst?.(V(vc, vr, 0.6), { count: 26, color: 0x9a2a3a, speed: 3.5, life: 0.9, size: 0.09 });
        this.ctx.audio?.play?.('squelch', { position: V(vc, vr, 0.6), volume: 0.8 });
      }
    }
  }
  onNoise(pos, loudness) { if (!this.ctx.isHost) return; for (const c of this.creatures) if (c) try { c.hearNoise?.(pos, loudness); } catch (e) { /* */ } }

  // ================================================================== gameplay state
  _refreshInteract() {
    const ix = this.ctx.interact, n = this.nCut;
    for (let i = 0; i < 4; i++) ix?.setEnabled?.('l4_stem' + i, !this.st.cut[i] && i === n && !this.st.lift);
    ix?.setEnabled?.('l4_lift', n >= 4 && !this.st.lift);
    // nothing to pick up once the lift is moving (also keeps ?autoplay riding the lift instead of hopping to logs)
    for (let i = 0; i < 4; i++) ix?.setEnabled?.('l4_log' + i, !this.st.lift);
    for (let i = 0; i < BATS.length; i++) if (!this.st.bats[i]) ix?.setEnabled?.('l4_bat' + i, !this.st.lift);
  }
  _updateSrc() {
    const n = this.nCut, s = this.stems?.[Math.min(n, 3)];
    if (n >= 4) this.U.uL4Src.value.set(this.liftXZ?.[0] || 0, 0, this.liftXZ?.[1] || 0);
    else if (s) this.U.uL4Src.value.copy(s.pos);
  }
  _applyCut(i, instant) {
    if (!(i >= 0 && i < 4) || this.st.cut[i]) return false;
    this.st.cut[i] = 1;
    const s = this.stems?.[i];
    if (s) {
      s.cut = true; s.cutT = instant ? 99 : 0; s.ring.visible = false;
      if (instant) { s.sev.value = 1; s.upper.scale.y = 0.18; s.lower.scale.set(0.9, 0.55, 0.9); s.light.intensity = 0; }
      try { this.stemLoops?.[i]?.setVolume?.(0); } catch (e) { /* */ }
      if (this.hfx) { this.hfx.setGlow(this.stemGlow[i], 0x401010, 0.15); this.hfx.setGlow(this.stemGlow[i] + 1, 0x401010, 0.1); }
    }
    if (instant) for (const gt of this.gates || []) { if (gt && this.nCut >= this.gates.indexOf(gt) + 1) { gt.open = 1; gt.sounded = true; if (gt.box != null) { this.ctx.world?.removeBox?.(gt.box); gt.box = null; } } }
    this._updateGates(0, true);
    this._spawnSwarm(i, !instant);
    this._refreshInteract(); this._updateSrc();
    return true;
  }
  _cutFx(i) {
    if (this.cutFx[i]) return; this.cutFx[i] = true;
    const ctx = this.ctx, s = this.stems?.[i], lp = ctx.getLocalPlayer?.();
    this.alarm = 1;
    ctx.strobe?.({ duration: 2.4, hz: 7, color: 0xff1a10, intensity: 0.5 });
    ctx.fx?.shake?.(0.6, 1.6); ctx.fx?.pulseGlitch?.(0.5, 1.2);
    ctx.audio?.play?.('stinger', { volume: 0.8 });
    if (s) { ctx.fx?.burst?.(s.pos, { count: 60, color: 0x3affe0, speed: 5, life: 1.1, size: 0.1 }); ctx.fx?.burst?.(s.pos, { count: 40, color: 0x8a1020, speed: 3, life: 1.4, size: 0.12 }); ctx.audio?.play?.('squelch', { position: s.pos, volume: 1 }); }
    // the hive screams: shrieks from all around the local player
    for (let k = 0; k < 6; k++) this._at(0.15 + k * 0.32 + Math.random() * 0.2, () => {
      const p = lp?.position; if (!p) return; const a = Math.random() * 6.28, d = 6 + Math.random() * 12;
      ctx.audio?.play?.(k % 3 === 2 ? 'growl' : 'screech', { position: this._v2.set(p.x + Math.cos(a) * d, 2.5, p.z + Math.sin(a) * d).clone(), volume: 0.75, pitch: 0.55 + Math.random() * 0.5 });
    });
    this._at(1.2, () => ctx.audio?.play?.('heartbeat', { volume: 0.8 }));
    if (i === 2) this._at(2.7, () => { ctx.scare?.('face', { force: true }); }); // the ganglion looks back
    if (i === 3) this._at(0.5, () => ctx.strobe?.({ duration: 3.2, hz: 6, color: 0xff2010, intensity: 0.55 }));
    this.subQ.length = 0; this.subT = 3.2; this._queue(CUT_LINES[i]);
    ctx.ui?.notify?.(`NERVE TRUNK SEVERED  ${this.nCut}/4`, 3);
  }
  _burstSac(silent) {
    if (this.st.sac && !silent) return; this.st.sac = 1;
    if (this.burstSac) this.burstSac.visible = false;
    if (silent || !this.sacPos) return;
    const ctx = this.ctx;
    ctx.fx?.burst?.(this.sacPos, { count: 50, color: 0xd09040, speed: 4.5, life: 1, size: 0.1 });
    ctx.fx?.burst?.(this.sacPos, { count: 30, color: 0x6a1a10, speed: 2.5, life: 1.3, size: 0.14 });
    ctx.audio?.play?.('squelch', { position: this.sacPos, volume: 1 }); ctx.audio?.play?.('screech', { position: this.sacPos, volume: 0.9, pitch: 2.6 });
    const lp = ctx.getLocalPlayer?.();
    if (lp?.position && lp.position.distanceTo(this.sacPos) < 6) { ctx.scare?.('lunge', { style: 'brood', force: true }); ctx.fx?.shake?.(0.5, 0.5); }
  }
  _burstCocoon(silent) {
    if (!this.twitch) return;
    this.st.cocoon = 1; this.cocT = -1;
    const tw = this.twitch;
    tw.body.visible = false; tw.torn.visible = true; tw.goo.visible = true; tw.g.rotation.set(0, 0, 0);
    if (this.twitchBox != null) { this.ctx.world?.removeBox?.(this.twitchBox); this.twitchBox = null; }
    this._ensureCreature(2);
    if (silent) return;
    const ctx = this.ctx;
    ctx.fx?.burst?.(tw.pos, { count: 70, color: 0xcfc6a8, speed: 5, life: 1.2, size: 0.1 });
    ctx.fx?.burst?.(tw.pos, { count: 40, color: 0x4a6a18, speed: 3, life: 1.4, size: 0.12 });
    ctx.audio?.play?.('squelch', { position: tw.pos, volume: 1 }); ctx.audio?.play?.('screech', { position: tw.pos, volume: 1, pitch: 0.8 });
    const lp = ctx.getLocalPlayer?.();
    if (lp?.position && lp.position.distanceTo(tw.pos) < 8) { ctx.scare?.('lunge', { style: 'brood', force: true }); ctx.fx?.shake?.(0.7, 0.7); }
  }
  _takeBat(i, silent) {
    if (this.st.bats[i] && !silent) return; this.st.bats[i] = 1;
    const g = this.batObjs?.[i]; if (g) { g.visible = false; if (!silent) this.ctx.audio?.play?.('pickup', { position: g.position, volume: 0.8 }); }
    this.ctx.interact?.remove?.('l4_bat' + i);
  }
  _startDescent() {
    if (this.desc >= 0) return;
    this.st.lift = 1; this.desc = 0; this._refreshInteract();
    const ctx = this.ctx, L = () => this._v2.set(this.liftXZ[0], this.liftY, this.liftXZ[1]).clone();
    // anyone in the shaft room but off the platform gets pulled onto it (the host already checked everyone is close)
    try {
      const lp = ctx.localPlayer, me = ctx.getLocalPlayer?.();
      if (lp?.position && me && !me.downed) {
        const [x, z] = this.liftXZ, dx = lp.position.x - x, dz = lp.position.z - z, d = Math.hypot(dx, dz);
        if (d > 1.15 && d < 9) { const k = 0.9 / d; lp.position.set(x + dx * k, 0.05, z + dz * k); lp.velocity?.set?.(0, 0, 0); }
      }
    } catch (e) { /* */ }
    this.subQ.length = 0; this.subT = 0.4; this._queue([['HALE', 'Lift is moving. Hold on to something.', 3.5]]);
    ctx.audio?.play?.('metal_groan', { volume: 0.9 }); ctx.audio?.play?.('creak', { volume: 0.9 }); ctx.fx?.shake?.(0.35, 1.2);
    ctx.audio?.setTension?.(0.7);
    this._at(0.7, () => { ctx.audio?.play?.('squelch', { position: L(), volume: 0.9 }); ctx.fx?.shake?.(0.6, 0.5); });
    this._at(2.4, () => { const p = L(); p.y += 14; ctx.audio?.play?.('screech', { position: p, volume: 1, pitch: 0.7 }); ctx.audio?.play?.('growl', { volume: 0.7 }); });
    this._at(4.2, () => { ctx.scare?.('blackout', { force: true }); ctx.audio?.play?.('heartbeat', { volume: 1 }); });
    this._at(6.7, () => { ctx.strobe?.({ duration: 1.2, hz: 9, color: 0xff2010, intensity: 0.55 }); ctx.fx?.shake?.(0.9, 1.4); ctx.audio?.play?.('stinger', { volume: 1 }); const p = L(); p.y += 3; ctx.audio?.play?.('screech', { position: p, volume: 1, pitch: 1.4 }); });
    this._at(8.2, () => { this.subQ.length = 0; this.subT = 0; this._queue([['HALE', 'Metal below us. A hatch... it is a pod. An escape pod.', 3]]); });
    this._at(9.6, () => { if (ctx.isHost && !this.completed) { this.completed = true; ctx.fx?.flash?.(0x000000, 0.8, 1); ctx.completeLevel?.(); } });
  }
  _queue(lines) { for (const l of lines) this.subQ.push(l); }
  _at(delay, fn) { this.tl.push({ at: this.clock + delay, fn }); }

  _buildTriggers() {
    const ctx = this.ctx, add = (def) => { try { const rm = ctx.addTrigger?.(def); if (typeof rm === 'function') this.trigs.push(rm); } catch (e) { /* */ } };
    if (!this.st.sac) add({ id: 'l4_sac', pos: this.sacPos || V(13, 16), radius: 2.3, onEnter: () => { if (!this.sentSac && !this.st.sac) { this.sentSac = true; ctx.levelEvent?.('sac', {}); } } });
    if (!this.st.cut[0]) add({ id: 'l4_blackout', pos: V(8.6, 16), radius: 1.8, onEnter: () => { ctx.scare?.('blackout', { force: true }); ctx.audio?.play?.('squelch', { volume: 0.5 }); } });
    add({ id: 'l4_whisper', pos: V(29.3, 17), radius: 2.2, onEnter: () => {
      ctx.scare?.('whisper', { force: true });
      for (let k = 0; k < 3; k++) this._at(1 + k * 1.3, () => { const d = this.cocoonData?.[(Math.random() * (this.cocoonData?.length || 1)) | 0]; if (d) ctx.audio?.play?.('rwhisper', { position: new THREE.Vector3(d[0], d[1] + 1.5, d[2]), volume: 0.7 }); });
    } });
    if (!this.st.cocoon) add({ id: 'l4_cocoon', pos: this.twitch?.pos || V(35, 12), radius: 3.4, once: false, onEnter: () => {
      if (this.nCut >= 2 && !this.st.cocoon && !this.sentCoc && this.cocT < 0) { this.sentCoc = true; ctx.levelEvent?.('cocoon', {}); }
    } });
    add({ id: 'l4_shadow', pos: V(21, 9), radius: 2.4, onEnter: () => { ctx.scare?.('shadow', { force: true }); ctx.audio?.play?.('creak', { volume: 0.6 }); } });
    add({ id: 'l4_gang', pos: V(29, 6), radius: 2, onEnter: () => { ctx.scare?.('whisper', { force: true }); ctx.audio?.play?.('heartbeat', { volume: 0.7 }); } });
    add({ id: 'l4_gut', pos: V(6, 7.2), radius: 1.6, onEnter: () => { if (ctx.scare?.('lunge', { style: 'stalker', force: true })) ctx.fx?.shake?.(0.5, 0.4); } });
  }

  // ================================================================== events (every peer)
  onEvent(type, data, fromId) {
    if (this._disposed) return;
    if (!data || typeof data !== 'object') data = {};
    const ctx = this.ctx;
    try {
      if (type === 'cut') {
        const i = data.i | 0; if (i < 0 || i > 3) return;
        if (!this.st.cut[i] && i !== this.nCut) return;
        const fresh = this._applyCut(i, false);
        this._cutFx(i);
        if (fresh && ctx.isHost) ctx.checkpoint?.();
      } else if (type === 'sac') {
        if (!this.st.sac) this._burstSac(false);
      } else if (type === 'cocoon') {
        if (this.st.cocoon || this.cocT >= 0) return;
        this.cocT = 0; ctx.audio?.play?.('creak', { position: this.twitch?.pos, volume: 0.9 }); ctx.audio?.play?.('rwhisper', { position: this.twitch?.pos, volume: 0.6 });
      } else if (type === 'descend') {
        if (this.nCut >= 4) this._startDescent();
      } else if (type === 'liftwait') {
        const k = Math.max(1, data.n | 0);
        ctx.ui?.notify?.(`EVERYONE ON THE LIFT — ${k} crew still out in the hive`, 3);
        ctx.audio?.play?.('deny', { volume: 0.6 });
      } else if (type === 'bat') {
        const i = data.i | 0; if (i >= 0 && i < BATS.length) this._takeBat(i, false);
      } else if (type === 'log') {
        const i = data.i | 0; if (!LOGS[i] || this.t - this.logT[i] < 10) return;
        this.logT[i] = this.t; this.subQ.length = 0; this.subT = 0.3; this._queue(LOGS[i]);
        ctx.audio?.play?.('radio', { volume: 0.6 }); ctx.audio?.play?.('static', { volume: 0.3 });
      }
    } catch (e) { console.error('[L4] onEvent', type, e); }
  }

  spawnPoints() {
    const n = Math.min(4, this.nCut), [cells, yaw] = RESPAWN[n];
    return cells.map(([c, r]) => ({ x: cx(c), y: 0, z: cz(r), yaw }));
  }
  autoplayTarget() { return null; }

  // ================================================================== frame
  update(dt) {
    const ctx = this.ctx; if (!this.root) return;
    dt = Math.min(dt, 0.1); this.t += dt; this.clock += dt; const t = this.t;
    // timeline
    if (this.tl.length) { for (let i = this.tl.length - 1; i >= 0; i--) { const e = this.tl[i]; if (this.clock >= e.at) { this.tl.splice(i, 1); try { e.fn(); } catch (err) { console.warn('[L4] timeline', err); } } } }
    try {
      this._retryLoops(dt);
      const rf = !!ctx.settings?.reduceFlashing; // light flicker honours the Reduce-flashing setting too
      const n = this.nCut, hb = Math.pow(Math.max(0, Math.sin(t * 1.7)), 6) + 0.6 * Math.pow(Math.max(0, Math.sin(t * 1.7 - 0.6)), 8);
      this.alarm = Math.max(0, this.alarm - dt / 8);
      const al = this.alarm, descK = this.desc >= 0 ? clamp01((this.desc - 2) / 5) : 0;
      const dim = (1 - 0.13 * n) * (1 - 0.85 * descK);
      const U = this.U; U.uL4T.value = t; U.uL4Alarm.value = al; U.uL4Dim.value = dim; U.uL4Br.value = 1 + al * 1.5;
      const em = this._c.copy(VEIN).lerp(RED, Math.min(1, al * 1.3));
      for (const m of this.pulseMats) m.emissive.copy(em);
      const pulse = 0.75 + 0.35 * hb + al * 0.6;
      this.wallMat.emissiveIntensity = 0.6 * pulse; this.floorMat.emissiveIntensity = 0.35 * pulse; this.ceilMat.emissiveIntensity = 0.4 * pulse;
      this.veinMat.emissiveIntensity = 2.4 * pulse * dim; this.memMat.emissiveIntensity = 0.3 + 0.25 * hb + al;
      this.fog.color.copy(this.fogBase).lerp(FOG_ALARM, al * 0.6 + descK * 0.3);
      this.fog.density = (this.low ? 0.07 : 0.066) + descK * 0.03;
      this.hemi.intensity = 0.3 * (1 - descK);
      // stems
      for (let i = 0; i < (this.stems?.length || 0); i++) {
        const s = this.stems[i];
        if (!s.cut) {
          s.light.intensity = 5 + 3 * Math.sin(t * 2.6 + i) + hb * 4;
          s.ringM.color.setRGB(0.5 + 0.5 * Math.sin(t * 5), 1, 0.95);
          s.ring.visible = i === n; s.ring.scale.setScalar(1 + 0.06 * Math.sin(t * 6));
        } else if (s.cutT < 3) {
          s.cutT += dt; const k = smooth(s.cutT / 1.6);
          s.sev.value = k; s.upper.scale.y = 1 - 0.82 * k; s.lower.scale.set(1 - 0.1 * k, 1 - 0.45 * k, 1 - 0.1 * k);
          s.light.color.copy(RED); s.light.intensity = 30 * (1 - k) * (rf ? 0.8 : 0.6 + 0.4 * Math.sin(t * 30));
          if (s.cutT < 1.2 && Math.random() < dt * 14) ctx.fx?.burst?.(this._v.copy(s.pos).setY(1.3 + Math.random() * 0.3), { count: 6, color: 0x5affe0, speed: 3, life: 0.6, size: 0.06 });
        }
      }
      this._updateGates(dt, false);
      // cocoon twitch -> burst
      if (this.cocT >= 0 && this.twitch) {
        this.cocT += dt; const k = this.cocT, tw = this.twitch;
        const amp = 0.04 + 0.1 * smooth(k / 2.6);
        tw.g.rotation.set(Math.sin(k * 23) * amp, Math.sin(k * 7) * amp * 2, Math.sin(k * 31 + 1) * amp);
        tw.body.scale.set(1.45 * (1 + Math.sin(k * 17) * amp * 0.6), 2.7, 1.3 * (1 + Math.cos(k * 19) * amp * 0.6));
        if (Math.random() < dt * 3) ctx.audio?.play?.('squelch', { position: tw.pos, volume: 0.5, pitch: 0.8 + Math.random() * 0.4 });
        if (k >= 2.8) this._burstCocoon(false);
      }
      // wreck sparks
      this.sparkT -= dt;
      if (this.sparkT <= 0 && this.sparkPos) {
        this.sparkT = 0.25 + Math.random() * 1.4; this.sparkN++;
        ctx.fx?.burst?.(this.sparkPos, { count: 14, color: 0xffb060, speed: 4.5, life: 0.6, size: 0.05 });
        this.wreckLight.intensity = rf ? 7 : 16;
        if (this.sparkN % 4 === 0) ctx.audio?.play?.('static', { position: this.sparkPos, volume: 0.25 });
      }
      if (this.wreckLight) this.wreckLight.intensity = Math.max(rf ? 5 : 4.5 + Math.random() * 2, this.wreckLight.intensity - dt * (rf ? 8 : 50));
      if (this.burstSac?.visible) { const s = 1 + 0.08 * Math.sin(t * 5.5) + 0.05 * Math.sin(t * 13); this.burstSac.scale.set(1.35 * s, 1.45 * (2 - s), 1.35 * s); }
      if (this.recLed) this.recLed.emissiveIntensity = Math.sin(t * 5) > 0 ? 2.5 : 0.2;
      for (let i = 0; i < (this.batObjs?.length || 0); i++) { const g = this.batObjs[i]; if (g.visible) { g.rotation.y += dt * 1.4; g.position.y = 0.9 + Math.sin(t * 2 + i) * 0.06; } }
      // lift + descent
      if (this.bulb) { const on = n >= 4 && !this.st.lift; this.bulbMat.emissiveIntensity = on ? 1.6 + Math.sin(t * 6) * 0.8 : 0.3 + hb * 0.3; this.hfx?.setGlow(this.liftGlow, null, on ? 1.4 + Math.sin(t * 6) * 0.5 : 0.3); }
      if (this.desc >= 0) this._updateDescent(dt);
      // local air: toxic pockets drain fast, the rest of the hive slowly
      const lp = ctx.getLocalPlayer?.();
      if (lp?.position) {
        const p = lp.position; let tox = false;
        for (const [x, z, r] of TOXIC) { const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz < r * r) { tox = true; break; } }
        const drain = tox ? 3.0 : 0.25;
        if (drain !== this._drain) { this._drain = drain; ctx.setOxygenDrain?.(drain); if (tox) ctx.ui?.notify?.('TOXIC AIR', 1.5); }
        this._ambient(dt, p);
      }
      this.hfx?.update(t, dim);
      if (this.abyss) this.abyss.material.uniforms.uB.value = 1 + descK * 2;
    } catch (e) { if (!this._warned) { this._warned = true; console.error('[L4] update visuals', e); } }

    for (let i = 0; i < this.creatures.length; i++) { const c = this.creatures[i]; if (!c) continue; try { c.update?.(dt); } catch (e) { if (!this._cw) { this._cw = true; console.error('[L4] creature update', e); } } }

    try {
      if (ctx.isHost) {
        this.netT -= dt;
        if (this.netT <= 0 && ctx.players) { this.netT = 0.2; for (const p of ctx.players.values()) if (p && !p.downed && p.noise > 0.3 && p.position) this.onNoise(p.position, p.noise); }
      }
      this.tenT -= dt;
      if (this.tenT <= 0) {
        this.tenT = 0.25; const lp = ctx.getLocalPlayer?.(); let ten = 0.12 + this.alarm * 0.5;
        if (lp?.position) for (const c of this.creatures) {
          if (!c?.position) continue;
          const st = c.state, w = (st === 'chase' || st === 'attack') ? 1 : st === 'investigate' ? 0.55 : 0.18;
          const v = w * Math.max(0, 1 - c.position.distanceTo(lp.position) / 26); if (v > ten) ten = v;
        }
        ctx.audio?.setTension?.(Math.min(1, ten + (this.desc >= 0 ? 0.4 : 0)));
      }
      const n = this.nCut;
      const obj = this.desc >= 0 ? 'Hold on.' : n < 4 ? `Sever the nerve stems (${n}/4) — ${WHERE[n]}` : 'Reach the spinal shaft and ride the bone lift down';
      if (obj !== this.lastObj) { this.lastObj = obj; ctx.ui?.setObjective?.(obj); }
      if (this.subT > 0) this.subT -= dt;
      else if (this.subQ.length) { const [who, text, sec] = this.subQ.shift(); ctx.ui?.subtitle?.(who, text, sec); ctx.audio?.speak?.(sec * 0.7); this.subT = sec + 0.35; }
    } catch (e) { if (!this._lw) { this._lw = true; console.error('[L4] update logic', e); } }
  }

  _updateDescent(dt) {
    this.desc += dt;
    const k = Math.max(0, this.desc - 0.7);
    const jolt = this.desc < 0.7 ? -0.18 * Math.sin(this.desc / 0.7 * Math.PI) : 0;
    const y = jolt - (0.26 * k * k + 0.55 * k) + (Math.random() - 0.5) * 0.02;
    this.liftY = y;
    if (this.liftG) this.liftG.position.y = y;
    const [x, z] = this.liftXZ, w = this.ctx.world;
    if (w) { if (this.liftBox != null) w.removeBox(this.liftBox); this.liftBox = w.addBox(new THREE.Vector3(x - 1.73, y - 0.6, z - 1.73), new THREE.Vector3(x + 1.73, y, z + 1.73)); }
    if (this.liftLight) this.liftLight.intensity = this.desc > 4.2 ? (this.ctx.settings?.reduceFlashing ? 3 : 2 + Math.random() * 3) : 6;
    if (Math.random() < dt * 1.5) this.ctx.audio?.play?.('creak', { position: this._v.set(x, y + 2, z).clone(), volume: 0.5, pitch: 0.6 + Math.random() * 0.4 });
  }

  _ambient(dt, p) {
    const a = this.ctx.audio; if (!a) return;
    this.ambT -= dt;
    if (this.ambT <= 0) { this.ambT = 1.4 + Math.random() * 3; const an = Math.random() * 6.28, d = 3 + Math.random() * 9; a.play?.('drip', { position: new THREE.Vector3(p.x + Math.cos(an) * d, 2.8, p.z + Math.sin(an) * d), volume: 0.3 + Math.random() * 0.4, pitch: 0.8 + Math.random() * 0.5 }); }
    this.creakT -= dt;
    if (this.creakT <= 0) { this.creakT = 8 + Math.random() * 14; const an = Math.random() * 6.28; a.play?.(Math.random() < 0.5 ? 'creak' : 'squelch', { position: new THREE.Vector3(p.x + Math.cos(an) * 8, 2, p.z + Math.sin(an) * 8), volume: 0.45, pitch: 0.5 + Math.random() * 0.3 }); }
    this.growlT -= dt;
    if (this.growlT <= 0) { this.growlT = 20 + Math.random() * 25; const an = Math.random() * 6.28; a.play?.(Math.random() < 0.6 ? 'screech' : 'growl', { position: new THREE.Vector3(p.x + Math.cos(an) * 26, 2, p.z + Math.sin(an) * 26), volume: 0.4, pitch: 0.45 + Math.random() * 0.3 }); }
    this.breathT -= dt;
    if (this.breathT <= 0) { this.breathT = 3.2; for (const l of this.lungs || []) if (l.pos.distanceToSquared(p) < 100) { a.play?.('breath', { position: l.pos, volume: 0.55, pitch: 0.6 }); break; } }
  }

  // ================================================================== net / save
  getState() {
    return {
      cut: this.st.cut.slice(), coc: this.st.cocoon, cocT: this.cocT >= 0 ? 1 : 0, sac: this.st.sac, b: this.st.bats.slice(), lift: this.st.lift,
      cr: this.creatures.map((c) => { try { return c?.getNetState?.() ?? null; } catch (e) { return null; } }),
    };
  }
  applyState(s) {
    if (!s) return;
    try {
      if (Array.isArray(s.cut)) for (let i = 0; i < 4; i++) if (s.cut[i] && !this.st.cut[i]) this._applyCut(i, false);
      if (s.sac && !this.st.sac) this._burstSac(false);
      if (s.cocT && !this.st.cocoon && this.cocT < 0) this.cocT = 0;
      if (s.coc && !this.st.cocoon) this._burstCocoon(this.cocT < 0);
      if (Array.isArray(s.b)) s.b.forEach((v, i) => { if (v && i < BATS.length && !this.st.bats[i]) this._takeBat(i, true); });
      if (s.lift && this.desc < 0 && this.nCut >= 4) this._startDescent();
      if (Array.isArray(s.cr)) s.cr.forEach((cs, i) => { if (cs == null || i >= NSLOTS) return; const c = this.creatures[i] || this._ensureCreature(i); if (c) { try { c.setNetState?.(cs); } catch (e) { /* */ } } });
    } catch (e) { console.error('[L4] applyState', e); }
  }
  getSaveData() { return { cut: this.st.cut.slice(), cocoon: this.st.cocoon, sac: this.st.sac, bats: this.st.bats.slice() }; }

  dispose() {
    this._disposed = true;
    for (const rm of this.trigs) { try { rm(); } catch (e) { /* */ } }
    this.trigs.length = 0; this.tl.length = 0;
    for (const l of this.loops) { try { l?.stop?.(0.5); } catch (e) { /* */ } }
    this.loops.length = 0; this.loopRecs.length = 0;
    for (const c of this.creatures) { try { c?.dispose?.(); } catch (e) { /* */ } }
    this.creatures.fill(null);
    try { this.ctx.setOxygenDrain?.(0); this.ctx.fx?.setGrade?.({ saturation: 1, exposure: 1, tint: [1, 1, 1] }); this.ctx.audio?.setTension?.(0); } catch (e) { /* */ }
    try { if (this.ctx.scene) { if (this.ctx.scene.fog === this.fog) this.ctx.scene.fog = null; if (this.ctx.scene.background === this.fog?.color) this.ctx.scene.background = null; } } catch (e) { /* */ }
    if (this.root) {
      this.root.parent?.remove(this.root);
      try { this.root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); } catch (e) { /* */ }
    }
    for (const d of this.disp) { try { d?.dispose?.(); } catch (e) { /* */ } }
    this.disp.length = 0; this.root = null;
  }
}
