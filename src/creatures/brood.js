// Brood (Ch.III/VIII): 0.5m skittering many-legged swarmer. Glistening carapace, cluster of tiny amber eyes.
// Fast (6.5), weak (8 dmg), spawned in groups, hunts by sound. Lit for 0.4s -> shrieks and scatters for 6s, then returns.
// Cheap: 5 draw calls each (thorax, abdomen, head, eyes, legs = one InstancedMesh of 16 segments), shared materials.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WalkerAI, acquireShared, mesh, group, damp, clamp, rand, wetSkin, eyeShine, clawMat } from './common.js';

function merge(parts) { const m = mergeGeometries(parts.map((g) => { const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose(); return n; })); return m; }
function buildShared() {
  const shell = wetSkin({ color: 0x1c0f15, roughness: 0.22, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05,
    iridescence: 0.5, iridescenceIOR: 1.35, iridescenceThicknessRange: [180, 460], sheen: 0.4, sheenColor: new THREE.Color(0x4a2030),
    rim: 0xc07a98, rimStrength: 0.55, rimPower: 3.0, scale: 38, mottle: 0.45 });
  const leg = clawMat(0x140a0d);
  const eye = eyeShine(new THREE.MeshStandardMaterial({ color: 0x2a1400, emissive: 0xffb52e, emissiveIntensity: 2.4, roughness: 0.1 }), 2.5);
  // abdomen: bulbous sac + a row of dorsal barbs
  let p = [];
  const ab = new THREE.SphereGeometry(0.14, 12, 9); ab.scale(1, 0.78, 1.4); p.push(ab);
  for (let i = 0; i < 5; i++) { const c = new THREE.ConeGeometry(0.014, 0.06 - i * 0.006, 4); c.rotateX(0.7); c.translate(0, 0.1 - i * 0.008, -0.1 + i * 0.05); p.push(c); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const c = new THREE.ConeGeometry(0.01, 0.04, 4); c.rotateZ(-s * 1.1); c.translate(s * 0.11, 0.05, -0.05 + i * 0.07); p.push(c); }
  const abdomen = merge(p);
  // head: wedge skull + hooked mandibles + feeler stubs
  p = [];
  const hd = new THREE.SphereGeometry(0.075, 10, 8); hd.scale(1.15, 0.75, 1.1); p.push(hd);
  for (const s of [-1, 1]) {
    const m = new THREE.ConeGeometry(0.016, 0.1, 5); m.rotateX(-Math.PI / 2); m.rotateY(s * 0.45); m.translate(s * 0.04, -0.025, -0.09); p.push(m);
    const f = new THREE.CylinderGeometry(0.004, 0.007, 0.12, 4); f.translate(0, 0.06, 0); f.rotateX(-0.9); f.rotateZ(-s * 0.5); f.translate(s * 0.03, 0.03, -0.04); p.push(f);
  }
  const head = merge(p);
  p = [];
  const ep = [[-0.024, 0.03, -0.07, 0.016], [0.024, 0.03, -0.07, 0.016], [-0.05, 0.02, -0.055, 0.011], [0.05, 0.02, -0.055, 0.011],
    [-0.012, 0.05, -0.058, 0.009], [0.012, 0.05, -0.058, 0.009], [-0.038, 0.045, -0.045, 0.008], [0.038, 0.045, -0.045, 0.008]];
  for (const [x, y, z, r] of ep) { const s = new THREE.SphereGeometry(r, 6, 4); s.translate(x, y, z); p.push(s); }
  const eyes = merge(p);
  const thorax = new THREE.SphereGeometry(0.12, 12, 9); thorax.scale(1, 0.7, 1.2);
  const seg = new THREE.CylinderGeometry(0.6, 1, 1, 5, 1); seg.translate(0, 0.5, 0); // unit bone along +Y
  return { shell, leg, eye, abdomen, head, eyes, thorax, seg };
}

