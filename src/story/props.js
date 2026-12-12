// src/story/props.js — STORY helpers: procedural cinematic models & shaders.
import * as THREE from 'three';

export const NOISE = `
float hash3(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash3(i), hash3(i+vec3(1.,0.,0.)), f.x), mix(hash3(i+vec3(0.,1.,0.)), hash3(i+vec3(1.,1.,0.)), f.x), f.y),
             mix(mix(hash3(i+vec3(0.,0.,1.)), hash3(i+vec3(1.,0.,1.)), f.x), mix(hash3(i+vec3(0.,1.,1.)), hash3(i+vec3(1.,1.,1.)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a*vnoise(p); p = p*2.03 + 0.17; a *= 0.5; } return s; }
float fbm3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++){ s += a*vnoise(p); p = p*2.03 + 0.17; a *= 0.5; } return s; }
`;

const pixRatio = () => Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);

// ---------------------------------------------------------------- textures
export function glowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.35)', size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner); gr.addColorStop(0.25, mid); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function sunTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  let gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.04, 'rgba(255,250,235,1)');
  gr.addColorStop(0.12, 'rgba(255,214,150,0.55)'); gr.addColorStop(0.4, 'rgba(255,150,80,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'lighter';
  g.translate(S / 2, S / 2);
  for (let i = 0; i < 14; i++) {
    g.rotate(Math.PI / 7 + Math.random() * 0.05);
    const L = S * (0.25 + Math.random() * 0.25);
    const lg = g.createLinearGradient(0, 0, L, 0);
    lg.addColorStop(0, 'rgba(255,240,220,0.5)'); lg.addColorStop(1, 'rgba(255,240,220,0)');
    g.fillStyle = lg; g.fillRect(0, -1.2, L, 2.4);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------------------------------------------------------------- starfield
export function makeStars(opts = {}) {
  const count = opts.count ?? 8000, R = opts.radius ?? 4000;
  const patchDir = (opts.patchDir || new THREE.Vector3(0.22, 0.14, -1)).clone().normalize();
  const patchAngle = opts.patchAngle ?? 0.3;
  const patchN = Math.floor(count * (opts.patchFrac ?? 0.07));
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), size = new Float32Array(count), kill = new Float32Array(count);
  const v = new THREE.Vector3(), c = new THREE.Color();
  const bandQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.55, 0.3, 0.95));
  for (let i = 0; i < count; i++) {
    if (i < patchN) { v.randomDirection().multiplyScalar(Math.tan(patchAngle) * Math.sqrt(Math.random())); v.add(patchDir).normalize(); }
    else if (Math.random() < 0.42) { v.randomDirection(); v.y *= 0.1; v.normalize().applyQuaternion(bandQ); }
    else v.randomDirection();
    pos[i * 3] = v.x * R; pos[i * 3 + 1] = v.y * R; pos[i * 3 + 2] = v.z * R;
    const ang = v.angleTo(patchDir);
    kill[i] = ang < patchAngle ? (ang / patchAngle) * 0.85 + Math.random() * 0.3 : 99.0;
    const r = Math.random();
    if (r < 0.12) c.setRGB(0.62, 0.74, 1.0); else if (r < 0.24) c.setRGB(1.0, 0.82, 0.62);
    else if (r < 0.28) c.setRGB(1.0, 0.55, 0.42); else c.setRGB(0.92, 0.94, 1.0);
    c.multiplyScalar(0.3 + Math.pow(Math.random(), 4) * 1.5);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    size[i] = 1.1 + Math.pow(Math.random(), 6) * 4.5 + (i < patchN ? 0.6 : 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aKill', new THREE.BufferAttribute(kill, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uDark: { value: opts.dark ?? 0 }, uTime: { value: 0 }, uPix: { value: pixRatio() }, uOpacity: { value: 1 } },
    vertexShader: `attribute vec3 aColor; attribute float aSize; attribute float aKill;
      uniform float uDark, uTime, uPix; varying vec3 vC; varying float vA; varying float vBig;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        float alive = clamp((aKill - uDark) * 12.0, 0.0, 1.0);
        float dying = 1.0 - smoothstep(0.0, 0.1, abs(aKill - uDark - 0.07));
        float sp = 1.5 + fract(aKill * 91.7 + position.x) * 5.0;
        float tw = 0.72 + 0.18 * sin(uTime * sp + position.y * 0.01) + 0.1 * sin(uTime * sp * 2.7 + position.z);
        float fl = step(0.5, fract(sin(floor(uTime * 18.0) + position.z) * 43758.5453));
        vA = alive * tw * (1.0 - dying * 0.8 * fl);
        vBig = smoothstep(3.2, 5.4, aSize);
        vC = aColor; gl_PointSize = aSize * uPix * (0.5 + 0.5 * alive) * (1.0 + 2.2 * vBig);
      }`,
    fragmentShader: `uniform float uOpacity; varying vec3 vC; varying float vA; varying float vBig;
      void main(){ vec2 d = gl_PointCoord - 0.5; float k = 1.0 + 2.2 * vBig; float r2 = dot(d, d);
        float a = exp(-r2 * 16.0 * k * k);
        a += vBig * (exp(-abs(d.x) * 70.0) + exp(-abs(d.y) * 70.0)) * (1.0 - smoothstep(0.0, 0.24, r2)) * 0.45;
        a *= vA * uOpacity; if (a < 0.004) discard; gl_FragColor = vec4(vC * a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false; points.renderOrder = -10;
  return {
    points, mat,
    set dark(v) { mat.uniforms.uDark.value = v; }, get dark() { return mat.uniforms.uDark.value; },
    update(cam, t) { if (cam) points.position.copy(cam.position); mat.uniforms.uTime.value = t; },
  };
}

// ---------------------------------------------------------------- ICV Perihelion (forward = -Z)
function windowTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 64);
  for (const y of [3, 15, 45, 57]) {
    for (let x = 2; x < 1024; x += 8) {
      if (Math.random() < 0.28) continue;
      const b = 140 + Math.random() * 115;
      g.fillStyle = Math.random() < 0.1 ? `rgb(${b * 0.6 | 0},${b * 0.85 | 0},${b | 0})` : `rgb(${b | 0},${b * 0.82 | 0},${b * 0.55 | 0})`;
      g.fillRect(x, y, 5, 4);
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makePerihelion() {
  const group = new THREE.Group(); group.name = 'perihelion';
  const hull = new THREE.Group(); group.add(hull);
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x8d949e, roughness: 0.5, metalness: 0.65 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.75, metalness: 0.45 });
  const foilMat = new THREE.MeshStandardMaterial({ color: 0xb48a3c, roughness: 0.32, metalness: 0.95 });
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = hull) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const zcyl = (rt, rb, h, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg).rotateX(Math.PI / 2);

  add(zcyl(0.9, 0.9, 62, 12), hullMat, 0, 0, 0);                      // spine
  for (const [x, y] of [[1.3, 1.3], [-1.3, 1.3], [1.3, -1.3], [-1.3, -1.3]]) add(new THREE.BoxGeometry(0.22, 0.22, 56), darkMat, x, y, 2);
  for (let z = -24; z <= 26; z += 5) add(new THREE.BoxGeometry(2.9, 2.9, 0.25), darkMat, 0, 0, z);
  // command module + nose
  add(zcyl(2.3, 3.0, 7, 20), hullMat, 0, 0, -32);
  add(new THREE.ConeGeometry(2.3, 5, 20).rotateX(-Math.PI / 2), hullMat, 0, 0, -38);
  const cockpitGlass = new THREE.MeshStandardMaterial({ color: 0x0a1820, emissive: 0x7fd4ff, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.2 });
  add(new THREE.BoxGeometry(2.6, 0.5, 1.2), cockpitGlass, 0, 1.6, -35.2).rotation.x = -0.35;
  // cargo / modules
  for (let i = 0; i < 4; i++) { const m = add(new THREE.BoxGeometry(3.6, 3.6, 5.5), i % 2 ? foilMat : hullMat, 0, 0, -6 + i * 6.5); m.rotation.z = i * 0.4; }
  add(new THREE.CylinderGeometry(1.2, 1.2, 9, 12).rotateZ(Math.PI / 2), foilMat, 0, 2.6, 4);
  // radiators
  for (const s of [-1, 1]) {
    const r = add(new THREE.BoxGeometry(9, 0.08, 12), new THREE.MeshStandardMaterial({ color: 0x3c4249, roughness: 0.6, metalness: 0.4, emissive: 0x3a0c06, emissiveIntensity: 0.8 }), s * 6.5, 0, 14);
    r.rotation.z = s * 0.05;
  }
  // engine
  add(zcyl(3.2, 3.6, 7, 20), darkMat, 0, 0, 29);
  const glowTex = glowTexture('rgba(220,240,255,1)', 'rgba(120,190,255,0.5)');
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0x9fd4ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const glows = [];
  for (const [x, y] of [[0, 1.5], [-1.4, -0.9], [1.4, -0.9]]) {
    add(new THREE.CylinderGeometry(0.9, 1.5, 2.8, 14, 1, true).rotateX(Math.PI / 2), darkMat, x, y, 33.6).material.side = THREE.DoubleSide;
    const s = new THREE.Sprite(glowMat); s.position.set(x, y, 35.6); s.scale.setScalar(6); group.add(s); glows.push(s);
  }
  const engineLight = new THREE.PointLight(0x8fc8ff, 2.5, 60, 1); engineLight.position.set(0, 0, 38); group.add(engineLight);
  // antennae + dish
  add(new THREE.CylinderGeometry(0.06, 0.06, 9, 5), hullMat, 1.2, 5.5, -28);
  add(new THREE.CylinderGeometry(0.05, 0.05, 6, 5), hullMat, -1.0, 4.2, -26);
  const dish = add(new THREE.SphereGeometry(3.2, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.32), new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }), 0, -4.6, -22);
  dish.rotation.x = Math.PI * 0.72;
  add(new THREE.CylinderGeometry(0.15, 0.15, 3, 6), hullMat, 0, -3, -22);
  // ring habitat
  const ring = new THREE.Group(); ring.position.z = -18; group.add(ring);
  const winTex = windowTexture(); winTex.wrapS = THREE.RepeatWrapping;
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x9aa1aa, roughness: 0.45, metalness: 0.6, emissive: 0xffe2b0, emissiveMap: winTex, emissiveIntensity: 2.2 });
  ring.add(new THREE.Mesh(new THREE.TorusGeometry(11, 1.5, 16, 96), ringMat));
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 9.6, 8), darkMat);
    const a = i * Math.PI / 2; sp.position.set(Math.cos(a) * 5.6, Math.sin(a) * 5.6, 0); sp.rotation.z = a - Math.PI / 2; ring.add(sp);
  }
  ring.add(new THREE.Mesh(zcyl(2.2, 2.2, 3.2, 16), hullMat));
  // nav lights
  const navMat = (c) => new THREE.MeshBasicMaterial({ color: c });
  const navR = add(new THREE.SphereGeometry(0.28, 8, 6), navMat(0xff2a2a), -12.7, 0, -18, group);
  const navG = add(new THREE.SphereGeometry(0.28, 8, 6), navMat(0x2aff6a), 12.7, 0, -18, group);
  const strobe = add(new THREE.SphereGeometry(0.3, 8, 6), navMat(0xffffff), 0, 3.4, 28, group);
  const navSprites = [];
  for (const [o, c] of [[navR, 0xff3030], [navG, 0x30ff70], [strobe, 0xffffff]]) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.scale.setScalar(3); o.add(s); navSprites.push(s);
  }
  let power = 1, t = 0;
  return {
    group, hull, ring, glows,
    setPower(p) {
      power = p;
      ringMat.emissiveIntensity = 2.2 * p; cockpitGlass.emissiveIntensity = 1.6 * p;
      glowMat.opacity = p; engineLight.intensity = 2.5 * p;
      navR.visible = navG.visible = strobe.visible = p > 0.3;
    },
    update(dt) {
      t += dt; ring.rotation.z += dt * 0.12;
      const sOn = (t % 1.3) < 0.07 && power > 0.3;
      strobe.visible = sOn; navSprites[2].scale.setScalar(sOn ? 6 : 0.01);
      const pulse = 2.6 + Math.sin(t * 3) * 0.6; navSprites[0].scale.setScalar(pulse); navSprites[1].scale.setScalar(pulse);
      for (const g of glows) g.scale.setScalar((5.5 + Math.random() * 0.8) * (0.2 + 0.8 * power));
    },
  };
}

// ---------------------------------------------------------------- The Harvester (head = +Z)
const HL = 450;
function harvR(u) {
  const body = 125 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.02)), 0.75);
  const neck = u > 0.78 ? (u - 0.78) / 0.22 : 0;
  const flare = 92 * Math.pow(neck, 1.6);
  const ribs = 1 + 0.07 * Math.pow(Math.abs(Math.sin(u * Math.PI * 22)), 6);
  return Math.max(body, flare) * ribs + 2;
}
function taperTube(curve, segs, radius, radial, taper = 0.92) {
  const geo = new THREE.TubeGeometry(curve, segs, radius, radial, false);
  const p = geo.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    curve.getPointAt(i / segs, c);
    const k = 1 - taper * (i / segs);
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      v.fromBufferAttribute(p, idx).sub(c).multiplyScalar(k).add(c);
      p.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

export function makeHarvester(opts = {}) {
  const group = new THREE.Group(); group.name = 'harvester';
  const body = new THREE.Group(); body.rotation.x = Math.PI / 2; group.add(body); // lathe +Y -> +Z
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x0a0d11, roughness: 0.5, metalness: 0.65, side: THREE.DoubleSide, emissive: 0x03272c, emissiveIntensity: 0 });
  const pts = [];
  for (let i = 0; i <= 120; i++) { const u = i / 120; pts.push(new THREE.Vector2(harvR(u), (u - 0.5) * 2 * HL)); }
  const lathe = new THREE.LatheGeometry(pts, opts.radial ?? 44);
  { const p = lathe.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(x, z);
      const f = 1 + 0.05 * Math.sin(a * 6 + y * 0.03) * Math.sin(y * 0.011) + 0.03 * Math.sin(a * 13 - y * 0.05);
      p.setXYZ(i, x * f, y, z * f);
    }
    lathe.computeVertexNormals(); }
  body.add(new THREE.Mesh(lathe, hullMat));
  // ribs
  for (let i = 0; i < 13; i++) {
    const u = 0.12 + i * 0.055; const r = harvR(u) * 1.04;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(r, 3.2 + r * 0.02, 6, 40), hullMat);
    rib.rotation.x = Math.PI / 2; rib.position.y = (u - 0.5) * 2 * HL; body.add(rib);
  }
  // veins
  const veinMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uI: { value: 0 }, uColor: { value: new THREE.Color(0x58f4ff) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime, uI; uniform vec3 uColor; varying vec2 vUv;
      void main(){ float p = fract(vUv.x * 2.0 - uTime * 0.16); float pulse = smoothstep(0.0, 0.04, p) * smoothstep(0.22, 0.04, p);
        float p2 = fract(vUv.x * 5.0 - uTime * 0.37 + 0.3); float pulse2 = smoothstep(0.0, 0.02, p2) * smoothstep(0.1, 0.02, p2);
        float flick = 0.85 + 0.15 * sin(uTime * 7.0 + vUv.x * 40.0);
        float b = uI * (0.35 + 2.4 * pulse + 0.8 * pulse2) * flick;
        gl_FragColor = vec4(uColor * b + vec3(0.55, 1.0, 1.0) * pulse * uI * 0.7, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const NV = opts.veins ?? 10;
  for (let k = 0; k < NV; k++) {
    const a0 = (k / NV) * Math.PI * 2, dir = k % 2 ? 1 : -1, cp = [];
    for (let s = 0; s <= 36; s++) {
      const u = 0.06 + 0.9 * (s / 36), y = (u - 0.5) * 2 * HL;
      const a = a0 + dir * u * 1.5 + 0.18 * Math.sin(u * 19 + k);
      const r = harvR(u) * 1.1;
      cp.push(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r));
    }
    body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cp), 140, opts.veinR ?? 1.8, 4, false), veinMat));
  }
  // maw core + light
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xc8f6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const core = new THREE.Mesh(new THREE.SphereGeometry(52, 24, 16), coreMat); core.position.y = HL - 70; body.add(core);
  const mawLight = new THREE.PointLight(0x9ff2ff, 0, 1600, 0); mawLight.position.y = HL + 30; body.add(mawLight);
  // maw petals
  const petals = [];
  const petalGeo = new THREE.ConeGeometry(16, 150, 6).translate(0, 75, 0);
  for (let i = 0; i < 8; i++) {
    const piv = new THREE.Group(); const a = (i / 8) * Math.PI * 2;
    piv.rotation.y = a; piv.position.set(Math.sin(a) * 88, HL - 6, Math.cos(a) * 88);
    const inner = new THREE.Group(); inner.position.z = 0; piv.add(inner);
    const m = new THREE.Mesh(petalGeo, hullMat); inner.add(m);
    body.add(piv); petals.push(inner);
  }
  // unfolding arms
  const arms = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const piv = new THREE.Group(); piv.rotation.y = a;
    const u = 0.74; piv.position.set(Math.sin(a) * harvR(u), (u - 0.5) * 2 * HL, Math.cos(a) * harvR(u));
    const inner = new THREE.Group(); piv.add(inner);
    const len = 360 + (i % 2) * 90;
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -len * 0.22, 12), new THREE.Vector3(0, -len * 0.5, 30), new THREE.Vector3(0, -len * 0.78, 20), new THREE.Vector3(0, -len, 0)]);
    inner.add(new THREE.Mesh(taperTube(curve, 24, 11, 6, 0.9), hullMat));
    const vc = new THREE.CatmullRomCurve3(curve.points.map((p) => p.clone().add(new THREE.Vector3(0, 0, 9))));
    inner.add(new THREE.Mesh(new THREE.TubeGeometry(vc, 40, 1.4, 3, false), veinMat));
    body.add(piv); arms.push(inner);
  }
  // tendrils
  const tendrils = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const piv = new THREE.Group(); piv.position.set(Math.sin(a) * 12, -HL + 10, Math.cos(a) * 12); piv.rotation.y = a;
    const len = 380 + Math.random() * 260, cp = [];
    for (let s = 0; s <= 8; s++) cp.push(new THREE.Vector3(Math.sin(s * 1.3 + i) * 22, -s * len / 8, s * 10 + Math.cos(s * 0.9 + i) * 18));
    piv.add(new THREE.Mesh(taperTube(new THREE.CatmullRomCurve3(cp), 40, 7, 5, 0.94), hullMat));
    body.add(piv); tendrils.push(piv);
  }
  let t = 0, unfold = 0, maw = 0, veins = 0;
  const api = {
    group, body, veinMat, coreMat, mawLight,
    setUnfold(u) { unfold = u; for (const a of arms) a.rotation.x = -u * 1.95; },
    setMaw(m) { maw = m; for (const p of petals) p.rotation.x = lerpN(-1.05, 0.62, m); coreMat.opacity = Math.min(1, m * 1.2); mawLight.intensity = m * 3.0; },
    setVeins(v) { veins = v; veinMat.uniforms.uI.value = v; hullMat.emissiveIntensity = v * 0.35; },
    get veins() { return veins; },
    mawWorld(out) { return core.getWorldPosition(out); },
    update(dt) {
      t += dt; veinMat.uniforms.uTime.value = t;
      for (let i = 0; i < tendrils.length; i++) { const p = tendrils[i]; p.rotation.x = Math.sin(t * 0.35 + i) * 0.16; p.rotation.z = Math.cos(t * 0.27 + i * 1.7) * 0.16; }
      if (maw > 0) core.scale.setScalar(1 + Math.sin(t * 2.2) * 0.05);
    },
  };
  api.setUnfold(0); api.setMaw(0); api.setVeins(0);
  return api;
}
const lerpN = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- beam (origin at target, +Y up to source)
export function makeBeam(color = 0xdff4ff, rTop = 60, rBot = 40) {
  const geo = new THREE.CylinderGeometry(rTop, rBot, 1, 40, 24, true).translate(0, 0.5, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uI: { value: 0 }, uReach: { value: 0 }, uColor: { value: new THREE.Color(color) } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: NOISE + `uniform float uTime, uI, uReach; uniform vec3 uColor; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        float ndv = abs(dot(normalize(vN), normalize(vV))); float edge = 1.0 - ndv;
        float body = 0.3 * pow(ndv, 1.5) + 0.9 * pow(edge, 2.0);
        float ang = vUv.x * 6.2831853; vec2 ring = vec2(cos(ang), sin(ang));
        float n = fbm3(vec3(ring * 1.8, vUv.y * 8.0 - uTime * 2.2));
        float fine = vnoise(vec3(ring * 6.0, vUv.y * 50.0 - uTime * 9.0));
        float streaks = pow(vnoise(vec3(ring * 9.0, vUv.y * 1.5 - uTime * 0.6)), 3.0);
        float bands = 0.72 + 0.28 * sin(vUv.y * 70.0 - uTime * 10.0 + n * 6.0);
        float reach = smoothstep(1.0 - uReach - 0.08, 1.0 - uReach + 0.01, vUv.y);
        float a = body * (0.3 + 1.1 * n + 0.35 * fine + 1.4 * streaks) * bands * uI * reach * smoothstep(0.0, 0.05, vUv.y) * 0.6;
        gl_FragColor = vec4(uColor * a + vec3(a * a * 0.18), a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  return {
    mesh, mat,
    set(target, source) { d.subVectors(source, target); const L = d.length(); mesh.position.copy(target); mesh.quaternion.setFromUnitVectors(up, d.divideScalar(L || 1)); mesh.scale.set(1, L, 1); },
    update(t) { mat.uniforms.uTime.value = t; },
  };
}

// ---------------------------------------------------------------- cockpit interior (looks toward -Z)
function drawScreen(g, kind, t, glitch) {
  const W = g.canvas.width, H = g.canvas.height;
  if (glitch > 0 && Math.random() < glitch) {
    g.fillStyle = Math.random() < 0.5 ? '#1c0204' : '#020306'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(${180 + Math.random() * 75 | 0},${Math.random() * 70 | 0},${Math.random() * 50 | 0},${Math.random().toFixed(2)})`; g.fillRect(0, Math.random() * H, W, 2 + Math.random() * 14); }
    g.fillStyle = '#ff3a2a'; g.font = 'bold 22px monospace';
    g.fillText(['POWER FAILURE', 'MAIN BUS OFFLINE', 'REACTOR SCRAM', 'NO CARRIER', 'ERR 0x0000', 'HULL CONTACT'][Math.random() * 6 | 0], 12 + Math.random() * 20, 40 + Math.random() * 80);
    return;
  }
  g.fillStyle = '#020a12'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(95,216,255,0.15)'; g.lineWidth = 1;
  for (let x = 0; x < W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  g.strokeStyle = kind % 2 ? '#7dff9a' : '#5fd8ff'; g.lineWidth = 2; g.beginPath();
  for (let x = 0; x <= W; x += 4) { const y = H * 0.62 + Math.sin(x * 0.07 + t * 4 + kind) * 18 * Math.sin(t * 0.7 + x * 0.013); if (x) g.lineTo(x, y); else g.moveTo(x, y); }
  g.stroke();
  g.fillStyle = '#9fd8ff'; g.font = '18px monospace';
  g.fillText(['LANTERN 1.42 GHz', 'HULL 100%', 'NAV LOCK', 'REACTOR 98%'][kind % 4], 12, 26);
  g.fillText('T+' + (t * 13.7 + kind * 100).toFixed(1), 12, 50);
}

export function makeCockpit() {
  const group = new THREE.Group(); group.name = 'cockpit';
  const wall = new THREE.MeshStandardMaterial({ color: 0x353c45, roughness: 0.8, metalness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15191e, roughness: 0.85, metalness: 0.25 });
  const box = (w, h, d, x, y, z, m = wall) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); group.add(b); return b; };
  box(3.4, 0.1, 3.8, 0, -0.95, 0); box(3.4, 0.1, 3.8, 0, 1.35, 0);
  box(0.1, 2.3, 3.8, -1.7, 0.2, 0); box(0.1, 2.3, 3.8, 1.7, 0.2, 0); box(3.4, 2.3, 0.1, 0, 0.2, 1.9);
  box(3.4, 0.4, 0.2, 0, 1.15, -1.9); box(3.4, 0.55, 0.2, 0, -0.7, -1.9);
  box(0.1, 1.5, 0.12, -0.6, 0.2, -1.9, dark); box(0.1, 1.5, 0.12, 0.6, 0.2, -1.9, dark);
  box(0.3, 2.3, 0.2, -1.55, 0.2, -1.9); box(0.3, 2.3, 0.2, 1.55, 0.2, -1.9);
  box(3.1, 0.22, 0.9, 0, -0.42, -1.35, dark).rotation.x = 0.4;
  box(2.6, 0.12, 0.7, 0, 1.18, -1.1, dark).rotation.x = -0.3;
  for (const x of [-0.7, 0.7]) { box(0.62, 0.12, 0.62, x, -0.58, 0.35, dark); box(0.62, 0.95, 0.12, x, -0.05, 0.68, dark); box(0.34, 0.3, 0.1, x, 0.6, 0.7, dark); }
  // buttons
  const btnCols = [0x5fd8ff, 0xffb347, 0x7dff9a, 0xff4040];
  const btnMats = btnCols.map((c) => new THREE.MeshBasicMaterial({ color: c }));
  const btnGeo = new THREE.BoxGeometry(0.05, 0.02, 0.05);
  for (let i = 0; i < 28; i++) { const b = new THREE.Mesh(btnGeo, btnMats[i % 4]); b.position.set(-1.1 + (i % 14) * 0.17, 1.1 - (i / 14 | 0) * 0.05, -0.95 - (i / 14 | 0) * 0.12); group.add(b); }
  const screens = [];
  for (let i = 0; i < 4; i++) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 144;
    const g = c.getContext('2d'); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    drawScreen(g, i, 0, 0);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.34), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    m.position.set(-1.05 + i * 0.7, -0.2, -1.42); m.rotation.x = -0.75; group.add(m);
    screens.push({ g, tex, kind: i, mesh: m });
  }
  const alarm = new THREE.PointLight(0xff1a10, 0, 9, 0); alarm.position.set(0, 1.0, 0.2); group.add(alarm);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x330000 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), bulbMat); bulb.position.set(0, 1.25, 0.4); group.add(bulb);
  const fill = new THREE.PointLight(0x6fa8ff, 1.2, 7, 0); fill.position.set(0, 0.1, -0.9); group.add(fill);
  let t = 0, acc = 0, glitch = 0, alarmOn = false;
  return {
    group,
    setGlitch(v) { glitch = v; }, setAlarm(on) { alarmOn = on; },
    setPower(p) { fill.intensity = 1.2 * p; for (const s of screens) s.mesh.visible = p > 0.05 || Math.random() < 0.3; },
    update(dt) {
      t += dt; acc += dt;
      const a = alarmOn ? Math.max(0, Math.sin(t * 7)) : 0;
      alarm.intensity = a * 3.2; bulbMat.color.setRGB(0.25 + a * 0.75, 0.02, 0.0);
      if (acc > 0.08) { acc = 0; for (const s of screens) { drawScreen(s.g, s.kind, t, glitch); s.tex.needsUpdate = true; } }
    },
  };
}

// ---------------------------------------------------------------- Kestrel rocket (up = +Y)
export function makeRocket() {
  const group = new THREE.Group(); group.name = 'kestrel';
  const white = new THREE.MeshStandardMaterial({ color: 0xc9ccc4, roughness: 0.55, metalness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23272b, roughness: 0.7, metalness: 0.5 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x8a4b25, roughness: 0.8, metalness: 0.3 });
  const add = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; group.add(o); return o; };
  add(new THREE.CylinderGeometry(1.4, 1.6, 13, 18), white, 6.5);
  add(new THREE.CylinderGeometry(1.42, 1.42, 1.0, 18), rust, 9.5);
  add(new THREE.CylinderGeometry(1.62, 1.62, 0.8, 18), dark, 2.0);
  add(new THREE.ConeGeometry(1.4, 4.5, 18), white, 15.25);
  add(new THREE.CylinderGeometry(0.7, 1.25, 1.6, 14, 1, true), dark, -0.7).material.side = THREE.DoubleSide;
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.2, 2.0), dark);
    const a = i * Math.PI / 2 + Math.PI / 4; f.position.set(Math.sin(a) * 1.9, 1.6, Math.cos(a) * 1.9); f.rotation.y = a; group.add(f);
  }
  const flameMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uI: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `uniform float uTime, uI; varying vec2 vUv;
      void main(){ float n = vnoise(vec3(vUv.x * 10.0, vUv.y * 6.0 + uTime * 14.0, uTime));
        float core = pow(vUv.y, 2.2); vec3 c = mix(vec3(1.0, 0.35, 0.08), vec3(1.0, 0.95, 0.8), core);
        float a = core * (0.55 + 0.6 * n) * uI; gl_FragColor = vec4(c * a * 2.0, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(1.1, 12, 16, 1, true).rotateX(Math.PI).translate(0, -7.2, 0), flameMat);
  group.add(flame);
  const light = new THREE.PointLight(0xff9a40, 0, 90, 0); light.position.y = -4; group.add(light); // cutoff: no orange ground from orbit
  let t = 0, thrust = 0;
  return {
    group, flame,
    setThrust(v) { thrust = v; },
    update(dt) {
      t += dt; flameMat.uniforms.uTime.value = t;
      const fl = thrust * (0.85 + Math.random() * 0.3);
      flameMat.uniforms.uI.value = fl; flame.scale.set(1, 0.6 + 0.6 * fl, 1); light.intensity = fl * 4;
    },
  };
}

// ---------------------------------------------------------------- the Ark (alien warp-ship)
export function makeArk() {
  const group = new THREE.Group(); group.name = 'ark';
  const m = new THREE.MeshStandardMaterial({ color: 0x0d1210, roughness: 0.55, metalness: 0.75, emissive: 0x0a2a14, emissiveIntensity: 0 });
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), m); hull.scale.set(240, 55, 560); group.add(hull);
  for (let i = 0; i < 11; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(14, 50 + Math.random() * 70, 40 + Math.random() * 40), m);
    const z = -450 + i * 90; s.position.set(0, 40 * Math.sqrt(Math.max(0, 1 - (z / 560) ** 2)) + 10, z); group.add(s);
  }
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(260, 10, 180), m); w.position.set(sx * 300, -5, 120); w.rotation.z = sx * -0.12; w.rotation.y = sx * 0.3; group.add(w);
  }
  const glow = new THREE.MeshBasicMaterial({ color: 0x5dff8a, transparent: true, opacity: 0 });
  for (let i = 0; i < 14; i++) {
    const z = -500 + i * 75, r = Math.sqrt(Math.max(0, 1 - (z / 560) ** 2));
    for (const sx of [-1, 1]) { const s = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 34), glow); s.position.set(sx * 200 * r, -38 * r, z); group.add(s); }
  }
  const hangar = new THREE.Mesh(new THREE.CircleGeometry(60, 40), new THREE.MeshBasicMaterial({ color: 0x8dffb0, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  hangar.rotation.x = Math.PI / 2; hangar.position.y = -56; group.add(hangar);
  const light = new THREE.PointLight(0x5dff8a, 0, 650, 0); light.position.y = -120; group.add(light);
  return {
    group,
    setLights(v) { glow.opacity = v; hangar.material.opacity = v * 0.9; light.intensity = v * 2.5; m.emissiveIntensity = v * 0.6; },
    hangarWorld(out) { return hangar.getWorldPosition(out); },
  };
}

// ---------------------------------------------------------------- warp tunnel (camera looks down -Z)
export function makeWarpTunnel() {
  const geo = new THREE.CylinderGeometry(9, 9, 700, 64, 1, true).rotateX(Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSpeed: { value: 3 }, uColor: { value: new THREE.Color(0xff2040) }, uFade: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime, uSpeed, uFade; uniform vec3 uColor; varying vec2 vUv;
      float h1(float x){ return fract(sin(x * 12.9898) * 43758.5453); }
      void main(){
        float a = vUv.x * 90.0; float lane = floor(a); float h = h1(lane);
        float seg = fract(vUv.y * (5.0 + h * 9.0) + uTime * uSpeed * (0.6 + h));
        float streak = smoothstep(0.0, 0.08, seg) * smoothstep(0.7, 0.1, seg);
        float across = 1.0 - abs(fract(a) - 0.5) * 2.0;
        float b = streak * pow(across, 2.0) * (0.25 + 0.75 * h) * step(0.35, h);
        float far = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
        vec3 c = uColor * (0.12 + b * 2.4) + vec3(b * b * 0.6);
        gl_FragColor = vec4(c * far * uFade, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  return { mesh, mat, update(t) { mat.uniforms.uTime.value = t; } };
}

// ---------------------------------------------------------------- the eye in the dark
export function makeEye(w = 1100) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uOpen: { value: 0 }, uTime: { value: 0 }, uLook: { value: new THREE.Vector2(0.06, 0.02) }, uPupil: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `uniform float uOpen, uTime, uPupil; uniform vec2 uLook; varying vec2 vUv;
      void main(){
        vec2 p = (vUv - 0.5) * vec2(2.0, 1.2);
        float lid = uOpen * 0.5 * pow(max(1.0 - p.x * p.x, 0.0), 0.85);
        float d = abs(p.y) - lid;
        float inside = smoothstep(0.012, -0.012, d) * step(0.001, uOpen);
        vec2 ip = p - uLook; float r = length(ip); float ang = atan(ip.y, ip.x);
        float fib = vnoise(vec3(ang * 9.0, r * 14.0, uTime * 0.15)) * 0.6 + vnoise(vec3(ang * 30.0, r * 40.0, 1.0)) * 0.4;
        vec3 irisC = mix(vec3(0.42, 0.06, 0.75), vec3(1.0, 0.78, 0.32), smoothstep(0.34, 0.07, r));
        irisC *= 0.45 + 0.9 * fib;
        float iris = smoothstep(0.35, 0.33, r);
        float pr = length(ip * vec2(1.0 / (0.045 * uPupil), 1.0 / 0.27));
        float pupil = smoothstep(1.0, 0.86, pr);
        vec3 sclera = vec3(0.05, 0.015, 0.07) + vec3(0.22, 0.03, 0.12) * fbm3(vec3(p * 9.0, uTime * 0.05));
        sclera += vec3(0.4, 0.05, 0.1) * smoothstep(0.62, 0.7, vnoise(vec3(p * 30.0, 2.0))) * 0.4;
        vec3 col = mix(sclera, irisC, iris);
        col = mix(col, vec3(0.0), pupil);
        col += vec3(1.0, 0.9, 1.0) * smoothstep(0.035, 0.0, length(ip - vec2(-0.1, 0.11))) * 0.8;
        col *= 0.25 + 0.75 * smoothstep(0.0, -0.1, d);
        float rim = smoothstep(0.05, 0.0, abs(d)) * uOpen;
        float edgeFade = smoothstep(1.0, 0.82, abs(p.x));
        vec3 outC = col * inside + vec3(0.55, 0.18, 0.95) * rim * 0.5;
        float alpha = max(inside, rim * 0.6) * edgeFade;
        gl_FragColor = vec4(outC, alpha);
      }`,
    transparent: true, depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.6), mat);
  return { mesh, mat, update(t) { mat.uniforms.uTime.value = t; } };
}

// ---------------------------------------------------------------- Earth
export function makeEarth(R = 1000) {
  const sun = new THREE.Vector3(0.62, 0.32, -0.72).normalize();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: sun }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vW; varying vec3 vO;
      void main(){ vO = normal; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + `uniform vec3 uSun; uniform float uTime; varying vec3 vN; varying vec3 vW; varying vec3 vO;
      void main(){
        vec3 p = normalize(vO); vec3 N = normalize(vN); vec3 L = normalize(uSun); vec3 V = normalize(cameraPosition - vW);
        float h = fbm(p * 2.3 + 3.1);
        float land = smoothstep(0.53, 0.56, h);
        float lat = abs(p.y);
        vec3 ocean = mix(vec3(0.005, 0.03, 0.11), vec3(0.02, 0.11, 0.27), smoothstep(0.3, 0.53, h));
        vec3 landC = mix(vec3(0.09, 0.2, 0.05), vec3(0.45, 0.35, 0.2), smoothstep(0.57, 0.72, h));
        landC = mix(landC, vec3(0.85, 0.88, 0.9), smoothstep(0.78, 0.9, lat));
        vec3 surf = mix(ocean, landC, land);
        float cl = smoothstep(0.5, 0.78, fbm(p * 4.2 + vec3(uTime * 0.004, 0.0, uTime * 0.002)));
        float ndl = dot(N, L);
        float day = smoothstep(-0.1, 0.25, ndl);
        vec3 col = surf * (0.03 + 1.25 * max(ndl, 0.0));
        col = mix(col, vec3(1.0) * (0.02 + 1.05 * max(ndl, 0.0)), cl * 0.92);
        vec3 H = normalize(V + L);
        col += vec3(1.0, 0.82, 0.6) * pow(max(dot(N, H), 0.0), 70.0) * (1.0 - land) * (1.0 - cl) * day * 0.9;
        float city = land * (1.0 - cl) * smoothstep(0.62, 0.85, vnoise(p * 70.0)) * smoothstep(0.08, -0.25, ndl);
        col += vec3(1.0, 0.68, 0.32) * city * 0.75;
        col += vec3(1.0, 0.4, 0.12) * smoothstep(0.18, 0.0, abs(ndl)) * 0.1;
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        col += vec3(0.3, 0.58, 1.0) * fres * (0.08 + 0.9 * day);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 128, 80), mat);
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: sun } },
    vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uSun; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 V = normalize(cameraPosition - vW); float f = dot(normalize(vN), V);
        float g = smoothstep(0.0, -0.3, f) * smoothstep(-0.55, -0.25, f);
        float s = 0.25 + 0.75 * smoothstep(-0.4, 0.5, dot(normalize(vN), normalize(uSun)));
        vec3 c = mix(vec3(0.25, 0.55, 1.0), vec3(1.0, 0.6, 0.35), smoothstep(0.25, -0.1, dot(normalize(vN), normalize(uSun))) * 0.5);
        float a = g * s * 1.4; gl_FragColor = vec4(c * a, a); }`,
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.045, 96, 64), atmoMat);
  const group = new THREE.Group(); group.add(mesh, atmo);
  return { group, mat, sun, update(t) { mat.uniforms.uTime.value = t; mesh.rotation.y = t * 0.004; } };
}

