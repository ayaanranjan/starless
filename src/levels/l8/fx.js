// CHAPTER VIII — THE HEART: effects + props. Glow points, spores, floor mist, light shafts, sphincter valves,
// falling debris (escape), the collapse front, and the Perihelion's lifeboat.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { section, floorSurf } from './cave.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };

// ---------------------------------------------------------------- additive glow points (one draw call, per-point colour/size)
export class GlowPoints {
  constructor(list, keep) {
    const n = Math.max(1, list.length);
    this.n = list.length;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
    this.base = list.map((g) => ({ c: new THREE.Color(g.color), i: g.i ?? 1, s: g.size ?? 3 }));
    list.forEach((g, k) => { pos.set([g.x, g.y, g.z], k * 3); size[k] = g.size ?? 3; });
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.col = new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('color', this.col);
    this.size = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aSize', this.size);
    this.pos = geo.attributes.position;
    this.mat = keep(new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aSize; attribute vec3 color; varying vec3 vC; varying float vF; uniform float uScale;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          float d = -mv.z; gl_PointSize = clamp(aSize * uScale / max(d, 0.5), 0.0, 900.0); vC = color; vF = exp(-d * 0.018); }`,
      fragmentShader: `varying vec3 vC; varying float vF;
        void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p,p); if (r > 1.0) discard;
          float a = exp(-r * 4.5) * 0.9 + exp(-r * 18.0) * 0.6; gl_FragColor = vec4(vC * a * vF, 1.0); }`,
    }));
    this.points = new THREE.Points(geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 3;
    for (let k = 0; k < this.n; k++) this.set(k, null, 1);
  }
  set(k, color, mul = 1, size) {
    if (k < 0 || k >= this.n) return;
    const b = this.base[k]; if (color != null) b.c.set(color);
    const i = b.i * mul; this.col.setXYZ(k, b.c.r * i, b.c.g * i, b.c.b * i); this.col.needsUpdate = true;
    if (size != null) { this.size.setX(k, size); this.size.needsUpdate = true; }
  }
  move(k, x, y, z) { if (k >= 0 && k < this.n) { this.pos.setXYZ(k, x, y, z); this.pos.needsUpdate = true; } }
}

// ---------------------------------------------------------------- spores drifting around the camera (wrapping box)
export function makeSpores(keep, n = 700) {
  const pos = new Float32Array(n * 3), rnd = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = Math.random() * 36; pos[i * 3 + 1] = Math.random() * 18; pos[i * 3 + 2] = Math.random() * 36; rnd[i] = Math.random(); }
  const g = keep(new THREE.BufferGeometry());
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.BufferAttribute(rnd, 1));
  const U = { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color(0xff7a5a) }, uAmt: { value: 1 } };
  const m = keep(new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aR; uniform float uT; uniform vec3 uCam; varying float vA;
      void main(){ vec3 B = vec3(36.0, 18.0, 36.0);
        vec3 p = position + vec3(sin(uT * 0.3 + aR * 20.0) * 1.5, -uT * (0.15 + aR * 0.25), cos(uT * 0.23 + aR * 13.0) * 1.5);
        p = mod(p - uCam + B * 0.5, B) - B * 0.5 + uCam;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float d = -mv.z; gl_PointSize = min(9.0, (0.8 + aR * 1.6) * 26.0 / max(d, 0.5));
        vA = smoothstep(18.0, 6.0, d) * smoothstep(1.5, 4.0, d) * (0.4 + 0.6 * fract(aR * 7.3)); }`,
    fragmentShader: `uniform vec3 uCol; uniform float uAmt; varying float vA;
      void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p,p); if (r > 1.0) discard; gl_FragColor = vec4(uCol * exp(-r * 3.0) * vA * uAmt, 1.0); }`,
  }));
  const pts = new THREE.Points(g, m); pts.frustumCulled = false;
  return { points: pts, U };
}

