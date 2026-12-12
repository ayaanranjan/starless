// Hollow (Ch.VII): a 2.1m human in torn everyday clothes, arms too long, face stretched long and blank (no eyes, no mouth,
// just dents where they should be). Idles facing a wall, rocking. When a player comes within ~9m its head turns slowly
// all the way round (180°, bones cracking) before the body follows. Walks 3 m/s; a flashlight on it makes it ANGRY:
// it sprints 6 m/s while lit (and a moment after). Damage 25. Net extra: [headYaw, angry 0|1].
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CreatureBase, acquireShared, limbGeo, mesh, group, damp, dampAngle, clamp, rand, validTarget, los, playerEye, yawTo, wrapAngle, wetSkin } from './common.js';

function fabric(base, opts = {}) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  // weave + wear
  for (let y = 0; y < 128; y += 2) { g.fillStyle = `rgba(0,0,0,${0.04 + Math.random() * 0.05})`; g.fillRect(0, y, 128, 1); }
  if (opts.denim) for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(200,210,230,${Math.random() * 0.12})`; g.fillRect(Math.random() * 128, Math.random() * 128, 1, 3 + Math.random() * 6); }
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${10 + Math.random() * 30 | 0},${8 + Math.random() * 20 | 0},6,${Math.random() * 0.18})`; g.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 4, 1 + Math.random() * 4); }
  const blot = (col, n, rMax) => { for (let i = 0; i < n; i++) { const x = Math.random() * 128, y = Math.random() * 128, r = 4 + Math.random() * rMax; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } };
  blot('rgba(40,30,20,0.45)', opts.dirt ?? 6, 22);
  if (opts.blood) { blot('rgba(60,8,6,0.75)', opts.blood, 14); g.strokeStyle = 'rgba(55,8,6,0.6)'; g.lineWidth = 2; for (let i = 0; i < opts.blood; i++) { const x = Math.random() * 128; g.beginPath(); g.moveTo(x, Math.random() * 60); g.lineTo(x + rand(-3, 3), 60 + Math.random() * 68); g.stroke(); } }
  if (opts.holes) for (let i = 0; i < opts.holes; i++) { const x = Math.random() * 128, y = Math.random() * 128; g.fillStyle = 'rgba(8,6,5,0.9)'; g.beginPath(); for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283, r = rand(2, 7); k ? g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// open-ended tube whose bottom edge is ripped (jagged), for jacket / sleeves
function tornTube(rTop, rBot, h, radial, thetaStart = 0, thetaLen = Math.PI * 2, rip = 0.1) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, radial, 3, true, thetaStart, thetaLen);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < -h / 2 + 1e-4) p.setY(i, y + Math.random() * rip);
    else if (y < 0) p.setY(i, y + Math.random() * rip * 0.25);
  }
  g.computeVertexNormals();
  return g;
}
// long blank face: stretched skull, shallow dents where eyes and a mouth should be
function faceGeo() {
  const g = new THREE.SphereGeometry(1, 22, 18), p = g.attributes.position, v = new THREE.Vector3();
  const dents = [[-0.36, 0.1, 0.22, 0.14], [0.36, 0.1, 0.22, 0.14], [0, -0.55, 0.12, 0.1]];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let k = 1;
    if (v.z < -0.3) for (const [dx, dy, s, depth] of dents) {
      const sy = dy < -0.3 ? 0.35 : s; // mouth dent is a long vertical smear
      const e = Math.exp(-(((v.x - dx) / s) ** 2) - (((v.y - dy) / sy) ** 2));
      k -= depth * e;
    }
    v.multiplyScalar(k);
    v.y *= v.y < 0 ? 1.95 : 1.35; v.x *= 0.8; v.z *= 0.92;
    if (v.y < -0.8) v.z -= (v.y + 0.8) * 0.08; // jaw drags forward
    p.setXYZ(i, v.x * 0.115, v.y * 0.115, v.z * 0.115);
  }
  g.computeVertexNormals();
  return g;
}
function handGeo() {
  const parts = [];
  const palm = new THREE.BoxGeometry(0.075, 0.11, 0.028); palm.translate(0, -0.055, 0); parts.push(palm);
  for (let f = 0; f < 4; f++) { const L = 0.15 - Math.abs(f - 1.5) * 0.02; const c = new THREE.CylinderGeometry(0.008, 0.006, L, 5); c.translate(-0.027 + f * 0.018, -0.11 - L / 2, 0); c.rotateX(0.18); parts.push(c); }
  const th = new THREE.CylinderGeometry(0.009, 0.007, 0.09, 5); th.translate(0, -0.045, 0); th.rotateZ(0.5); th.translate(0.04, -0.04, -0.01); parts.push(th);
  const m = mergeGeometries(parts.map((g) => g.toNonIndexed())); parts.forEach((g) => g.dispose()); return m;
}
function buildShared() {
  const tex = { shirt: fabric('#aaa496', { dirt: 9, blood: 3, holes: 4 }), jacket: fabric('#38372a', { dirt: 7, holes: 3 }), pants: fabric('#2c3442', { denim: true, dirt: 8, blood: 1, holes: 2 }) };
  const skin = wetSkin({ color: 0x29241f, roughness: 0.62, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.45, sheen: 0.5, sheenColor: new THREE.Color(0xcdb4ac),
    rim: 0xffe6dc, rimStrength: 0.22, rimPower: 2.6, scale: 9, mottle: 0.32, bands: 0.3 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x3c3c3c, map: tex.shirt, roughness: 0.95, side: THREE.DoubleSide });
  const jacket = new THREE.MeshStandardMaterial({ map: tex.jacket, roughness: 0.9, side: THREE.DoubleSide });
  const pants = new THREE.MeshStandardMaterial({ map: tex.pants, roughness: 0.92 });
  const shoe = new THREE.MeshStandardMaterial({ color: 0x0c0a09, roughness: 0.6 });
  const torso = new THREE.CapsuleGeometry(0.165, 0.4, 3, 10);
  const neck = new THREE.CylinderGeometry(0.04, 0.05, 0.2, 7); neck.translate(0, 0.1, 0);
  return { tex, skin, shirt, jacket, pants, shoe, torso, neck, face: faceGeo(), hand: handGeo(),
    jacketG: tornTube(0.215, 0.235, 0.62, 16, Math.PI + 0.5, Math.PI * 2 - 1.0, 0.14),
    sleeve: (() => { const g = tornTube(0.068, 0.062, 0.36, 8, 0, Math.PI * 2, 0.08); g.translate(0, -0.18, 0); return g; })(),
    fore: limbGeo(0.042, 0.032, 0.46, 7), thigh: limbGeo(0.085, 0.068, 0.55, 8), shin: limbGeo(0.066, 0.052, 0.52, 8),
    foot: (() => { const g = new THREE.BoxGeometry(0.1, 0.07, 0.26); g.translate(0, -0.035, -0.06); return g; })() };
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _o = new THREE.Vector3(), _dir = new THREE.Vector3();

export class Hollow extends CreatureBase {
  constructor(ctx, opts) {
    super('hollow', ctx, opts);
    this.radius = 0.38; this.height = 2.1;
    this.cullDist = opts.cullDist ?? 85;
    this.walk = opts.speed ?? 3; this.sprint = opts.sprint ?? 6; this.dmg = opts.damage ?? 25;
    this.wakeR = (opts.wake ?? 9) * (0.85 + 0.15 * this.aggr);
    this.faceWall = opts.yaw === undefined && opts.faceWall !== false; this._faced = false;
    this.homeYaw = this.yaw;
    this.headYaw = 0; this.netHeadYaw = 0; this.angry = false; this.angryT = 0; this.hitDone = false;
    this.losT = 0; this.phase = 0; this.stepT = 0; this.mutterT = rand(4, 10); this.tickT = 0; this.tickOn = false; this.creaked = 0;
    this.lungeT = 9;
    const S = this.S = acquireShared('hollow', buildShared);
    this.build(S);
    this.setState('idle');
  }
  build(S) {
    const hips = this.hips = group(this.object, 0, 1.12, 0);
    const torso = this.torso = group(hips);
    const tm = mesh(S.torso, S.shirt, torso, 0, 0.34, 0); tm.scale.set(1.12, 1, 0.7); tm.castShadow = true;
    mesh(S.jacketG, S.jacket, torso, 0, 0.36, 0).scale.set(1.08, 1, 0.76);
    const neck = this.neck = group(torso, 0, 0.68, 0.01);
    mesh(S.neck, S.skin, neck);
    const head = this.head = group(neck, 0, 0.2, 0);
    const f = mesh(S.face, S.skin, head, 0, 0.1, -0.01); f.castShadow = true;
    this.arms = [-1, 1].map((side) => {
      const sh = group(torso, 0.235 * side, 0.6, 0); mesh(S.sleeve, S.jacket, sh);
      const el = group(sh, 0, -0.42, 0); mesh(S.fore, S.skin, el);
      const wr = group(el, 0, -0.46, 0); mesh(S.hand, S.skin, wr).scale.x = side;
      return { sh, el, wr, side };
    });
    this.legs = [-1, 1].map((side) => {
      const hp = group(hips, 0.1 * side, 0, 0); mesh(S.thigh, S.pants, hp).castShadow = true;
      const kn = group(hp, 0, -0.55, 0); mesh(S.shin, S.pants, kn);
      const an = group(kn, 0, -0.52, 0); mesh(S.foot, S.shoe, an);
      return { hp, kn, an, side };
    });
  }
  // turn to the nearest wall (ray fan at chest height); keeps the yaw a level passed in
  _faceTheWall() {
    this._faced = true;
    const w = this.ctx.world;
    if (!this.faceWall || !w || typeof w.raycast !== 'function') return;
    _o.set(this.position.x, this.position.y + 1.4, this.position.z);
    let best = 4.5, bestYaw = null;
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2;
      _dir.set(-Math.sin(a), 0, -Math.cos(a));
      let hit = null; try { hit = w.raycast(_o, _dir, 4.5); } catch (e) { hit = null; }
      if (hit && hit.distance < best) { best = hit.distance; bestYaw = a; }
    }
    if (bestYaw !== null) { this.yaw = this.homeYaw = this.netYaw = bestYaw; }
  }
  netExtra() { return [this.headYaw, this.angry ? 1 : 0]; }
  applyExtra(arr, i) { this.netHeadYaw = +arr[i] || 0; this.angry = arr[i + 1] === 1; }
  hearNoise() {} // it feels you come close; noise doesn't matter
  _wakeTarget() {
    const players = this.ctx.players;
    if (!players) return null;
    _a.set(this.position.x, this.position.y + 1.9, this.position.z);
    let best = null, bd = Infinity;
    for (const p of players.values()) {
      if (!validTarget(p)) continue;
      const d = p.position.distanceTo(this.position);
      if (d > this.wakeR || d >= bd) continue;
      if (d > 3.5 && !los(this.ctx, _a, playerEye(p, _b))) continue;
      best = p; bd = d;
    }
    return best;
  }
  onStateChange(prev, next) {
    if (next === 'investigate') { this.creaked = 0; this.holdT = 0; this.play('creak', 0.9, rand(0.4, 0.5), this._headPos()); this.play('whisper', 0.5, 0.45); }
    if (next === 'chase' && prev === 'investigate') this.play('rwhisper', 0.8, rand(0.5, 0.6));
    if (next === 'attack') this.onAttackAnim();
  }
  onAttackAnim() { this.lungeT = 0; }
  _headPos() { return _o.set(this.position.x, this.position.y + 2.0, this.position.z); }
  think(dt) {
    if (!this._faced) this._faceTheWall();
    this.attackCd -= dt;
    const tgt = validTarget(this.target) ? this.target : null;
    // angry while any flashlight is on it (lingers 1.2s)
    _a.set(this.position.x, this.position.y + 1.5, this.position.z);
    const lit = (this.state === 'chase' || this.state === 'attack') && this.litByAny(_a, 20);
    if (lit) { if (!this.angry) { this.angry = true; this.play('screech', 0.85, rand(0.5, 0.6)); try { if (this.localDist() < 18) this.ctx.audio?.stinger?.(); } catch (e) { /* ignore */ } } this.angryT = 1.2; }
    else if ((this.angryT -= dt) <= 0) this.angry = false;
    this.percT -= dt;
    switch (this.state) {
      case 'idle': {
        this.stop(dt);
        this.yaw = dampAngle(this.yaw, this.homeYaw, 3, dt);
        if (this.percT <= 0) { this.percT = 0.2; const p = this._wakeTarget(); if (p) { this.target = p; this.setState('investigate'); } }
        break;
      }
      case 'investigate': { // head turns all the way round first; body stays facing the wall
        this.stop(dt);
        if (!tgt || tgt.position.distanceTo(this.position) > this.wakeR * 1.8) { this.target = null; this.setState('idle'); break; }
        const want = wrapAngle(yawTo(tgt.position.x - this.position.x, tgt.position.z - this.position.z) - this.yaw);
        // ratchet: turns in little cracking jerks, ~180° in 2.5s
        this.tickT -= dt;
        if (this.tickT <= 0) { this.tickOn = !this.tickOn; this.tickT = this.tickOn ? rand(0.15, 0.35) : rand(0.05, 0.2); }
        if (this.tickOn) { const step = 1.9 * dt, dd = want - this.headYaw; this.headYaw += clamp(dd, -step, step); }
        if (this.creaked < 2 && this.stateTime > 0.9 + this.creaked) { this.creaked++; this.play('creak', 0.8, rand(0.35, 0.5), this._headPos()); }
        if ((Math.abs(want - this.headYaw) < 0.12 && this.stateTime > 1.2) || this.stateTime > 3.6) {
          if (!this.holdT) this.holdT = this.stateTime;
          if (this.stateTime - this.holdT > 0.7) { this.holdT = 0; this.lastSeen = this.t; this.setState('chase'); }
        }
        break;
      }
      case 'chase': {
        if (!tgt) { this.setState('patrol'); break; }
        const d0 = tgt.position.distanceTo(this.position);
        _a.set(this.position.x, this.position.y + 1.9, this.position.z);
        if (this.percT <= 0) { this.percT = 0.25; if (los(this.ctx, _a, playerEye(tgt, _b))) this.lastSeen = this.t; }
        if (d0 > 30 || this.t - this.lastSeen > 7) { this.target = null; this.setState('patrol'); break; }
        const d = this.moveToward(tgt.position.x, tgt.position.z, this.angry ? this.sprint : this.walk, dt, this.stateTime < 1 ? 3 : 7);
        this._trackHead(tgt, dt);
        if (d < 1.5 && this.attackCd <= 0) { this.hitDone = false; this.atkSeq++; this.setState('attack'); }
        break;
      }
      case 'attack': {
        if (tgt) { this.yaw = dampAngle(this.yaw, yawTo(tgt.position.x - this.position.x, tgt.position.z - this.position.z), 10, dt); this._trackHead(tgt, dt); }
        this.stop(dt);
        if (!this.hitDone && this.stateTime >= 0.32) {
          this.hitDone = true; this.attackCd = 1.5;
          if (tgt && tgt.position.distanceTo(this.position) < 2.1) this.hitPlayer(tgt, this.dmg);
        }
        if (this.stateTime >= 0.75) this.setState(tgt ? 'chase' : 'patrol');
        break;
      }
      case 'patrol': { // walk back to its wall, face it again
        this.headYaw = damp(this.headYaw, 0, 1.5, dt);
        const d = this.moveToward(this.home.x, this.home.z, 1.6, dt, 4);
        if (d < 0.6 || this.stateTime > 30) { this.yaw = dampAngle(this.yaw, this.homeYaw, 3, dt); if (Math.abs(wrapAngle(this.yaw - this.homeYaw)) < 0.1 || this.stateTime > 34) this.setState('idle'); }
        if (this.percT <= 0) { this.percT = 0.25; const p = this._wakeTarget(); if (p) { this.target = p; this.lastSeen = this.t; this.setState('chase'); } }
        break;
      }
      default: this.setState('idle');
    }
    if (this.state === 'idle') this.headYaw = damp(this.headYaw, 0, 2, dt);
  }
  _trackHead(tgt, dt) {
    const want = clamp(wrapAngle(yawTo(tgt.position.x - this.position.x, tgt.position.z - this.position.z) - this.yaw), -Math.PI, Math.PI);
    this.headYaw = damp(this.headYaw, want, 6, dt);
  }
  interpolate(dt) {
    if (!this._faced) this._faceTheWall();
    super.interpolate(dt);
    this.headYaw = damp(this.headYaw, this.netHeadYaw, 8, dt);
  }
  animate(dt) {
    const t = this.t, st = this.state, spd = this.animSpeed;
    this.object.visible = !this.hidden;
    const sprinting = this.angry && spd > 3.6;
    const stride = clamp(spd / (sprinting ? 5 : 2.6), 0, 1.3);
    this.phase += dt * spd * (sprinting ? 2.1 : 2.3);
    const s = Math.sin(this.phase), c = Math.cos(this.phase);
    this.lungeT += dt;
    const lp = this.lungeT < 0.75 ? this.lungeT / 0.75 : 1;
    // torso: idle rocking against the wall / walking upright / sprinting bent forward
    let lean = st === 'idle' ? -0.06 + Math.sin(t * 0.85) * 0.05 : (sprinting ? -0.5 : -0.05);
    if (lp < 1) lean -= Math.sin(lp * Math.PI) * 0.45;
    this.torso.rotation.x = damp(this.torso.rotation.x, lean, 6, dt);
    this.torso.rotation.z = damp(this.torso.rotation.z, st === 'idle' ? Math.sin(t * 0.37) * 0.04 : s * 0.05 * stride, 5, dt);
    this.torso.rotation.y = s * 0.12 * stride;
    this.hips.position.y = 1.12 - (sprinting ? 0.08 : 0) + Math.abs(c) * 0.05 * stride;
    // head / neck: twisted round by headYaw; bowed toward the wall when idle; sprinting = twitching
    const jit = sprinting && Math.random() < 0.15 ? rand(-0.2, 0.2) : 0;
    const turned = Math.abs(this.headYaw) > 1.6 ? 1 : 0;
    this.neck.rotation.set(st === 'idle' ? -0.35 : -0.05 - lean * 0.6, this.headYaw - this.torso.rotation.y, 0);
    this.head.rotation.x = damp(this.head.rotation.x, st === 'idle' ? -0.2 : (sprinting ? 0.25 : 0.05), 4, dt);
    this.head.rotation.z = damp(this.head.rotation.z, turned * 0.35 + jit + (st === 'idle' ? Math.sin(t * 0.5) * 0.08 : 0), 5, dt);
    // legs
    for (let i = 0; i < 2; i++) {
      const L = this.legs[i], k = L.side, ss = s * k;
      const amp = sprinting ? 1.0 : 0.55;
      L.hp.rotation.x = damp(L.hp.rotation.x, ss * amp * stride + (sprinting ? 0.3 : 0), 14, dt);
      L.kn.rotation.x = damp(L.kn.rotation.x, -0.05 - Math.max(0, -c * k) * (sprinting ? 1.6 : 0.8) * stride, 14, dt);
      L.an.rotation.x = 0.05 + Math.max(0, c * k) * 0.3 * stride;
    }
    // arms: hang dead when walking (no swing), flail back when sprinting, overhead swipe when attacking
    for (let i = 0; i < 2; i++) {
      const A = this.arms[i], k = A.side;
      let shx = 0.04 + Math.sin(t * 0.6 + i) * 0.02, shz = k * 0.06, elx = 0.08;
      if (sprinting) { shx = -0.7 - s * k * 0.6; shz = k * 0.3; elx = 0.3; }
      else if (st === 'chase') { shx = 0.05 + s * k * 0.06; }
      if (lp < 1) { shx = lp < 0.4 ? 2.7 * (lp / 0.4) : 2.7 - (lp - 0.4) / 0.6 * 2.6; elx = 0.4; shz = k * 0.1; }
      A.sh.rotation.x = damp(A.sh.rotation.x, shx, lp < 1 ? 20 : 8, dt);
      A.sh.rotation.z = damp(A.sh.rotation.z, shz, 8, dt);
      A.el.rotation.x = damp(A.el.rotation.x, elx, 8, dt);
      A.wr.rotation.x = 0.1 + (Math.random() < 0.01 ? rand(-0.5, 0.5) : 0) + Math.sin(t * 2.2 + i) * 0.05; // finger twitch
    }
    // audio
    this.stepT -= dt;
    if (spd > 0.8 && this.stepT <= 0) { this.stepT = clamp(1.7 / Math.max(spd, 0.1), 0.2, 0.75); if (this.localDist() < 24) this.play('footstep', sprinting ? 0.8 : 0.5, rand(0.7, 0.8)); }
    if (st === 'idle') {
      this.mutterT -= dt;
      if (this.mutterT <= 0) { this.mutterT = rand(6, 14); if (this.localDist() < 14) this.play('rwhisper', 0.35, rand(0.55, 0.7), this._headPos()); }
    }
  }
}