// ---------------------------------------------------------------- simple dark planet (menu / Vesper-from-orbit)
export function makeDarkPlanet(R = 2400, rim = 0x3fd0c8, base = 0x0b1214) {
  const sun = new THREE.Vector3(-0.3, 0.6, -0.75).normalize();
  const scat = { value: 0 }; // forward-scattering strength (sunrise glow on the limb)
  const mat = new THREE.ShaderMaterial({
    uniforms: { uRim: { value: new THREE.Color(rim) }, uBase: { value: new THREE.Color(base) }, uSun: { value: sun }, uScat: scat },
    vertexShader: `varying vec3 vN; varying vec3 vW; varying vec3 vO; void main(){ vO = normal; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + `uniform vec3 uRim, uBase, uSun; uniform float uScat; varying vec3 vN; varying vec3 vW; varying vec3 vO;
      void main(){ vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW); vec3 L = normalize(uSun);
        float bands = fbm3(vec3(normalize(vO).y * 14.0, normalize(vO).x * 2.0, normalize(vO).z * 2.0));
        float sdl = dot(N, L); float ndl = max(sdl, 0.0);
        vec3 c = uBase * (0.5 + bands) + uBase * 3.0 * ndl * bands;
        float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
        float fwd = pow(max(dot(-V, L), 0.0), 18.0);
        c += uRim * fres * (0.25 + 0.9 * ndl + 0.9 * uScat * fwd);
        c += mix(uRim, vec3(1.0, 0.7, 0.45), 0.5) * smoothstep(0.18, 0.0, abs(sdl)) * fres * 0.35 * uScat;
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), mat);
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: { uRim: { value: new THREE.Color(rim) }, uSun: { value: sun }, uScat: scat },
    vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uRim, uSun; uniform float uScat; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 V = normalize(cameraPosition - vW); vec3 N = normalize(vN); vec3 L = normalize(uSun); float f = dot(N, V);
        float g = smoothstep(0.0, -0.22, f) * smoothstep(-0.5, -0.2, f);
        float thin = pow(g, 7.0);
        float day = 0.45 + 0.55 * smoothstep(-0.4, 0.4, dot(N, L));
        float fwd = pow(max(dot(-V, L), 0.0), 16.0) * uScat;
        vec3 col = uRim * (g * 0.75 + thin * 1.3) * day + mix(uRim, vec3(1.0, 0.86, 0.62), 0.65) * (thin * 3.0 + g * 0.3) * fwd;
        gl_FragColor = vec4(col, 1.0); }`,
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.03, 96, 64), atmoMat);
  const group = new THREE.Group(); group.add(mesh, atmo);
  return { group, sun, setScatter(v) { scat.value = v; } };
}

// ---------------------------------------------------------------- nebula sky (fbm evaluated per VERTEX: costs ~nothing per pixel)
export function makeNebula(opts = {}) {
  const R = opts.radius ?? 2800;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uA: { value: new THREE.Color(opts.colorA ?? 0x1d4f7a) }, uB: { value: new THREE.Color(opts.colorB ?? 0x56206e) }, uC: { value: new THREE.Color(opts.colorC ?? 0x16706a) },
      uI: { value: opts.intensity ?? 1 }, uVoid: { value: (opts.voidDir || new THREE.Vector3(0.22, 0.14, -1)).clone().normalize() }, uVoidR: { value: opts.voidAngle ?? 0.3 },
      uBand: { value: (opts.bandDir || new THREE.Vector3(0.35, 0.9, 0.25)).clone().normalize() },
    },
    vertexShader: NOISE + `uniform vec3 uA, uB, uC, uVoid, uBand; uniform float uI, uVoidR; varying vec3 vCol; varying vec3 vDir;
      void main(){
        vec3 p = normalize(position); vDir = p;
        float band = exp(-pow(dot(p, uBand) * 2.6, 2.0));
        vec3 q = p * 2.0;
        vec3 w = vec3(fbm3(q + 1.7), fbm3(q + 9.2), fbm3(q + 4.4));
        float n = fbm(q * 1.2 + w * 1.8);
        float lanes = fbm3(p * 4.5 + w * 1.5);
        float dens = smoothstep(0.36, 0.7, n) * (0.3 + 0.95 * band);
        vec3 col = mix(uA, uB, smoothstep(0.32, 0.6, w.x));
        col = mix(col, uC, smoothstep(0.42, 0.66, w.z) * 0.75);
        col *= dens;
        col += vec3(0.7, 0.78, 1.0) * band * smoothstep(0.35, 0.75, n) * 0.05;
        col *= 1.0 - smoothstep(0.42, 0.62, lanes) * 0.8;
        float vd = acos(clamp(dot(p, uVoid), -1.0, 1.0));
        col *= 0.15 + 0.85 * smoothstep(uVoidR * 0.6, uVoidR * 1.2, vd);
        col += mix(uB, uC, 0.5) * 0.45 * exp(-pow((vd - uVoidR * 1.15) / (uVoidR * 0.22), 2.0)) * (0.4 + n);
        vCol = col * uI;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: NOISE + `varying vec3 vCol; varying vec3 vDir;
      void main(){ float g = vnoise(vDir * 70.0); vec3 c = vCol * (0.8 + 0.4 * g);
        c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        gl_FragColor = vec4(max(c, 0.0), 1.0); }`,
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 200, 110), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -20;
  return { mesh, mat, update(cam) { if (cam) mesh.position.copy(cam.position); } };
}