// ---------------------------------------------------------------- floor mist (shader on a lifted floor ribbon)
export function mistMaterial(keep, U) {
  return keep(new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute float aLat; varying vec3 vW; varying float vLat; varying float vD;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vLat = aLat; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uL8T, uL8Env, uL8Rise; uniform vec3 uMistCol; varying vec3 vW; varying float vLat; varying float vD;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec2 p = vW.xz * 0.12 + vec2(uL8T * 0.03, -uL8T * 0.02);
        float m = n(p) * 0.6 + n(p * 2.3 + 7.0) * 0.4;
        m = smoothstep(0.35, 0.85, m);
        float a = m * 0.34 * smoothstep(1.0, 5.0, vD) * exp(-vD * 0.012) * (0.55 + 0.45 * smoothstep(1.0, 0.6, vLat));
        vec3 c = uMistCol * (0.6 + uL8Env * 0.7) + vec3(0.5, 0.03, 0.0) * uL8Rise;
        gl_FragColor = vec4(c, a);
      }`,
  }));
}

// ---------------------------------------------------------------- volumetric light shafts (instanced additive cones)
export function makeShafts(keep, list) {
  const g = keep(new THREE.CylinderGeometry(0.35, 1, 1, 18, 1, true)); g.translate(0, -0.5, 0);
  const U = { uT: { value: 0 }, uMul: { value: 1 } };
  const m = keep(new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV; varying vec3 vC; attribute vec3 aCol;
      void main(){ vY = -position.y; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vC = aCol;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uT, uMul; varying float vY; varying vec3 vN; varying vec3 vV; varying vec3 vC;
      void main(){ float f = pow(abs(dot(normalize(vN), vV)), 1.6); float a = f * smoothstep(0.0, 0.12, vY) * (1.0 - vY) * (1.0 - vY);
        a *= 0.8 + 0.2 * sin(uT * 1.3 + vY * 9.0); gl_FragColor = vec4(vC * a * uMul, 1.0); }`,
  }));
  const mesh = new THREE.InstancedMesh(g, m, Math.max(1, list.length));
  const col = new Float32Array(Math.max(1, list.length) * 3);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  list.forEach((it, i) => {
    e.set(it.tx || 0, 0, it.tz || 0); q.setFromEuler(e); s.set(it.r, it.len, it.r); p.set(it.x, it.y, it.z);
    M.compose(p, q, s); mesh.setMatrixAt(i, M); const c = new THREE.Color(it.color); col.set([c.r * it.i, c.g * it.i, c.b * it.i], i * 3);
  });
  g.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3));
  mesh.count = list.length; mesh.frustumCulled = false; mesh.renderOrder = 2;
  return { mesh, U };
}