const UP = new THREE.Vector3(0, 1, 0);
const _hp = new THREE.Vector3(), _kn = new THREE.Vector3(), _ft = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();
const HIP_Z = [-0.1, -0.035, 0.03, 0.095], FOOT_Z = [-0.3, -0.1, 0.1, 0.3], FOOT_X = [0.3, 0.36, 0.36, 0.32];
let lastSkit = 0, lastCry = 0; // shared rate limits so a swarm doesn't flood the mixer

export class Brood extends WalkerAI {
  constructor(ctx, opts) {
    super('brood', ctx, opts);
    this.radius = 0.25; this.height = 0.5;
    this.cullDist = opts.cullDist ?? 60;
    const chase = (opts.speed ?? 6.5) * rand(0.92, 1.08), k = chase / 6.5;
    this.flank = rand(-1, 1);
    this.lungeT = 9; this.phase = Math.random() * 6; this.twitchT = rand(0.2, 1); this.twitch = 0; this.rear = 0;
    this.initAI({ walk: 1.7 * k, invest: 3.8 * k, chase, sight: 9, fov: 170, close: 3.5, hearR: 20, atkRange: 0.95, atkHit: 0.14, atkDur: 0.38,
      dmg: opts.damage ?? 8, atkCd: 0.85, litNeed: 0.4, stunDur: 0, fleeDur: 6, loseT: 4, eyeH: 0.3, chestH: 0.22 });
    const S = this.S = acquireShared('brood', buildShared);
    const sc = this.sc = opts.scale ?? rand(0.9, 1.12);
    this.rig = group(this.object); this.rig.scale.setScalar(sc);
    const body = this.body = group(this.rig, 0, 0.2, 0);
    mesh(S.thorax, S.shell, body).castShadow = true;
    this.abd = group(body, 0, 0.02, 0.13);
    this.abdM = mesh(S.abdomen, S.shell, this.abd, 0, 0.02, 0.12);
    this.headG = group(body, 0, 0.01, -0.15);
    mesh(S.head, S.shell, this.headG); mesh(S.eyes, S.eye, this.headG);
    this.legMesh = new THREE.InstancedMesh(S.seg, S.leg, 16);
    this.legMesh.frustumCulled = false;
    this.rig.add(this.legMesh);
    this.legs = [];
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1, j = i % 4;
      this.legs.push({ side, j, hx: side * 0.07, hz: HIP_Z[j], fx: side * FOOT_X[j], fz: FOOT_Z[j], off: ((j + (side > 0 ? 1 : 0)) % 2) * Math.PI, tw: 0 });
    }
    this._legs(0, 0);
  }
  disposeOwn() { try { this.legMesh.dispose(); } catch (e) { /* ignore */ } }
  // chasing broods fan out around the target instead of stacking into one blob
  moveToward(tx, tz, speed, dt, turnRate) {
    if (this.state === 'chase') {
      const dx = tx - this.position.x, dz = tz - this.position.z, d = Math.hypot(dx, dz);
      if (d > 2.5) { const o = this.flank * Math.min(1.6, d * 0.3); tx += -dz / d * o; tz += dx / d * o; }
    }
    return super.moveToward(tx, tz, speed, dt, turnRate);
  }
  onStateChange(prev, next) {
    const now = performance.now();
    if (next === 'chase' && prev !== 'attack' && now - lastCry > 700 && this.localDist() < 25) { lastCry = now; this.play('screech', 0.28, rand(2.4, 2.9)); }
    if (next === 'flee') { this.rear = 1; if (now - lastCry > 300) { lastCry = now; this.play('screech', 0.35, rand(3.0, 3.5)); } }
    if (next === 'attack') this.onAttackAnim();
  }
  onAttackAnim() { this.lungeT = 0; }
  animate(dt) {
    const t = this.t, st = this.state, spd = this.animSpeed;
    this.object.visible = !this.hidden;
    const cam = this.ctx.camera?.position;
    const far = cam ? cam.distanceToSquared(this.position) > 900 : false; // LOD: >30m skip the leg rig
    this.twitchT -= dt;
    if (this.twitchT <= 0) { this.twitchT = st === 'chase' ? rand(0.15, 0.6) : rand(0.4, 2); this.twitch = rand(0.08, 0.2); }
    this.twitch = Math.max(0, this.twitch - dt);
    const tw = this.twitch > 0;
    this.rear = Math.max(0, this.rear - dt * 1.5);
    this.lungeT += dt;
    const lunge = this.lungeT < 0.38 ? Math.sin(this.lungeT / 0.38 * Math.PI) : 0;
    const stride = clamp(spd / 4, 0, 1.3);
    this.phase += dt * (spd * 9.5 + (tw ? 14 : 0));
    const B = this.body;
    B.position.y = 0.2 + Math.abs(Math.sin(this.phase * 2)) * 0.02 * stride + lunge * 0.14 + this.rear * 0.12;
    B.position.z = -lunge * 0.2;
    B.rotation.x = lunge * 0.5 + this.rear * 0.8 + (tw ? rand(-0.08, 0.08) : 0);
    B.rotation.z = Math.sin(this.phase) * 0.06 * stride;
    const breath = Math.sin(t * (st === 'chase' ? 9 : 3));
    this.abdM.scale.set(1 + breath * 0.05, 1 + breath * 0.07, 1);
    this.abd.rotation.y = Math.sin(t * 2.3) * 0.15 + Math.sin(this.phase) * 0.1 * stride;
    this.abd.rotation.x = 0.12 + Math.sin(t * 1.7) * 0.05;
    this.headG.rotation.y = tw ? rand(-0.5, 0.5) : damp(this.headG.rotation.y, 0, 8, dt);
    this.headG.rotation.x = tw ? rand(-0.3, 0.2) : damp(this.headG.rotation.x, -lunge * 0.4, 8, dt);
    if (!far && this.object.visible) this._legs(stride, lunge);
    // skitter ticks (shared limiter)
    if (spd > 1.5) {
      const now = performance.now();
      if (now - lastSkit > 85 && this.localDist() < 16) { lastSkit = now; this.play('click', 0.16 + 0.1 * stride, rand(2.3, 3.2)); }
    }
  }
  _legs(stride, lunge) {
    const by = this.body.position.y, bz = this.body.position.z, t = this.t;
    for (let i = 0; i < 8; i++) {
      const L = this.legs[i], ph = this.phase + L.off;
      const sw = Math.sin(ph) * 0.13 * stride, lift = Math.max(0, Math.cos(ph)) * 0.08 * stride;
      const idle = stride < 0.05 ? Math.sin(t * 7 + i * 1.9) * 0.012 : 0;
      _hp.set(L.hx, by - 0.01, L.hz + bz);
      _ft.set(L.fx * (1 - lunge * 0.2), lift + Math.max(0, idle), L.fz + sw + idle - lunge * 0.1 * (L.j < 2 ? 1 : 0));
      _kn.set(_hp.x + (_ft.x - _hp.x) * 0.5, by + 0.13 + lift * 0.6 + this.rear * 0.08, _hp.z + (_ft.z - _hp.z) * 0.45);
      this._seg(i * 2, _hp, _kn, 0.016);
      this._seg(i * 2 + 1, _kn, _ft, 0.011);
    }
    this.legMesh.instanceMatrix.needsUpdate = true;
  }
  _seg(idx, a, b, r) {
    _d.subVectors(b, a); const len = Math.max(_d.length(), 1e-4); _d.multiplyScalar(1 / len);
    _q.setFromUnitVectors(UP, _d);
    _m.compose(a, _q, _s.set(r, len, r));
    this.legMesh.setMatrixAt(idx, _m);
  }
}