// ---------------------------------------------------------------- lens flare (screen-space ghosts + anamorphic streak)
function streakTexture() {
  const W = 256, H = 32, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W * 2 - 1, v = (y + 0.5) / H * 2 - 1;
    const a = Math.pow(Math.max(0, 1 - Math.abs(u)), 2.2) * Math.exp(-v * v * 22);
    const i = (y * W + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function ringTexture() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,0.05)'); gr.addColorStop(0.72, 'rgba(255,255,255,0.12)'); gr.addColorStop(0.86, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function makeFlare(opts = {}) {
  const group = new THREE.Group(); group.name = 'flare';
  const col = new THREE.Color(opts.color ?? 0xffe0b0);
  const glow = glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.25)', 128), streakT = streakTexture(), ringT = ringTexture();
  const mk = (map, c, op) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: c, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: op, fog: false }));
    s.renderOrder = 60; s.frustumCulled = false; group.add(s); s.userData.op = op; return s;
  };
  const core = mk(glow, col.clone().multiplyScalar(2.4), 1.0), halo = mk(glow, col.clone().multiplyScalar(0.6), 0.6);
  const streak = mk(streakT, new THREE.Color(opts.streak ?? 0x86c4ff).multiplyScalar(1.8), 0.9), streak2 = mk(streakT, col.clone().multiplyScalar(1.5), 0.7);
  const ghosts = [[0.55, 0.05, 0x7fffd0, glow], [0.2, 0.025, 0xffa070, glow], [-0.35, 0.07, 0x6aa8ff, ringT], [-0.7, 0.035, 0xc89aff, glow], [-1.1, 0.12, 0x80e0ff, ringT]]
    .map(([k, s, c, m]) => ({ k, s, sp: mk(m, new THREE.Color(c), 0.16) }));
  const size = opts.size ?? 1, v = new THREE.Vector3(), D = 10;
  const place = (sp, nx, ny, cam, tanX, tanY) => { sp.position.set(nx * tanX * D, ny * tanY * D, -D).applyMatrix4(cam.matrixWorld); };
  return {
    group,
    // worldPos: the light; intensity 0..n (caller folds in occlusion). Call AFTER the camera has been placed this frame.
    update(cam, worldPos, intensity = 1, time = 0) {
      if (!cam) return;
      cam.updateMatrixWorld();
      const tanY = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), tanX = tanY * (cam.aspect || 1.7);
      v.copy(worldPos).applyMatrix4(cam.matrixWorldInverse); // camera space: independent of near/far
      const front = v.z < -0.01; const iz = front ? 1 / -v.z : 0; v.set(v.x * iz / tanX, v.y * iz / tanY, 0);
      const onScreen = front && Math.abs(v.x) < 1.4 && Math.abs(v.y) < 1.4;
      const edge = 1 - Math.min(1, Math.max(0, Math.max(Math.abs(v.x), Math.abs(v.y)) - 0.9) / 0.5);
      const I = onScreen ? Math.max(0, intensity) * edge : 0;
      group.visible = I > 0.002;
      if (!group.visible) return;
      const H = 2 * tanY * D, flick = 0.94 + 0.06 * Math.sin(time * 13.7) * Math.sin(time * 5.3);
      place(core, v.x, v.y, cam, tanX, tanY); core.scale.setScalar(H * 0.2 * size * (0.6 + 0.4 * Math.min(1, I))); core.material.opacity = Math.min(1, I) * flick;
      place(halo, v.x, v.y, cam, tanX, tanY); halo.scale.setScalar(H * 0.55 * size); halo.material.opacity = halo.userData.op * Math.min(1, I);
      place(streak, v.x, v.y, cam, tanX, tanY); streak.scale.set(H * 2.6 * size * (0.7 + 0.3 * Math.min(1, I)), H * 0.035 * size, 1); streak.material.opacity = streak.userData.op * Math.min(1.2, I) * flick;
      place(streak2, v.x, v.y, cam, tanX, tanY); streak2.scale.set(H * 0.9 * size, H * 0.012 * size, 1); streak2.material.opacity = streak2.userData.op * Math.min(1, I);
      const centered = 1 - Math.min(1, Math.hypot(v.x, v.y) / 1.6);
      for (const g of ghosts) { place(g.sp, v.x * g.k, v.y * g.k, cam, tanX, tanY); g.sp.scale.setScalar(H * g.s * 2 * size); g.sp.material.opacity = g.sp.userData.op * Math.min(1, I) * (0.35 + 0.65 * centered); }
    },
  };
}