// ---------------------------------------------------------------- sphincter valves (6 cupped petals each, instanced)
export class Valves {
  constructor(keep, mat, gates) {
    this.gates = gates; // [{x, y, z, sx, sy, open, target}]
    const pos = [], idx = [], uv = [], RS = 5, AS = 6;
    for (let i = 0; i <= RS; i++) for (let j = 0; j <= AS; j++) {
      const rr = 0.05 + 0.95 * i / RS, a = (j / AS - 0.5) * (Math.PI / 3);
      pos.push(Math.cos(a) * rr, Math.sin(a) * rr, 0.25 * (1 - rr * rr)); uv.push(0.5 + Math.cos(a) * rr * 0.5, 0.5 + Math.sin(a) * rr * 0.5);
    }
    for (let i = 0; i < RS; i++) for (let j = 0; j < AS; j++) { const a = i * (AS + 1) + j, b = a + 1, c = a + AS + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const pg = keep(new THREE.BufferGeometry()); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); pg.setIndex(idx); pg.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(pg, mat, gates.length * 6); this.mesh.frustumCulled = false;
    this.m = new THREE.Matrix4(); this.t1 = new THREE.Matrix4(); this.t2 = new THREE.Matrix4();
    this.update(0, 0);
  }
  update(dt, t) {
    const m = this.m, t1 = this.t1, t2 = this.t2;
    for (let gi = 0; gi < this.gates.length; gi++) {
      const G = this.gates[gi];
      if (G.open !== G.target) G.open = G.target > G.open ? Math.min(G.target, G.open + dt / 2.4) : Math.max(G.target, G.open - dt / 2.4);
      const o = smooth(G.open), wob = G.target === 0 ? 0.04 * Math.sin(t * 1.9 + gi * 2) + 0.03 * (G.pulse || 0) : 0;
      for (let k = 0; k < 6; k++) {
        const ang = k * Math.PI / 3 + Math.PI / 6, chord = 0.866;
        m.makeTranslation(G.x, G.y, G.z); m.multiply(t1.makeScale(G.sx * (1 + wob), G.sy * (1 + wob), 1.4));
        m.multiply(t1.makeRotationZ(ang));
        m.multiply(t1.makeTranslation(chord, 0, 0)).multiply(t2.makeRotationY(-o * 1.9)).multiply(t1.makeScale(1 - o * 0.55, 1 - o * 0.3, 1)).multiply(t2.makeTranslation(-chord, 0, 0));
        this.mesh.setMatrixAt(gi * 6 + k, m);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- falling debris (escape): telegraph ring -> chunk falls -> impact
export class Debris {
  constructor(keep, root, fleshMat, boneMat, n = 10) {
    this.slots = [];
    const ringG = keep(new THREE.RingGeometry(1.9, 2.3, 40)); ringG.rotateX(-Math.PI / 2);
    const fillG = keep(new THREE.CircleGeometry(2.3, 32)); fillG.rotateX(-Math.PI / 2);
    const chunkG = keep((() => { const g = new THREE.DodecahedronGeometry(1, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 0.75 + 0.5 * Math.abs(Math.sin(p.getX(i) * 4.1 + p.getY(i) * 3.3) * Math.cos(p.getZ(i) * 2.7)); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.8, p.getZ(i) * f); } g.computeVertexNormals(); return g; })());
    const spikeG = keep((() => { const a = new THREE.ConeGeometry(0.35, 2.6, 6); a.rotateZ(0.4); a.translate(0.5, 0.6, 0); const b = new THREE.ConeGeometry(0.25, 1.8, 6); b.rotateZ(-0.7); b.translate(-0.4, 0.3, 0.3); const m = mergeGeometries([a.toNonIndexed(), b.toNonIndexed()]); a.dispose(); b.dispose(); return m; })());
    for (let i = 0; i < n; i++) {
      const ringM = keep(new THREE.MeshBasicMaterial({ color: 0xff2a10, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      const fillM = keep(new THREE.MeshBasicMaterial({ color: 0xff1808, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      const ring = new THREE.Mesh(ringG, ringM), fill = new THREE.Mesh(fillG, fillM);
      ring.renderOrder = fill.renderOrder = 2;
      const chunk = new THREE.Group();
      const c1 = new THREE.Mesh(chunkG, fleshMat); c1.scale.setScalar(1.1); chunk.add(c1);
      const c2 = new THREE.Mesh(spikeG, boneMat); chunk.add(c2);
      ring.visible = fill.visible = chunk.visible = false;
      root.add(ring, fill, chunk);
      this.slots.push({ active: false, age: 0, hit: false, x: 0, y: 0, z: 0, top: 0, ring, fill, ringM, fillM, chunk, spin: 0 });
    }
    this.TEL = 1.35; this.FALL = 0.45; this.END = 4.2;
  }
  spawn(x, z) {
    const S = this.slots.find((s) => !s.active); if (!S) return null;
    const s = section(z); const y = floorSurf(x, z);
    S.active = true; S.age = 0; S.hit = false; S.x = x; S.y = y; S.z = z; S.top = s.fy + s.hC - 0.5; S.spin = (Math.random() - 0.5) * 6;
    S.ring.position.set(x, y + 0.06, z); S.fill.position.set(x, y + 0.05, z);
    S.chunk.position.set(x, S.top, z); S.chunk.rotation.set(Math.random() * 6, Math.random() * 6, 0); S.chunk.scale.setScalar(0.8 + Math.random() * 0.5);
    S.ring.visible = S.fill.visible = S.chunk.visible = true;
    return S;
  }
  /** onImpact(S) called once per chunk when it lands */
  update(dt, onImpact) {
    for (const S of this.slots) {
      if (!S.active) continue;
      S.age += dt; const a = S.age;
      if (a < this.TEL) {
        const p = a / this.TEL;
        S.fill.scale.setScalar(0.1 + 0.9 * p); S.fillM.opacity = 0.15 + 0.3 * p; S.ringM.opacity = 0.5 + 0.5 * Math.abs(Math.sin(a * (7 + p * 16)));
        S.chunk.position.y = S.top + Math.sin(a * 40) * 0.05 * p; // shudders loose
      } else if (a < this.TEL + this.FALL) {
        const f = (a - this.TEL) / this.FALL;
        S.chunk.position.y = S.top + (S.y + 0.5 - S.top) * f * f; S.chunk.rotation.x += S.spin * dt;
        S.fillM.opacity = 0.45; S.ringM.opacity = 1;
      } else {
        if (!S.hit) { S.hit = true; S.chunk.position.y = S.y + 0.35; try { onImpact?.(S); } catch (e) { /* */ } }
        const q = clamp01((a - this.TEL - this.FALL) / 0.8);
        S.fillM.opacity = 0.45 * (1 - q); S.ringM.opacity = 1 - q;
        if (a > this.END - 0.8) S.chunk.position.y = S.y + 0.35 - (a - (this.END - 0.8)) * 1.4; // sinks into the flesh
      }
      if (a >= this.END) { S.active = false; S.ring.visible = S.fill.visible = S.chunk.visible = false; }
    }
  }
}

// ---------------------------------------------------------------- the collapse front: a wall of red glowing churn
export function makeFront(keep) {
  const g = keep(new THREE.PlaneGeometry(1, 1, 1, 1));
  const U = { uT: { value: 0 }, uA: { value: 0 } };
  const m = keep(new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uT, uA; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ vec2 p = vUv * vec2(6.0, 4.0);
        float m = n(p + vec2(0.0, -uT * 1.3)) * 0.55 + n(p * 2.1 + vec2(uT * 0.7, -uT * 2.2)) * 0.45;
        float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
        float a = (0.35 + 0.65 * m) * edge * (1.0 - vUv.y * 0.55) * uA;
        gl_FragColor = vec4(vec3(1.0, 0.12 + 0.2 * m, 0.04) * a * 1.6, 1.0); }`,
  }));
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false;
  return { mesh, U };
}

// ---------------------------------------------------------------- the Perihelion's lifeboat LB-2, half-swallowed by the flesh
export function buildLifeboat(keep, tendrilMat) {
  const g = new THREE.Group();
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#7c7a74'; c.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${30 + Math.random() * 30 | 0},${20 + Math.random() * 20 | 0},${16},${Math.random() * 0.25})`; c.fillRect(Math.random() * 1024, Math.random() * 256, 2 + Math.random() * 10, 1 + Math.random() * 3); }
  c.fillStyle = '#b8401c'; c.fillRect(0, 150, 1024, 22); c.fillStyle = '#1a1a1a'; c.fillRect(0, 176, 1024, 5);
  for (let x = 0; x < 1024; x += 128) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x, 0, 2, 256); }
  c.font = 'bold 54px monospace'; c.fillStyle = '#e8e2d2'; c.fillText('ICV PERIHELION', 330, 128); c.font = 'bold 34px monospace'; c.fillText('LB-2', 600, 214);
  c.fillStyle = 'rgba(60,8,10,0.75)'; for (let i = 0; i < 18; i++) { const x = Math.random() * 1024; c.beginPath(); c.ellipse(x, 256 - Math.random() * 60, 18 + Math.random() * 50, 6 + Math.random() * 30, 0, 0, 6.28); c.fill(); }
  const tex = keep(new THREE.CanvasTexture(cv)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const hullM = keep(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.45 }));
  const darkM = keep(new THREE.MeshStandardMaterial({ color: 0x23211f, roughness: 0.6, metalness: 0.6 }));
  const winM = keep(new THREE.MeshStandardMaterial({ color: 0x101010, emissive: 0xffd49a, emissiveIntensity: 2.2, roughness: 0.1 }));
  const beaconM = keep(new THREE.MeshStandardMaterial({ color: 0x100000, emissive: 0xff3020, emissiveIntensity: 3 }));
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { keep(geo); const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  // hull along X, hatch facing +Z
  const hull = add(new THREE.CapsuleGeometry(2.1, 6.5, 8, 28), hullM, 0, 2.3, 0, 0, 0, Math.PI / 2);
  hull.scale.set(1, 1, 0.92);
  add(new THREE.CylinderGeometry(1.4, 2.0, 1.4, 24), darkM, -5.6, 2.3, 0, 0, 0, Math.PI / 2); // engine bell
  add(new THREE.CylinderGeometry(1.0, 1.4, 0.6, 24), winM, -6.35, 2.3, 0, 0, 0, Math.PI / 2).material = keep(new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0x3a6aff, emissiveIntensity: 0.0 }));
  for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.55, 0.32, 0.1), winM, -2.4 + i * 1.2, 3.1, 1.95, -0.25);
  // open hatch: dark frame + glowing interior + door slab swung down as a ramp
  add(new THREE.BoxGeometry(1.5, 2.1, 0.3), darkM, 1.7, 1.75, 1.92);
  add(new THREE.PlaneGeometry(1.2, 1.8), winM, 1.7, 1.75, 2.08);
  const ramp = add(new THREE.BoxGeometry(1.4, 0.12, 2.2), darkM, 1.7, 0.45, 3.0, -0.38);
  const beacon = add(new THREE.SphereGeometry(0.18, 12, 8), beaconM, 0.4, 4.45, 0);
  // landing struts
  for (const [x, z] of [[-3.5, 1.3], [-3.5, -1.3], [3.5, 1.3], [3.5, -1.3]]) add(new THREE.CylinderGeometry(0.12, 0.18, 1.3, 8), darkM, x, 0.55, z, z > 0 ? 0.3 : -0.3);
  // flesh tendrils grown over it
  const tubes = [];
  let seed = 7; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let k = 0; k < 16; k++) {
    const x0 = -6 + R() * 10, side = R() < 0.5 ? -1 : 1;
    const a = new THREE.Vector3(x0, 0.05, side * (3 + R() * 2)), b = new THREE.Vector3(x0 + (R() - 0.5) * 2, 3.5 + R(), side * (1.2 + R() * 0.6) * (R() < 0.3 ? -1 : 1)), e = new THREE.Vector3(x0 + (R() - 0.5) * 3, 6 + R() * 6, -side * (2 + R() * 3));
    if (Math.abs(x0 - 1.7) < 1.4 && side > 0) continue; // keep the hatch clear
    tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, b, e]), 14, 0.14 + R() * 0.16, 6, false));
  }
  const tg = keep(mergeGeometries(tubes)); tubes.forEach((t) => t.dispose()); g.add(new THREE.Mesh(tg, tendrilMat));
  return { group: g, hatchLocal: new THREE.Vector3(1.7, 0, 3.6), beaconM, winM, ramp, beacon };
}
