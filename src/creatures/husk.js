// Husk (Ch.IV): a frozen Kestrel crew corpse (2063 suit, frost, cracked visor with the dead face behind it).
// It moves ONLY while no living player's camera can see it (view cone + line of sight), then runs at you fast.
// The moment anyone looks, it freezes dead still in a NEW contorted pose (that snap is the scare). Light does nothing.
// Net extra: [poseIdx]. Clients never show it moving while the local camera sees it (hold, then catch up unseen).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CreatureBase, acquireShared, mesh, group, damp, clamp, rand, validTarget, lookAngle, los, playerEye, yawTo, localPlayer, eyeShine, DEG } from './common.js';

function suitTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#857f74'; g.fillRect(0, 0, 256, 256);
  // faded Kestrel-orange panels + seams
  g.fillStyle = '#7c4523'; g.fillRect(0, 38, 256, 30); g.fillRect(0, 150, 256, 14);
  g.strokeStyle = 'rgba(30,25,20,0.6)'; g.lineWidth = 2;
  for (const y of [36, 70, 148, 166, 220]) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  for (let x = 0; x < 256; x += 64) { g.beginPath(); g.moveTo(x + 20, 0); g.lineTo(x + 24, 256); g.stroke(); }
  // grime
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${20 + Math.random() * 30 | 0},${18 + Math.random() * 20 | 0},15,${Math.random() * 0.16})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 5, 1 + Math.random() * 5); }
  // frozen blood
  for (let i = 0; i < 5; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, r = 8 + Math.random() * 22;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(45,6,6,0.85)'); gr.addColorStop(1, 'rgba(45,6,6,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    g.strokeStyle = 'rgba(40,5,5,0.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(-4, 4), y + r + Math.random() * 40); g.stroke();
  }
  // frost bloom + crystals
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, r = 10 + Math.random() * 40;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(225,238,248,0.55)'); gr.addColorStop(1, 'rgba(225,238,248,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(235,245,255,${0.15 + Math.random() * 0.6})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1, 1); }
  g.strokeStyle = 'rgba(235,245,255,0.35)'; g.lineWidth = 1;
  for (let i = 0; i < 60; i++) { const x = Math.random() * 256, y = Math.random() * 256, a = Math.random() * 6.3, l = 3 + Math.random() * 7; for (let k = 0; k < 3; k++) { const b = a + k * 2.09; g.beginPath(); g.moveTo(x - Math.cos(b) * l, y - Math.sin(b) * l); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// Visor: dark glass, frost creeping in from the rim, a spider-web crack, and the frozen dead face behind it.
// (the visor patch is ~2.2x wider in u than in v, so the face is drawn narrow)
function visorTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#05080b'; g.fillRect(0, 0, 256, 256);
  const fg = g.createRadialGradient(128, 128, 6, 128, 140, 105);
  fg.addColorStop(0, '#7d868f'); fg.addColorStop(0.55, '#454c54'); fg.addColorStop(1, 'rgba(5,8,11,1)');
  g.fillStyle = fg; g.beginPath(); g.ellipse(128, 138, 40, 108, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#010102';
  g.beginPath(); g.ellipse(110, 112, 10, 17, -0.15, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(146, 112, 10, 17, 0.15, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(205,220,230,0.75)'; // milky frozen eyes
  g.beginPath(); g.ellipse(111, 116, 3.5, 5, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(145, 116, 3.5, 5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(10,12,14,0.8)'; g.beginPath(); g.ellipse(128, 150, 4, 10, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#020203'; g.beginPath(); g.ellipse(128, 196, 11, 30, 0, 0, Math.PI * 2); g.fill(); // jaw frozen open
  g.fillStyle = 'rgba(170,180,185,0.5)'; for (let i = -2; i <= 2; i++) g.fillRect(124 + i * 3, 170, 2, 5);
  const fr = g.createRadialGradient(128, 128, 70, 128, 128, 182);
  fr.addColorStop(0, 'rgba(215,232,245,0)'); fr.addColorStop(1, 'rgba(215,232,245,0.9)');
  g.fillStyle = fr; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) { const a = Math.random() * 6.283, r = 80 + Math.random() * 100; g.fillStyle = `rgba(230,240,250,${Math.random() * 0.6})`; g.fillRect(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 1.5, 1.5); }
  // impact crack
  const ix = 172, iy = 84;
  g.strokeStyle = 'rgba(225,238,255,0.85)'; g.lineWidth = 1.4;
  for (let k = 0; k < 11; k++) {
    let x = ix, y = iy; const a = k / 11 * Math.PI * 2 + rand(-0.2, 0.2), L = rand(50, 190);
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 9; s++) { const b = a + rand(-0.35, 0.35); x += Math.cos(b) * L / 9; y += Math.sin(b) * L / 9; g.lineTo(x, y); }
    g.stroke();
  }
  g.lineWidth = 1;
  for (const rr of [14, 30, 52]) { g.beginPath(); for (let k = 0; k <= 14; k++) { const a = k / 14 * Math.PI * 2, r = rr * rand(0.8, 1.2); k ? g.lineTo(ix + Math.cos(a) * r, iy + Math.sin(a) * r) : g.moveTo(ix + Math.cos(a) * r, iy + Math.sin(a) * r); } g.stroke(); }
  g.fillStyle = 'rgba(235,245,255,0.9)'; g.beginPath(); g.arc(ix, iy, 4, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function ice(parts, x, y, z, sx, sy, sz, rx = 0) {
  const g = new THREE.IcosahedronGeometry(1, 0); g.scale(sx, sy, sz); if (rx) g.rotateX(rx); g.translate(x, y, z); parts.push(g);
}
function icicle(parts, x, y, z, len, r = 0.018) {
  const g = new THREE.ConeGeometry(r, len, 5, 1); g.rotateX(Math.PI); g.translate(x, y - len / 2, z); parts.push(g.toNonIndexed()); g.dispose();
}
function merge(parts) { const m = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))); parts.forEach((g) => g.dispose()); return m; }

function buildShared() {
  const suitTex = suitTexture(), visorTex = visorTexture();
  const suit = new THREE.MeshPhysicalMaterial({ color: 0x363431, map: suitTex, roughness: 0.85, metalness: 0.02, sheen: 0.12, sheenColor: new THREE.Color(0x9cc6e6), sheenRoughness: 0.6 });
  const shell = new THREE.MeshPhysicalMaterial({ color: 0x1d1c1a, roughness: 0.5, metalness: 0.2, clearcoat: 0.45, clearcoatRoughness: 0.4, sheen: 0.15, sheenColor: new THREE.Color(0xa8d4f4) });
  const visor = eyeShine(new THREE.MeshStandardMaterial({ color: 0x3e3e3e, map: visorTex, roughness: 0.06, metalness: 0.35, emissive: 0xffffff, emissiveMap: visorTex, emissiveIntensity: 0.045 }), 5);
  const iceM = new THREE.MeshPhysicalMaterial({ color: 0x1f2b35, roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, opacity: 0.78,
    emissive: 0x081a2a, emissiveIntensity: 0.5, flatShading: true });
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 8);
  // ice crusts per body group (merged = 1 draw call each)
  let p = [];
  ice(p, 0.2, 0.64, 0.02, 0.13, 0.06, 0.12); ice(p, -0.21, 0.63, 0.0, 0.12, 0.05, 0.13); ice(p, 0, 0.7, 0.22, 0.21, 0.07, 0.11);
  ice(p, 0.07, 0.48, -0.17, 0.1, 0.06, 0.04); ice(p, -0.1, 0.2, -0.16, 0.08, 0.1, 0.04);
  for (let i = 0; i < 5; i++) icicle(p, -0.13 + i * 0.065, 0.17, 0.27, 0.06 + Math.random() * 0.1);
  const iceTorso = merge(p);
  p = [];
  ice(p, 0.02, 0.27, 0.03, 0.16, 0.05, 0.15); ice(p, -0.12, 0.2, 0.08, 0.06, 0.05, 0.07);
  for (let i = 0; i < 4; i++) icicle(p, -0.09 + i * 0.06, -0.07, -0.13, 0.05 + Math.random() * 0.09, 0.014);
  const iceHead = merge(p);
  p = [];
  ice(p, 0, -0.18, 0.01, 0.09, 0.15, 0.09); icicle(p, 0.04, -0.36, 0.03, 0.1, 0.014); icicle(p, -0.03, -0.32, -0.02, 0.07, 0.012);
  const iceArm = merge(p);
  p = [];
  ice(p, 0, -0.26, -0.05, 0.1, 0.15, 0.08); ice(p, 0.02, -0.45, 0.0, 0.11, 0.05, 0.15);
  const iceLeg = merge(p);
  // visor patch (faces -Z), same layout as the mimic helmet
  const visorG = new THREE.SphereGeometry(0.207, 16, 10, Math.PI * 1.15, Math.PI * 0.7, Math.PI * 0.3, Math.PI * 0.34);
  return { suitTex, visorTex, suit, shell, visor, iceM, iceTorso, iceHead, iceArm, iceLeg, visorG,
    helmet: new THREE.SphereGeometry(0.2, 16, 12), torso: cap(0.21, 0.3), pack: new THREE.BoxGeometry(0.38, 0.5, 0.2),
    upper: cap(0.075, 0.3), fore: cap(0.07, 0.3), glove: new THREE.SphereGeometry(0.075, 8, 6), leg: cap(0.09, 0.34), boot: new THREE.BoxGeometry(0.16, 0.13, 0.3),
    ring: new THREE.TorusGeometry(0.17, 0.035, 6, 14) };
}

// Poses: hipsY, torso[x,y,z], head[x,y,z], arms [L,R] = [shoulderX, shoulderZ, elbowX], legs [L,R] = [hipX, hipZ, kneeX], yawOff
// (+x on a shoulder/hip swings the limb forward; knees bend with -x; torso -x leans forward; head +x looks up)
const POSES = [
  { hy: 0.97, t: [-0.08, 0, 0.05], h: [-0.55, 0, 0.18], a: [[0.05, -0.1, 0.15], [0.1, 0.1, 0.3]], l: [[0.02, -0.04, -0.05], [-0.05, 0.05, -0.1]], yo: 0 }, // slumped dead stand
  { hy: 0.93, t: [-0.25, 0.15, 0], h: [0.1, 0.2, 0.78], a: [[1.45, 0.05, 0.2], [1.6, -0.12, 0.05]], l: [[0.55, 0, -0.35], [-0.35, 0, -0.6]], yo: 0 }, // reaching for you
  { hy: 0.97, t: [0.05, -0.35, -0.12], h: [-0.2, 0.4, -1.45], a: [[0.0, -0.05, 0.0], [2.9, 0.35, 0.6]], l: [[0.1, -0.1, -0.15], [-0.1, 0.15, -0.1]], yo: 0.3 }, // broken neck, clawing up
  { hy: 0.62, t: [-0.75, 0, 0], h: [0.9, 0, 0.22], a: [[0.9, -0.95, 0.9], [0.9, 0.95, 0.9]], l: [[1.3, -0.25, -2.0], [0.6, 0.25, -1.8]], yo: 0 }, // crouched to pounce
  { hy: 0.92, t: [1.1, 0, 0], h: [1.3, 0, 0.25], a: [[-2.0, -0.3, 0.1], [-1.8, 0.25, 0.3]], l: [[-0.2, -0.15, -0.3], [0.15, 0.15, -0.4]], yo: Math.PI }, // back-bend, face upside down at you
  { hy: 0.92, t: [-0.35, 0, 0], h: [-0.6, 0, 0], a: [[2.2, 0.55, 1.9], [2.3, -0.55, 1.8]], l: [[0.25, -0.05, -0.5], [0.2, 0.05, -0.45]], yo: 0 }, // arms over the visor
  { hy: 0.95, t: [-1.3, 0.3, 0], h: [1.25, -0.3, 0.45], a: [[1.3, -0.2, 0.4], [0.4, 0.3, 0.2]], l: [[-0.3, 0, -0.1], [0.2, 0, -0.15]], yo: -0.25 }, // folded at the waist, head up
  { hy: 0.96, t: [0.15, 0.7, 0.2], h: [0.0, -1.2, 0.3], a: [[0.6, -1.3, 2.2], [-0.4, 0.8, 0.1]], l: [[0.35, -0.2, -0.4], [-0.25, 0.1, -0.2]], yo: 0.9 }, // twisted torso, head wrenched round
];

const _e = new THREE.Vector3(), _c = new THREE.Vector3(), _h = new THREE.Vector3();

export class Husk extends CreatureBase {
  constructor(ctx, opts) {
    super('husk', ctx, opts);
    this.radius = 0.35; this.height = 1.8;
    this.cullDist = opts.cullDist ?? 80;
    this.speed = opts.speed ?? 6; this.dmg = opts.damage ?? 30; this.atkCdMax = 1.5;
    this.cone = (opts.viewCone ?? 72) * DEG;      // half-angle; wider than any screen so it never moves on-screen
    this.viewDist = opts.viewDist ?? 70;
    this.huntR = (opts.range ?? 34) * (0.8 + 0.2 * this.aggr);
    const S = this.S = acquireShared('husk', buildShared);
    this.build(S);
    this.poseIdx = Number.isInteger(opts.pose) ? clamp(opts.pose, 0, POSES.length - 1) : 0;
    this.seen = false; this.localSeen = false; this.moved = 0; this.creakT = -1; this.creak2 = false; this.stepT = 0; this.phase = 0;
    this.noiseGoal = null; this.lastStinger = -99; this.freezeYawOff = 0;
    this.applyPose(POSES[this.poseIdx]);
    this.setState('idle');
  }
  build(S) {
    const hips = this.hips = group(this.object, 0, 0.98, 0);
    const torso = this.torso = group(hips);
    mesh(S.torso, S.suit, torso, 0, 0.36, 0).scale.set(1, 1, 0.8);
    mesh(S.pack, S.shell, torso, 0, 0.42, 0.22);
    mesh(S.iceTorso, S.iceM, torso);
    mesh(S.ring, S.shell, torso, 0, 0.7, 0).rotation.x = Math.PI / 2; // neck ring
    const head = this.head = group(torso, 0, 0.78, 0);
    const helm = mesh(S.helmet, S.shell, head, 0, 0.1, 0); helm.castShadow = true;
    mesh(S.visorG, S.visor, head, 0, 0.1, 0);
    mesh(S.iceHead, S.iceM, head, 0, 0.1, 0);
    this.arms = [-1, 1].map((side) => {
      const sh = group(torso, 0.29 * side, 0.6, 0); mesh(S.upper, S.suit, sh, 0, -0.2, 0);
      const el = group(sh, 0, -0.42, 0); mesh(S.fore, S.suit, el, 0, -0.2, 0); mesh(S.glove, S.shell, el, 0, -0.44, 0).scale.set(1, 1.3, 0.8);
      mesh(S.iceArm, S.iceM, el);
      return { sh, el, side };
    });
    this.legs = [-1, 1].map((side) => {
      const hp = group(hips, 0.12 * side, 0, 0); mesh(S.leg, S.suit, hp, 0, -0.24, 0).castShadow = true;
      const kn = group(hp, 0, -0.48, 0); mesh(S.leg, S.suit, kn, 0, -0.22, 0); mesh(S.boot, S.shell, kn, 0, -0.46, -0.04);
      mesh(S.iceLeg, S.iceM, kn);
      return { hp, kn, side };
    });
  }
  applyPose(P) {
    this.hips.position.y = P.hy;
    this.torso.rotation.set(P.t[0], P.t[1], P.t[2]);
    this.head.rotation.set(P.h[0], P.h[1], P.h[2]);
    for (let i = 0; i < 2; i++) {
      const A = this.arms[i], a = P.a[i]; A.sh.rotation.set(a[0], 0, a[1]); A.el.rotation.set(a[2], 0, 0);
      const L = this.legs[i], l = P.l[i]; L.hp.rotation.set(l[0], 0, l[1]); L.kn.rotation.set(l[2], 0, 0);
    }
    this.hips.rotation.set(0, P.yo || 0, 0);
  }
  netExtra() { return [this.poseIdx]; }
  applyExtra(arr, i) { const p = arr[i] | 0; if (p >= 0 && p < POSES.length) this.poseIdx = p; }
  hearNoise(pos, loudness = 0.5) {
    if (!this.isHost || !pos || this.state === 'chase') return;
    if (Array.isArray(pos)) pos = _h.set(+pos[0] || 0, +pos[1] || 0, +pos[2] || 0);
    if (!Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return;
    if (Math.hypot(pos.x - this.position.x, pos.z - this.position.z) > (loudness || 0) * 26 * this.aggr) return;
    this.noiseGoal = (this.noiseGoal || new THREE.Vector3()).set(pos.x, pos.y || this.position.y, pos.z);
  }
  // can living player p see the husk? (view cone + LOS to head, chest or feet)
  seenBy(p) {
    if (!validTarget(p)) return false;
    playerEye(p, _e);
    const x = this.position.x, y = this.position.y, z = this.position.z;
    _c.set(x, y + 0.95, z);
    const d = _e.distanceTo(_c);
    if (d > this.viewDist) return false;
    if (d > 0.6 && lookAngle(p, _c) > this.cone + Math.atan2(1.0, d)) return false;
    if (los(this.ctx, _e, _h.set(x, y + 1.55, z))) return true;
    if (los(this.ctx, _e, _h.set(x, y + 0.95, z))) return true;
    return los(this.ctx, _e, _h.set(x, y + 0.2, z));
  }
  freeze(seer) {
    // snap: new contorted pose, facing whoever caught it
    let n = this.poseIdx;
    for (let k = 0; k < 6 && n === this.poseIdx; k++) n = 1 + ((Math.random() * (POSES.length - 1)) | 0);
    this.poseIdx = n;
    if (seer) this.yaw = yawTo(seer.position.x - this.position.x, seer.position.z - this.position.z);
    this.vel.x = 0; this.vel.z = 0;
    this.setState('idle');
  }
  think(dt) {
    this.attackCd -= dt;
    let seer = null;
    const players = this.ctx.players;
    if (players) for (const p of players.values()) { if (this.seenBy(p)) { seer = p; break; } }
    this.seen = !!seer;
    if (seer) {
      if (this.state !== 'idle') this.freeze(seer);
      this.vel.x = 0; this.vel.z = 0; this.physics(dt);
      return;
    }
    // unseen: hunt the nearest living player in range (or a noise)
    const tgt = this.nearestPlayer(this.huntR);
    let gx, gz;
    if (tgt) { gx = tgt.position.x; gz = tgt.position.z; this.target = tgt; this.noiseGoal = null; }
    else if (this.noiseGoal) { gx = this.noiseGoal.x; gz = this.noiseGoal.z; }
    else { if (this.state !== 'idle') this.freeze(null); this.vel.x = 0; this.vel.z = 0; this.physics(dt); return; }
    if (this.state !== 'chase') { this.setState('chase'); this.moved = 0; }
    const px = this.position.x, pz = this.position.z;
    const d = this.moveToward(gx, gz, this.speed * (0.85 + 0.15 * this.aggr), dt, 16);
    this.moved += Math.hypot(this.position.x - px, this.position.z - pz);
    if (tgt && d < 1.35 && this.attackCd <= 0 && Math.abs(tgt.position.y - this.position.y) < 1.6) {
      this.attackCd = this.atkCdMax; this.atkSeq++; this.hitPlayer(tgt, this.dmg);
    } else if (!tgt && d < 1.2) { this.noiseGoal = null; this.freeze(null); }
  }
  interpolate(dt) {
    if (!this.hasNet) return;
    const lp = localPlayer(this.ctx);
    this.localSeen = !!(lp && this.state !== 'idle' && this.seenBy(lp));
    if (this.state === 'idle' || this.position.distanceToSquared(this.netPos) > 100) {
      this.position.copy(this.netPos); this.yaw = this.netYaw; this._prev.copy(this.position); return;
    }
    if (this.localSeen) return; // never seen moving: hold, catch up once the camera looks away
    this.position.x = damp(this.position.x, this.netPos.x, 14, dt);
    this.position.y = damp(this.position.y, this.netPos.y, 14, dt);
    this.position.z = damp(this.position.z, this.netPos.z, 14, dt);
    this.yaw = this.netYaw;
  }
  onStateChange(prev, next) {
    if (next === 'idle' && prev === 'chase') {
      this.applyPose(POSES[this.poseIdx]);
      if (this.moved > 0.8 || !this.isHost) { this.creakT = rand(0.12, 0.6); this.creak2 = Math.random() < 0.4; }
      const d = this.localDist();
      if (d < 4.5 && this.t - this.lastStinger > 8) {
        this.lastStinger = this.t;
        try { this.ctx.audio?.stinger?.(); } catch (e) { /* ignore */ }
        try { this.ctx.fx?.shake?.(d < 2.5 ? 0.45 : 0.25, 0.3); this.ctx.fx?.pulseGlitch?.(0.35, 0.2); } catch (e) { /* ignore */ }
      }
    }
  }
  animate(dt) {
    const st = this.state;
    this.object.visible = !this.hidden; // (base class distance-cull hides; re-show every frame)
    if (this.creakT >= 0) {
      this.creakT -= dt;
      if (this.creakT < 0) {
        this.play('creak', 0.32, rand(1.6, 2.3), _h.set(this.position.x, this.position.y + 1.2, this.position.z));
        if (this.creak2) { this.creak2 = false; this.creakT = rand(0.8, 2.2); }
      }
    }
    if (st === 'idle') { this.applyPose(POSES[this.poseIdx]); return; } // dead still: not even breathing
    if (!this.isHost && this.localSeen) return; // frozen in whatever we last showed
    // unseen sprint: stiff, jerky, arms out (only a downed player could ever witness this)
    const spd = this.animSpeed;
    this.phase += dt * (6 + spd * 2.2);
    const s = Math.sin(this.phase), jit = Math.random() < 0.08 ? rand(-0.25, 0.25) : 0;
    this.hips.position.y = 0.94 + Math.abs(s) * 0.06; this.hips.rotation.set(0, 0, 0);
    this.torso.rotation.set(-0.55 + jit, s * 0.15, 0.1 * s);
    this.head.rotation.set(0.55, 0, 0.4 + jit);
    for (let i = 0; i < 2; i++) {
      const A = this.arms[i], L = this.legs[i], k = A.side;
      A.sh.rotation.set(1.35 + 0.25 * s * k, 0, k * 0.15); A.el.rotation.set(0.15, 0, 0);
      L.hp.rotation.set(0.15 + s * 0.9 * k, 0, 0); L.kn.rotation.set(-0.5 - Math.max(0, -s * k) * 1.3, 0, 0);
    }
    this.stepT -= dt;
    if (spd > 1 && this.stepT <= 0) {
      this.stepT = clamp(1.6 / Math.max(spd, 1), 0.2, 0.5);
      if (this.localDist() < 22) this.play('footstep', 0.55, rand(0.62, 0.75));
    }
  }
}