// ---------------------------------------------------------------- drifting dust motes around the camera (wraps in a box)
export function makeDust(opts = {}) {
  const N = opts.count ?? 260, B = opts.box ?? 120;
  const pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * B; pos[i * 3 + 1] = (Math.random() - 0.5) * B; pos[i * 3 + 2] = (Math.random() - 0.5) * B; seed[i] = Math.random(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uBox: { value: B }, uPix: { value: pixRatio() }, uColor: { value: new THREE.Color(opts.color ?? 0x9fc8d8) }, uOpacity: { value: opts.opacity ?? 0.5 } },
    vertexShader: `attribute float aSeed; uniform float uTime, uBox, uPix; uniform vec3 uCam; varying float vA;
      void main(){
        vec3 drift = vec3(sin(aSeed * 40.0 + uTime * 0.05), cos(aSeed * 23.0 + uTime * 0.04) * 0.6 - 0.3, sin(aSeed * 17.0 + uTime * 0.03)) * uTime * 0.6;
        vec3 p = mod(position + drift - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float d = -mv.z; vA = smoothstep(2.0, 8.0, d) * smoothstep(uBox * 0.5, uBox * 0.25, d) * (0.4 + 0.6 * fract(aSeed * 7.3));
        gl_PointSize = clamp((1.2 + aSeed * 2.2) * uPix * 30.0 / max(d, 1.0), 1.0, 6.0);
      }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vA;
      void main(){ vec2 d = gl_PointCoord - 0.5; float a = exp(-dot(d, d) * 14.0) * vA * uOpacity; if (a < 0.003) discard; gl_FragColor = vec4(uColor * a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false;
  return { points, mat, update(cam, t) { mat.uniforms.uTime.value = t; if (cam) mat.uniforms.uCam.value.copy(cam.position); } };
}

// ---------------------------------------------------------------- soft particle layer
export function makeCloudLayer({ count = 350, spread = 1400, y = 150, thick = 30, size = 110, color = 0x8fa84a, opacity = 0.5, map }) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * spread; pos[i * 3 + 1] = y + (Math.random() - 0.5) * thick; pos[i * 3 + 2] = (Math.random() - 0.5) * spread;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map, size, sizeAttenuation: true, color, transparent: true, opacity, depthWrite: false });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  return pts;
}

// ================================================================ v2 props (t_hive / t_station / t_mirror / t_home / t_heart)
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- wet flesh (self-lit "headlamp" shading; walls, heart, vessels)
// opts: base, vein (colors), scale (noise units per world unit), disp (vertex wobble), rib (+out/-in along local Z), ribFreq, fog, fogColor, headlight
export function fleshMaterial(opts = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uPulse: { value: 0 }, uOff: { value: 0 },
      uBase: { value: new THREE.Color(opts.base ?? 0x3a0a0e) }, uVein: { value: new THREE.Color(opts.vein ?? 0xff3030) },
      uScale: { value: opts.scale ?? 0.05 }, uDisp: { value: opts.disp ?? 0 }, uRib: { value: opts.rib ?? 0 }, uRibF: { value: opts.ribFreq ?? 0.2 },
      uFog: { value: opts.fog ?? 0.004 }, uFogC: { value: new THREE.Color(opts.fogColor ?? 0x000000) }, uHead: { value: opts.headlight ?? 1 },
      uKey: { value: (opts.key || new THREE.Vector3(0, 0, 0)).clone() }, // optional world-space key light (direction * strength)
    },
    vertexShader: NOISE + `uniform float uTime, uScale, uDisp, uRib, uRibF, uOff; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){
        vec3 p = position + vec3(0.0, 0.0, uOff);
        vec3 q = p * uScale;
        float d = (fbm3(q * 0.6 + vec3(0.0, uTime * 0.05, 0.0)) - 0.5) * uDisp;
        d += uRib * pow(abs(sin(p.z * uRibF)), 6.0);
        vec3 pos = position + normal * d;
        vP = q; vN = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(pos, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + `uniform float uTime, uPulse, uFog, uHead; uniform vec3 uBase, uVein, uFogC, uKey; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main(){
        vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
        float ndv = abs(dot(N, V));
        float n = fbm(vP);
        float m = fbm3(vP * 3.0 + 7.0);
        float v1 = smoothstep(0.045, 0.0, abs(vnoise(vP * 1.7 + vec3(3.1)) - 0.5));
        float v2 = smoothstep(0.03, 0.0, abs(vnoise(vP * 4.3 + vec3(9.7)) - 0.5));
        float flow = 0.5 + 0.5 * sin(uTime * 2.0 - vP.z * 3.0 + n * 6.0);
        vec3 col = uBase * (0.3 + 1.2 * n) * (0.35 + 0.65 * m);
        col *= mix(1.0, 0.2 + 0.8 * ndv, uHead);
        float kl = length(uKey); if (kl > 0.0) col += uBase * (0.4 + 0.8 * n) * max(dot(N, uKey / kl), 0.0) * kl;
        col += uBase * 1.4 * uPulse * (0.4 + n);
        col += uVein * (v1 * (0.5 + 0.8 * flow) + v2 * 0.35) * (0.3 + 1.4 * uPulse);
        col += uVein * 0.18 * pow(1.0 - ndv, 3.0) * (0.5 + uPulse);
        col += vec3(1.0, 0.85, 0.8) * pow(ndv, 18.0) * smoothstep(0.45, 0.7, m) * 0.3 * uHead;
        col = mix(uFogC, col, exp(-length(cameraPosition - vW) * uFog));
        gl_FragColor = vec4(col, 1.0); }`,
  });
}

// ---------------------------------------------------------------- ribbed organic tunnel (camera inside, looking down -Z). update(t, off): off scrolls the walls (decrease = forward)
export function makeFleshTunnel(opts = {}) {
  const R = opts.radius ?? 9, L = opts.length ?? 420;
  const geo = new THREE.CylinderGeometry(R, R, L, 64, 300, true).rotateX(Math.PI / 2);
  const mat = fleshMaterial({ base: opts.base ?? 0x2a0c0c, vein: opts.vein ?? 0xff3a2a, scale: opts.scale ?? 0.16, disp: R * 0.7, rib: -R * 0.32, ribFreq: 0.2, fog: opts.fog ?? 0.025, fogColor: opts.fogColor ?? 0x000000, headlight: 1 });
  mat.side = THREE.BackSide;
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  return { mesh, mat, update(t, off) { mat.uniforms.uTime.value = t; if (off != null) mat.uniforms.uOff.value = off; } };
}

// ---------------------------------------------------------------- inside-out flesh sphere (heart chamber)
export function makeFleshCavern(R = 1500, opts = {}) {
  const mat = fleshMaterial({ base: opts.base ?? 0x40090c, vein: opts.vein ?? 0xff2a20, scale: 3 / 400, disp: R * 0.2, fog: opts.fog ?? 0.0011, fogColor: opts.fogColor ?? 0x060000, headlight: 0.55 });
  mat.side = THREE.BackSide;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), mat); mesh.frustumCulled = false;
  return { mesh, mat, update(t, pulse = 0) { mat.uniforms.uTime.value = t; mat.uniforms.uPulse.value = pulse; } };
}

// ---------------------------------------------------------------- the Harvester's heart (apex down). update(dt,t) -> true on each new beat
export function makeHeart(R = 90) {
  const group = new THREE.Group(); group.name = 'heart';
  const mat = fleshMaterial({ base: 0x8a1a1e, vein: 0xff4a32, scale: 2.2 / R, disp: R * 0.06, fog: 0.0007, fogColor: 0x070000, headlight: 0.85, key: new THREE.Vector3(0.35, 0.55, 0.75).multiplyScalar(1.1) });
  const geo = new THREE.SphereGeometry(R, 96, 64);
  { const p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).divideScalar(R);
      let { x, y, z } = v;
      const k = y < 0 ? 1 + y * 0.55 : 1 + 0.08 * y;
      x *= k; z *= k * 0.85; y *= 1.25;
      if (v.y > 0) y += 0.16 * v.y * Math.abs(Math.cos(Math.atan2(z, x)));
      if (v.y < 0) x -= v.y * v.y * 0.22;
      const lump = 1 + 0.05 * Math.sin(x * 7 + 1) * Math.sin(y * 5) * Math.sin(z * 6 + 2);
      p.setXYZ(i, x * lump * R, y * lump * R, z * lump * R);
    }
    geo.computeVertexNormals(); }
  const body = new THREE.Mesh(geo, mat); group.add(body);
  const defs = [[0.25, 0.1, 0.3, 1], [-0.3, 0.05, 0.27, -1], [0.05, -0.3, 0.2, 0.6], [-0.1, 0.35, 0.19, -0.4], [0.42, -0.2, 0.15, 1.6], [-0.45, -0.25, 0.14, -1.5]];
  for (const [ox, oz, rr, bend] of defs) {
    const pts = [new THREE.Vector3(ox * R, R * 0.9, oz * R), new THREE.Vector3(ox * R * 1.4 + bend * R * 0.4, R * 2.2, oz * R * 1.5), new THREE.Vector3(ox * R * 2.5 + bend * R * 1.2, R * 5, oz * R * 2.6), new THREE.Vector3(ox * R * 4 + bend * R * 1.6, R * 14, oz * R * 4)];
    body.add(new THREE.Mesh(taperTube(new THREE.CatmullRomCurve3(pts), 40, rr * R, 10, 0.35), mat));
  }
  let ph = 0.5, rate = 0.75, conv = 0;
  return {
    group, mat, body,
    set rate(v) { rate = v; }, get rate() { return rate; },
    convulse(v = 1) { conv = Math.max(conv, v); },
    update(dt, t) {
      const prev = ph; ph = (ph + dt * rate) % 1;
      const b0 = Math.exp(-Math.pow((ph - 0.04) / 0.05, 2)) + 0.65 * Math.exp(-Math.pow((ph - 0.24) / 0.05, 2));
      conv = Math.max(0, conv - dt * 0.7);
      const b = b0 + conv * (0.6 + 0.4 * Math.sin(t * 29));
      body.scale.set(1 + 0.05 * b, 1 + 0.035 * b, 1 + 0.05 * b);
      mat.uniforms.uPulse.value = Math.min(1.6, b); mat.uniforms.uTime.value = t;
      this.pulse = b;
      return ph < prev;
    },
    pulse: 0,
  };
}

// ---------------------------------------------------------------- black hole "the Maw": horizon + Keplerian accretion disk + lensed far-side halo
export function makeBlackHole(Rh = 240) {
  const group = new THREE.Group(); group.name = 'blackhole';
  const tilt = new THREE.Group(); group.add(tilt);
  const horizon = new THREE.Mesh(new THREE.SphereGeometry(Rh, 48, 32), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }));
  group.add(horizon);
  const diskMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uRh: { value: Rh }, uI: { value: 1 } },
    vertexShader: `varying vec3 vL; varying vec3 vW; varying vec3 vT;
      void main(){ vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        vT = normalize(mat3(modelMatrix) * vec3(-position.z, 0.0, position.x));
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: NOISE + `uniform float uTime, uRh, uI; varying vec3 vL; varying vec3 vW; varying vec3 vT;
      void main(){
        float r = length(vL.xz) / uRh;
        float a = atan(vL.z, vL.x) + uTime * 0.9 / pow(r, 1.5);
        vec2 cs = vec2(cos(a), sin(a));
        float n = fbm(vec3(cs * 1.2, r * 9.0));
        float n2 = vnoise(vec3(cs * 3.0, r * 26.0));
        float inner = smoothstep(1.5, 1.95, r), outer = 1.0 - smoothstep(3.4, 6.0, r);
        float temp = pow(1.95 / max(r, 1.95), 1.6);
        float dens = 0.3 + 1.0 * n + 0.5 * n2;
        vec3 V = normalize(cameraPosition - vW);
        float dop = 1.0 + 0.5 * dot(normalize(vT), V);
        float I = inner * outer * temp * dens * dop * dop * uI;
        vec3 col = mix(vec3(0.6, 0.1, 0.03), vec3(1.0, 0.5, 0.16), smoothstep(0.12, 0.5, temp));
        col = mix(col, vec3(1.0, 0.92, 0.78), smoothstep(0.55, 1.0, temp));
        gl_FragColor = vec4(col * I * 2.2, clamp(I, 0.0, 1.0)); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const disk = new THREE.Mesh(new THREE.RingGeometry(Rh * 1.45, Rh * 6.2, 256, 8).rotateX(-Math.PI / 2), diskMat);
  disk.frustumCulled = false; tilt.add(disk);
  const haloMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uI: { value: 1 }, uUp: { value: new THREE.Vector2(0, 1) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `uniform float uTime, uI; uniform vec2 uUp; varying vec2 vUv;
      void main(){
        vec2 p0 = (vUv - 0.5) * 8.0; vec2 p = vec2(dot(p0, vec2(uUp.y, -uUp.x)), dot(p0, uUp));
        float d = length(p); float ang = atan(p.y, p.x);
        float ring = exp(-pow((d - 1.05) / 0.03, 2.0)) * 1.05;
        float a = ang + uTime * 0.22;
        float n = fbm3(vec3(cos(a) * 1.6, sin(a) * 1.6, d * 7.0 - uTime * 0.15));
        float band = smoothstep(1.07, 1.16, d) * (1.0 - smoothstep(1.2, 2.3, d));
        float vert = 0.25 + 0.75 * pow(abs(p.y) / max(d, 0.001), 1.3);
        float glow = exp(-(d - 1.0) * 1.3) * step(1.0, d) * 0.12;
        float I = (ring + band * (0.35 + 1.0 * n) * vert + glow) * uI * (0.85 + 0.25 * sign(p.y));
        vec3 col = mix(vec3(1.0, 0.45, 0.15), vec3(1.0, 0.93, 0.8), clamp(ring, 0.0, 1.0));
        gl_FragColor = vec4(col * I, clamp(I, 0.0, 1.0)); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(Rh * 8, Rh * 8), haloMat); halo.frustumCulled = false; group.add(halo);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,170,90,0.9)', 'rgba(255,110,40,0.25)'), color: 0xffa060, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.35, fog: false }));
  glow.scale.setScalar(Rh * 16); group.add(glow);
  const n = new THREE.Vector3(), q = new THREE.Quaternion();
  return {
    group, tilt, disk, diskMat, haloMat,
    setIntensity(v) { diskMat.uniforms.uI.value = v; haloMat.uniforms.uI.value = v; glow.material.opacity = 0.35 * v; },
    update(cam, t) {
      diskMat.uniforms.uTime.value = t; haloMat.uniforms.uTime.value = t;
      if (!cam) return;
      group.updateMatrixWorld();
      group.getWorldQuaternion(q).invert(); halo.quaternion.copy(q).multiply(cam.quaternion);
      n.set(0, 1, 0).applyQuaternion(tilt.getWorldQuaternion(q)).applyQuaternion(q.copy(cam.quaternion).invert());
      const l = Math.hypot(n.x, n.y) || 1; haloMat.uniforms.uUp.value.set(n.x / l, n.y / l);
    },
  };
}

// ---------------------------------------------------------------- TETHYS station (ring in XY, spine along Z; hangar at -Z)
export function makeRingStation() {
  const group = new THREE.Group(); group.name = 'tethys';
  const rnd = mulberry(42);
  const hull = new THREE.MeshStandardMaterial({ color: 0x9aa3ac, roughness: 0.6, metalness: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23282e, roughness: 0.8, metalness: 0.4 });
  const frost = new THREE.MeshStandardMaterial({ color: 0xcfdbe6, roughness: 0.95, metalness: 0.05 });
  const panel = new THREE.MeshStandardMaterial({ color: 0x0d1a33, roughness: 0.35, metalness: 0.8, emissive: 0x050a18 });
  const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 64);
  for (const y of [14, 26, 38, 50]) for (let x = 2; x < 1024; x += 9) {
    const r = rnd(); if (r < 0.7) continue;
    g.fillStyle = r < 0.93 ? `rgb(${200 + rnd() * 55 | 0},${20 + rnd() * 30 | 0},${10 + rnd() * 20 | 0})` : 'rgb(190,215,235)'; g.fillRect(x, y, 6, 5);
  }
  const winTex = new THREE.CanvasTexture(c); winTex.colorSpace = THREE.SRGBColorSpace; winTex.wrapS = THREE.RepeatWrapping;
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x8c949c, roughness: 0.5, metalness: 0.6, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.3 });
  const ring = new THREE.Group(); group.add(ring);
  const GAP = 0.42;
  ring.add(new THREE.Mesh(new THREE.TorusGeometry(60, 5.5, 16, 160, Math.PI * 2 - GAP), ringMat));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.6; const f = new THREE.Mesh(new THREE.TorusGeometry(60, 5.9, 8, 10, 0.12), frost); f.rotation.z = a; ring.add(f); }
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * 2 - GAP + rnd() * GAP, r = 60 + (rnd() - 0.5) * 16;
    const d = new THREE.Mesh(new THREE.BoxGeometry(1 + rnd() * 4, 1 + rnd() * 3, 1 + rnd() * 5), rnd() < 0.5 ? dark : frost);
    d.position.set(Math.cos(a) * r, Math.sin(a) * r, (rnd() - 0.5) * 14); d.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); ring.add(d);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.5;
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 50, 8), dark);
    sp.position.set(Math.cos(a) * 34, Math.sin(a) * 34, 0); sp.rotation.z = a - Math.PI / 2; ring.add(sp);
  }
  const zc = (rt, rb, h, s = 20) => new THREE.CylinderGeometry(rt, rb, h, s).rotateX(Math.PI / 2);
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); group.add(o); return o; };
  add(zc(10, 10, 26), hull, 0, 0, 0); add(zc(10.4, 10.4, 4), frost, 0, 0, 11);
  add(zc(3, 3, 110, 12), hull, 0, 0, -60);
  add(new THREE.BoxGeometry(18, 12, 22), hull, 0, 0, -120);
  const hangarMat = new THREE.MeshBasicMaterial({ color: 0x220303 });
  add(new THREE.PlaneGeometry(12, 7), hangarMat, 0, 0, -131.1).rotation.y = Math.PI;
  for (const s of [-1, 1]) { add(new THREE.BoxGeometry(48, 0.4, 14), panel, s * 37, 0, 2); add(new THREE.BoxGeometry(30, 0.5, 9), dark, 0, s * 18, 26); }
  add(zc(2, 6, 14, 12), dark, 0, 0, 22);
  const glowT = glowTexture('rgba(255,60,40,1)', 'rgba(255,30,20,0.4)');
  const beacons = [];
  for (const [x, y, z] of [[60, 0, 0], [-60, 0, 0], [0, 60, 0], [0, -60, 0], [9, 6, -131], [-9, 6, -131], [0, 0, 30]]) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: 0xff3020, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.position.set(x, y, z); s.scale.setScalar(9); (Math.abs(x) === 60 || Math.abs(y) === 60 ? ring : group).add(s); beacons.push(s);
  }
  const em = new THREE.PointLight(0xff2a1a, 0, 320, 1); em.position.set(0, 0, -20); group.add(em);
  let e = 0, t = 0;
  return {
    group, ring,
    setEmergency(v) { e = v; },
    update(dt) {
      t += dt; ring.rotation.z += dt * 0.025;
      const blink = (t % 1.1) < 0.55 ? 1 : 0.25;
      ringMat.emissiveIntensity = 0.3 + e * 2.0 * blink; em.intensity = e * 6 * blink; hangarMat.color.setRGB(0.13 + 0.6 * e * blink, 0.01, 0.01);
      for (let i = 0; i < beacons.length; i++) beacons[i].material.opacity = ((t + i * 0.37) % 2.0) < 0.35 ? 1 : 0.08 + 0.5 * e * blink;
    },
  };
}

// ---------------------------------------------------------------- escape pod (nose = -Z)
export function makeEscapePod() {
  const group = new THREE.Group(); group.name = 'pod';
  const shell = new THREE.MeshStandardMaterial({ color: 0xd6d8d2, roughness: 0.5, metalness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.7, metalness: 0.5 });
  const scorch = new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.9, metalness: 0.2 });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); group.add(o); return o; };
  add(new THREE.CapsuleGeometry(1.3, 2.6, 6, 16).rotateX(Math.PI / 2), shell, 0, 0, 0);
  add(new THREE.CylinderGeometry(1.36, 1.36, 0.45, 16).rotateX(Math.PI / 2), dark, 0, 0, -0.5);
  add(new THREE.CylinderGeometry(1.0, 1.4, 0.9, 16).rotateX(Math.PI / 2), scorch, 0, 0, 2.3);
  add(new THREE.BoxGeometry(0.9, 0.35, 0.7), new THREE.MeshStandardMaterial({ color: 0x081018, emissive: 0x6fd6ff, emissiveIntensity: 1.4, roughness: 0.2 }), 0, 1.05, -1.4).rotation.x = -0.4;
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; add(new THREE.ConeGeometry(0.22, 0.5, 8).rotateX(-Math.PI / 2), dark, Math.cos(a) * 0.9, Math.sin(a) * 0.9, 2.85); }
  const bl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,80,60,1)', 'rgba(255,40,30,0.4)'), color: 0xff4030, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  bl.position.set(0, 1.35, 0.6); bl.scale.setScalar(1.6); group.add(bl);
  let t = 0;
  return { group, update(dt) { t += dt; bl.material.opacity = (t % 1.0) < 0.15 ? 1 : 0.05; } };
}

// ---------------------------------------------------------------- EVA astronaut (faces +Z), crew color accent
export function makeAstronaut(color = 0x4fd1ff) {
  const group = new THREE.Group(); group.name = 'astronaut';
  const suit = new THREE.MeshStandardMaterial({ color: 0xd8dbd6, roughness: 0.7, metalness: 0.05 });
  const accent = new THREE.MeshStandardMaterial({ color, roughness: 0.5, emissive: color, emissiveIntensity: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d2025, roughness: 0.6, metalness: 0.4 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x030405, roughness: 0.06, metalness: 1.0, emissive: 0x05070a });
  const m = (geo, mat, x, y, z, parent = group) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); parent.add(o); return o; };
  m(new THREE.CapsuleGeometry(0.28, 0.45, 4, 10), suit, 0, 1.2, 0);
  m(new THREE.BoxGeometry(0.46, 0.55, 0.22), dark, 0, 1.25, -0.25);
  m(new THREE.BoxGeometry(0.58, 0.08, 0.6), accent, 0, 1.43, 0);
  const head = new THREE.Group(); head.position.set(0, 1.72, 0); group.add(head);
  m(new THREE.SphereGeometry(0.21, 16, 12), suit, 0, 0, 0, head);
  m(new THREE.SphereGeometry(0.195, 16, 12, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.25, Math.PI * 0.42), visorMat, 0, 0, 0.03, head);
  const arms = [];
  for (const s of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(s * 0.36, 1.45, 0); group.add(piv); arms.push(piv);
    m(new THREE.CapsuleGeometry(0.09, 0.5, 4, 8), suit, 0, -0.32, 0, piv);
    m(new THREE.BoxGeometry(0.2, 0.06, 0.2), accent, 0, -0.08, 0, piv);
    m(new THREE.CapsuleGeometry(0.11, 0.55, 4, 8), suit, s * 0.13, 0.55, 0);
  }
  return { group, head, arms };
}

// ---------------------------------------------------------------- a Hollow (tall, stretched blank face; faces +Z)
export function makeHollowFigure() {
  const group = new THREE.Group(); group.name = 'hollow';
  const cloth = new THREE.MeshStandardMaterial({ color: 0x2b2a28, roughness: 0.95 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xbdb5a8, roughness: 0.7 });
  const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const m = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, parent = group) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); parent.add(o); return o; };
  m(new THREE.CapsuleGeometry(0.22, 0.75, 4, 10), cloth, 0, 1.5, 0, 1.15, 1, 0.7);
  for (const s of [-1, 1]) { m(new THREE.CapsuleGeometry(0.09, 0.95, 4, 8), cloth, s * 0.12, 0.58, 0); m(new THREE.CapsuleGeometry(0.06, 1.05, 4, 8), skin, s * 0.34, 1.12, 0.02); }
  m(new THREE.CylinderGeometry(0.06, 0.07, 0.4, 8), skin, 0, 2.08, 0);
  const head = new THREE.Group(); head.position.set(0, 2.45, 0); group.add(head);
  m(new THREE.SphereGeometry(0.16, 16, 14), skin, 0, 0, 0, 1, 2.1, 0.95, head);
  for (const s of [-1, 1]) m(new THREE.SphereGeometry(0.035, 8, 8), black, s * 0.055, 0.12, 0.135, 1, 2.2, 0.5, head);
  m(new THREE.SphereGeometry(0.04, 8, 8), black, 0, -0.2, 0.14, 0.7, 3.4, 0.4, head);
  return { group, head };
}

// ---------------------------------------------------------------- night sky dome with a tear in it (gnomonic tear coords around uC)
export function makeFleshSky(opts = {}) {
  const R = opts.radius ?? 2600;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uTear: { value: 0 }, uPulse: { value: 0 },
      uC: { value: new THREE.Vector3(0, 0.7, -0.7).normalize() }, uA: { value: new THREE.Vector3(1, 0.15, 0).normalize() },
      uZen: { value: new THREE.Color(opts.zenith ?? 0x01030a) }, uHor: { value: new THREE.Color(opts.horizon ?? 0x0b1018) },
      uMoon: { value: (opts.moon || new THREE.Vector3(-0.5, 0.42, -0.6)).clone().normalize() },
    },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: NOISE + `uniform float uTime, uTear, uPulse; uniform vec3 uC, uA, uZen, uHor, uMoon; varying vec3 vD;
      void main(){
        vec3 d = normalize(vD);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHor, uZen, pow(h, 0.45));
        float cl = fbm3(vec3(d.xz / max(d.y + 0.15, 0.05) * 1.3, uTime * 0.01));
        col += vec3(0.05, 0.06, 0.08) * smoothstep(0.45, 0.8, cl) * smoothstep(0.0, 0.3, d.y);
        vec3 sp = d * 380.0; float s = hash3(floor(sp));
        float star = step(0.985, s) * smoothstep(0.5, 0.0, length(fract(sp) - 0.5)) * (0.6 + 0.4 * sin(uTime * 3.0 + s * 100.0));
        col += vec3(0.8, 0.85, 1.0) * star * smoothstep(0.05, 0.3, d.y) * (1.0 - smoothstep(0.55, 0.8, cl)) * 0.8;
        float md = dot(d, normalize(uMoon));
        col += vec3(0.85, 0.9, 1.0) * smoothstep(0.99955, 0.99975, md) * 0.9 + vec3(0.12, 0.15, 0.22) * pow(max(md, 0.0), 260.0);
        float on = step(0.001, uTear);
        vec3 C = normalize(uC); vec3 A = normalize(uA - C * dot(uA, C)); vec3 B = cross(C, A);
        float z = dot(d, C);
        float front = smoothstep(0.05, 0.15, z) * on;
        vec2 q = vec2(dot(d, A), dot(d, B)) / max(z, 0.05);
        float along = q.x / max(1.15 * uTear, 0.001);
        float j = vnoise(vec3(q * 14.0, 1.0)) - 0.5, j2 = vnoise(vec3(q * 40.0, 3.0)) - 0.5;
        float env = pow(max(1.0 - along * along, 0.0), 0.8);
        float w = 0.24 * uTear * env;
        float e = abs(q.y + 0.04 * sin(q.x * 5.0)) - (w + (j * 0.05 + j2 * 0.014) * uTear * env);
        float ends = smoothstep(0.0, 0.12, env);
        float inside = smoothstep(0.004, -0.004, e) * front * ends;
        float rim = smoothstep(0.04 * uTear * env + 0.003, 0.0, e) * (1.0 - inside) * front * ends;
        vec3 fp = vec3(q * 3.0, uTime * 0.05);
        float fn = fbm(fp);
        float vein = smoothstep(0.05, 0.0, abs(vnoise(fp * 2.0 + 4.0) - 0.5));
        vec3 flesh = vec3(0.35, 0.03, 0.04) * (0.5 + 1.2 * fn) + vec3(1.0, 0.15, 0.08) * vein * (0.4 + 1.2 * uPulse);
        flesh += vec3(1.0, 0.25, 0.1) * exp(-dot(q, q) * 2.0) * (0.35 + 1.1 * uPulse);
        vec3 skin = mix(vec3(0.55, 0.38, 0.34), vec3(0.3, 0.03, 0.04), clamp(1.0 - e / (0.04 * uTear * env + 0.003), 0.0, 1.0));
        col = mix(col, skin * (0.5 + 0.6 * fn), rim * 0.95);
        col = mix(col, flesh, inside);
        float glow = exp(-max(e, 0.0) * 9.0 / max(uTear, 0.05)) * uTear * front;
        col += vec3(0.5, 0.05, 0.03) * glow * (0.3 + 0.7 * uPulse) * (1.0 - inside);
        float cr = smoothstep(0.02, 0.0, abs(vnoise(vec3(q * 4.0, 7.0)) - 0.5)) * smoothstep(0.6 * uTear + 0.1, 0.0, max(e, 0.0)) * uTear * front;
        col = mix(col, vec3(0.5, 0.03, 0.03) * (0.4 + uPulse), cr * (1.0 - inside) * 0.8);
        gl_FragColor = vec4(col, 1.0); }`,
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 40), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -20;
  return {
    mesh, mat,
    setTear(v) { mat.uniforms.uTear.value = v; },
    aim(center, axis) { mat.uniforms.uC.value.copy(center).normalize(); if (axis) mat.uniforms.uA.value.copy(axis).normalize(); },
    update(cam, t, pulse = 0) { if (cam) mesh.position.copy(cam.position); mat.uniforms.uTime.value = t; mat.uniforms.uPulse.value = pulse; },
  };
}

// ---------------------------------------------------------------- small foggy town at night (main street along X at z=0; radio tower on a hill at +X,-Z)
export function makeTown(opts = {}) {
  const rnd = mulberry(opts.seed ?? 1337);
  const group = new THREE.Group(); group.name = 'town';
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();
  const put = (im, i, x, y, z, ry, sx, sy, sz) => { E.set(0, ry, 0); Q.setFromEuler(E); P.set(x, y, z); S.set(sx, sy, sz); im.setMatrixAt(i, M4.compose(P, Q, S)); };
  group.add(new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x10150f, roughness: 1 })));
  const crossX = [-150, -60, 30, 120];
  const roads = [[0, 0, 520, 12], [0, -150, 330, 10]]; for (const x of crossX) roads.push([x, 0, 11, 300]);
  const roadIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.8, metalness: 0.15 }), roads.length);
  roads.forEach(([x, z, w, d], i) => put(roadIM, i, x, 0.06 + i * 0.005, z, 0, w, 1, d)); group.add(roadIM);
  const GAS = new THREE.Vector3(-100, 0, -24);
  const houses = [];
  const mk = (x, z, ry) => houses.push({ x, z, ry, w: 8 + rnd() * 4, d: 8 + rnd() * 3, h: rnd() < 0.3 ? 7 + rnd() * 1.5 : 4.5 + rnd() * 1.5, rh: 2.5 + rnd() * 1.6 });
  for (let x = -240; x <= 240; x += 19) for (const s of [-1, 1]) {
    const hx = x + (rnd() - 0.5) * 4, hz = s * (19 + rnd() * 3);
    if (crossX.some((cx) => Math.abs(hx - cx) < 26) || rnd() < 0.12) continue;
    if (s < 0 && Math.abs(hx - GAS.x) < 20) continue;
    mk(hx, hz, s > 0 ? Math.PI : 0);
  }
  for (const cx of crossX) for (let z = -130; z <= 130; z += 19) for (const s of [-1, 1]) {
    const hz = z + (rnd() - 0.5) * 4; if (Math.abs(hz) < 34 || Math.abs(hz + 150) < 18 || rnd() < 0.15) continue;
    mk(cx + s * (17 + rnd() * 3), hz, s > 0 ? -Math.PI / 2 : Math.PI / 2);
  }
  const pal = [0xb8b2a4, 0x8f9aa3, 0x9c8f7d, 0x6f7a72, 0xc9c4b8, 0x7d6f66];
  const houseIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), houses.length);
  const roofIM = new THREE.InstancedMesh(new THREE.ConeGeometry(0.75, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), houses.length);
  const wins = [];
  houses.forEach((h, i) => {
    put(houseIM, i, h.x, 0, h.z, h.ry, h.w, h.h, h.d); houseIM.setColorAt(i, C.setHex(pal[(rnd() * pal.length) | 0]).multiplyScalar(0.55));
    put(roofIM, i, h.x, h.h, h.z, h.ry, h.w * 1.02, h.rh, h.d * 1.02); roofIM.setColorAt(i, C.setHex(rnd() < 0.5 ? 0x2a2624 : 0x33302c));
    if (rnd() < 0.38) for (const k of rnd() < 0.4 ? [-1, 1] : [rnd() < 0.5 ? -1 : 1]) {
      const lx = k * h.w * 0.25, lz = h.d / 2 + 0.06, c = Math.cos(h.ry), s = Math.sin(h.ry);
      wins.push([h.x + lx * c + lz * s, h.h * 0.5, h.z - lx * s + lz * c, h.ry]);
    }
  });
  houseIM.instanceColor.needsUpdate = true; roofIM.instanceColor.needsUpdate = true; group.add(houseIM, roofIM);
  const winIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.1, 1.3), new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, wins.length));
  wins.forEach(([x, y, z, ry], i) => { put(winIM, i, x, y, z, ry, 1, 1, 1); winIM.setColorAt(i, C.setHex(0xffb766).multiplyScalar(0.45 + rnd() * 0.6)); });
  if (wins.length) winIM.instanceColor.needsUpdate = true; winIM.count = wins.length; group.add(winIM);
  const trees = [];
  for (let i = 0; i < 400 && trees.length < 170; i++) {
    const x = (rnd() - 0.5) * 900, z = (rnd() - 0.5) * 700;
    if (roads.some(([rx, rz, w, d]) => Math.abs(x - rx) < w / 2 + 6 && Math.abs(z - rz) < d / 2 + 6)) continue;
    if (houses.some((h) => Math.abs(x - h.x) < 9 && Math.abs(z - h.z) < 9)) continue;
    trees.push([x, z, 2 + rnd() * 1.8, 8 + rnd() * 7]);
  }
  const treeIM = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x0c1a12, roughness: 1 }), trees.length);
  trees.forEach(([x, z, r, h], i) => put(treeIM, i, x, 0, z, rnd() * 6, r, h, r)); group.add(treeIM);
  // streetlights
  const lamps = [];
  for (let x = -230, k = 0; x <= 230; x += 34, k++) lamps.push([x, (k % 2 ? 1 : -1) * 8]);
  for (const cx of crossX) for (let z = -120; z <= 120; z += 40) if (Math.abs(z) > 20) lamps.push([cx + 7, z]);
  let mi = 0; lamps.forEach(([x, z], i) => { if (Math.abs(x - 60) + Math.abs(z + 8) < Math.abs(lamps[mi][0] - 60) + Math.abs(lamps[mi][1] + 8)) mi = i; });
  const poleIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.18, 7, 6).translate(0, 3.5, 0), new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.7, metalness: 0.5 }), lamps.length);
  lamps.forEach(([x, z], i) => put(poleIM, i, x, 0, z, 0, 1, 1, 1)); group.add(poleIM);
  const glowT = glowTexture('rgba(255,220,170,1)', 'rgba(255,170,90,0.35)');
  const lp = new Float32Array((lamps.length - 1) * 3); let j = 0;
  lamps.forEach(([x, z], i) => { if (i === mi) return; lp[j++] = x; lp[j++] = 7.1; lp[j++] = z; });
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  const glows = new THREE.Points(lg, new THREE.PointsMaterial({ map: glowT, size: 7, sizeAttenuation: true, color: 0xffb060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glows.frustumCulled = false; group.add(glows);
  const poolT = glowTexture('rgba(255,255,255,0.9)', 'rgba(255,255,255,0.4)');
  const poolMat = new THREE.MeshBasicMaterial({ map: poolT, color: 0xff9a48, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
  const poolIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat, lamps.length - 1);
  j = 0; lamps.forEach(([x, z], i) => { if (i !== mi) put(poolIM, j++, x, 0.12, z, 0, 16, 1, 16); }); group.add(poolIM);
  // the one lamp that blinks
  const morseGround = new THREE.Vector3(lamps[mi][0], 0, lamps[mi][1]), morsePos = morseGround.clone().setY(7.1);
  const mSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: 0xffb060, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  mSprite.position.copy(morsePos); mSprite.scale.setScalar(7); group.add(mSprite);
  const mPool = new THREE.Mesh(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), poolMat.clone()); mPool.position.copy(morseGround).setY(0.13); group.add(mPool);
  const mLight = new THREE.PointLight(0xffa850, 30, 40, 1.4); mLight.position.copy(morsePos).setY(6.6); group.add(mLight);
  // church
  const church = new THREE.Group(); church.position.set(-245, 0, 48); church.rotation.y = Math.PI; group.add(church);
  const stone = new THREE.MeshStandardMaterial({ color: 0x8a8781, roughness: 0.95 }), slate = new THREE.MeshStandardMaterial({ color: 0x23242a, roughness: 0.8 });
  const cAdd = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); church.add(o); return o; };
  cAdd(new THREE.BoxGeometry(13, 10, 26), stone, 0, 5, 0);
  cAdd(new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(-Math.PI / 2).scale(7.6, 6, 26.4), slate, 0, 13, 0);
  cAdd(new THREE.BoxGeometry(5.5, 18, 5.5), stone, 0, 9, 15);
  cAdd(new THREE.ConeGeometry(4, 13, 4).rotateY(Math.PI / 4), slate, 0, 24.5, 15);
  cAdd(new THREE.BoxGeometry(0.4, 3, 0.4), slate, 0, 32.5, 15); cAdd(new THREE.BoxGeometry(1.8, 0.4, 0.4), slate, 0, 33.3, 15);
  cAdd(new THREE.CircleGeometry(1.2, 20), new THREE.MeshBasicMaterial({ color: 0x8a5a2a }), 0, 13, 17.8);
  // gas station
  const gas = new THREE.Group(); gas.position.copy(GAS); group.add(gas);
  const gAdd = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); gas.add(o); return o; };
  gAdd(new THREE.BoxGeometry(16, 0.9, 10), new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.6 }), 0, 5.3, 0);
  gAdd(new THREE.PlaneGeometry(14, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd8f0ff }), 0, 4.8, 0);
  for (const [x, z] of [[-6, -3.5], [6, -3.5], [-6, 3.5], [6, 3.5]]) gAdd(new THREE.CylinderGeometry(0.2, 0.2, 5, 6), stone, x, 2.5, z);
  for (const x of [-3, 3]) gAdd(new THREE.BoxGeometry(0.8, 1.6, 0.5), new THREE.MeshStandardMaterial({ color: 0x8a1c1c, roughness: 0.6 }), x, 0.8, 0);
  const gPool = new THREE.Mesh(new THREE.PlaneGeometry(26, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: poolT, color: 0x9fd8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  gPool.position.y = 0.14; gas.add(gPool);
  // hill + radio tower
  const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), new THREE.MeshStandardMaterial({ color: 0x0f140e, roughness: 1 }));
  hill.scale.set(190, 55, 190); hill.position.set(300, -8, -330); group.add(hill);
  const towerBase = new THREE.Vector3(300, 46, -330), towerTop = towerBase.clone().setY(46 + 80);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 5, 80, 4, 16, true), new THREE.MeshBasicMaterial({ color: 0x3a4048, wireframe: true }));
  tower.position.copy(towerBase).setY(46 + 40); group.add(tower);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.7, 80, 6), new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.6, metalness: 0.6 }));
  mast.position.copy(tower.position); group.add(mast);
  const shack = new THREE.Mesh(new THREE.BoxGeometry(6, 3.2, 4.5), stone); shack.position.copy(towerBase).add(new THREE.Vector3(7, 1.2, 4)); group.add(shack);
  const red = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,60,40,1)', 'rgba(255,30,20,0.4)'), color: 0xff3020, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  red.position.copy(towerTop).y += 1; red.scale.setScalar(10); group.add(red);
  let t = 0, morse = 1;
  return {
    group, morsePos, morseGround, towerBase, towerTop,
    setMorse(v) { morse = v; mSprite.material.opacity = v; mPool.material.opacity = 0.45 * v; mLight.intensity = 30 * v; mSprite.visible = v > 0.01; },
    update(dt) { t += dt; red.material.opacity = (t % 2.0) < 0.6 ? 1 : 0.05; },
  };
}
