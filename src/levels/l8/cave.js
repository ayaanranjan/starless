// CHAPTER VIII — THE HEART: cave layout. One continuous organic corridor running down -Z:
// vein tunnel (z 8..-137) -> heart chamber (a ~116 m flesh dome, z -137..-253) -> escape tunnel -> lifeboat bay (-398).
// Every cross-section is a flat floor strip [xc-wL, xc+wR] at height fy(z) under a half-elliptic wall arc of height hC.
// Collision = one heightfield (floor inside the strip, a cliff outside), so the visual floor ribbon and physics match exactly.
import * as THREE from 'three';

export const Z_START = 8, Z_END = -400;
export const HEART_Z = -195, CAV_R = 58, CAV_N = HEART_Z + CAV_R, CAV_S = HEART_Z - CAV_R; // -137 / -253
export const GATES = [-50, -100, -255];             // valve A, valve B, exit valve
export const BAY_Z = -381;                          // lifeboat bay centre
// side pockets: [zCentre, side (-1 left/-X, +1 right/+X), halfLen, depth, extra ceiling]
export const ALCOVES = [
  [-22, 1, 8, 6.5, 1.8],    // R1: Voss recorder
  [-40, -1, 7.5, 7.5, 2.4], // L1: the ganglion knot (valve A)
  [-66, 1, 8, 6, 1.5],      // R2: brood nest
  [-77, -1, 5.5, 5, 1.2],   // L2: Marlow recorder
  [-94.5, -1, 3.2, 3.2, 0.6], [-94.5, 1, 3.2, 3.2, 0.6], // tendon niches (valve B)
  [-121, 1, 7, 6, 2],       // R3: Sato recorder + medkit
  [-300, -1, 6, 4, 1],      // escape-tunnel side pocket (breathing room)
];

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
const plateau = (u) => smooth((1 - Math.abs(u)) / 0.45);           // 1 in the middle, smooth shoulders
const bump = (u) => { u = Math.abs(u); return u >= 1 ? 0 : (1 - u * u) * (1 - u * u); };

// ---------------------------------------------------------------- analytic section (sampled into tables below)
function rawSection(z, o) {
  // centre line
  let xc = 0;
  if (z > CAV_N) xc = (5.5 * Math.sin(0.05 * z) + 2.5 * Math.sin(0.13 * z + 1.3)) * smooth((z + 134) / 26);
  else if (z < CAV_S) { const zz = Math.max(z, -362) + 253; xc = (6 * Math.sin(-0.045 * zz) + 2 * Math.sin(-0.11 * zz + 0.4)) * smooth((-zz - 3) / 22); }
  // floor height
  let fy;
  if (z > CAV_N) { const t = clamp01((Z_START - z) / (Z_START - CAV_N - 3)); fy = -30 * (t - 0.035 * Math.sin(t * Math.PI * 6)); }
  else if (z >= CAV_S) fy = -30;
  else fy = -30 + 12 * smooth((CAV_S - z) / 110);
  // width / ceiling
  let w = 3.4 + 0.5 * Math.sin(0.21 * z) + 0.3 * Math.sin(0.07 * z + 2), h = 5 + 0.7 * Math.sin(0.13 * z);
  if (z < -72 && z > -91) { const k = bump((z + 81.5) / 9.5); w *= 1 - 0.28 * k; h *= 1 - 0.18 * k; } // the narrow vein
  if (z < CAV_S) { w += 0.6; h += 1.2; }
  let wL = w, wR = w;
  for (const [zc, side, len, depth, hx] of ALCOVES) {
    const k = plateau((z - zc) / len); if (k <= 0) continue;
    if (side < 0) wL += depth * k; else wR += depth * k;
    h += hx * k;
  }
  for (const zg of GATES) { const k = bump((z - zg) / 3.6); if (k > 0) { wL += (2.5 - wL) * k; wR += (2.5 - wR) * k; h += (4.3 - h) * k; } }
  // heart chamber dome
  const dz = z - HEART_Z;
  if (Math.abs(dz) < CAV_R) {
    const wc = Math.sqrt(CAV_R * CAV_R - dz * dz), hc = 64 * Math.sqrt(Math.max(0, 1 - (dz / (CAV_R + 2)) ** 2));
    wL = Math.max(wL, wc); wR = Math.max(wR, wc); h = Math.max(h, hc);
  }
  // lifeboat bay
  { const k = plateau((z - BAY_Z) / 15); if (k > 0) { wL = Math.max(wL, 9.5 * k); wR = Math.max(wR, 9.5 * k); h = Math.max(h, 11 * k); } }
  // end caps
  const cap = smooth((Z_START - z) / 5) * smooth((z - Z_END) / 6);
  wL *= cap; wR *= cap; h = Math.max(0.3, h * (0.25 + 0.75 * cap));
  o.xc = xc; o.fy = fy; o.wL = wL; o.wR = wR; o.hC = h;
  return o;
}

const STEP = 0.25, N = Math.round((Z_START - Z_END) / STEP) + 1;
const T_XC = new Float32Array(N), T_FY = new Float32Array(N), T_WL = new Float32Array(N), T_WR = new Float32Array(N), T_HC = new Float32Array(N);
{ const o = {}; for (let i = 0; i < N; i++) { rawSection(Z_START - i * STEP, o); T_XC[i] = o.xc; T_FY[i] = o.fy; T_WL[i] = o.wL; T_WR[i] = o.wR; T_HC[i] = o.hC; } }

/** Section at z (table lerp): { xc, fy, wL, wR, hC, cx (arc centre), a (arc half width) } */
export function section(z, o = {}) {
  let f = (Z_START - z) / STEP; if (f < 0) f = 0; if (f > N - 1.001) f = N - 1.001;
  const i = f | 0, t = f - i, l = (A) => A[i] + (A[i + 1] - A[i]) * t;
  o.xc = l(T_XC); o.fy = l(T_FY); o.wL = l(T_WL); o.wR = l(T_WR); o.hC = l(T_HC);
  o.a = (o.wL + o.wR) * 0.5; o.cx = o.xc + (o.wR - o.wL) * 0.5;
  return o;
}
/** 0..1 how much z is inside the open heart chamber */
export function chamberK(z) { const dz = Math.abs(z - HEART_Z); return dz >= CAV_R ? 0 : smooth((Math.sqrt(CAV_R * CAV_R - dz * dz) - 6) / 16); }

const _s = {};
/** Visual + walkable floor surface (no wall test). */
export function floorSurf(x, z) {
  const s = section(z, _s);
  const lat = s.a > 0.01 ? Math.abs(x - s.cx) / s.a : 1;
  const kc = chamberK(z);
  let y = s.fy + 0.12 * Math.sin(x * 1.7 + z * 0.9) * Math.sin(z * 1.3 - x * 0.5);
  y += (0.45 + 3.8 * kc) * Math.pow(smooth((lat - 0.72) / 0.28), 1.5);
  if (kc > 0) {
    const r2 = x * x + (z - HEART_Z) ** 2;
    y += kc * (1.2 * Math.sin(x * 0.11 + 0.5) * Math.sin(z * 0.09 + 1.1) + 0.5 * Math.sin(x * 0.27 - z * 0.21) - 1.8 * Math.exp(-r2 / 900));
  }
  return y;
}
/** Collision heightfield: floor inside the strip, a 50 m cliff outside it. */
export function heightAt(x, z) {
  if (z > Z_START - 0.5 || z < Z_END + 0.5) return 80;
  const s = section(z, _s);
  if (s.a < 0.9) return s.fy + 50;
  const lat = x - s.cx;
  if (lat < -s.a + 0.45 || lat > s.a - 0.45) return s.fy + 50;
  return floorSurf(x, z);
}
/** clamp an x into the walkable strip at z (margin m from the walls) */
export function clampX(x, z, margin = 1) { const s = section(z, _s); const lo = s.cx - s.a + margin, hi = s.cx + s.a - margin; return lo > hi ? s.cx : Math.min(hi, Math.max(lo, x)); }

// ---------------------------------------------------------------- deterministic value noise (visual only)
function hash3(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

// ---------------------------------------------------------------- geometry
const SEG = 72;
/** Wall/ceiling shell: one ring per metre, SEG segments over the arc, outward-only lumpy displacement. */
export function buildWallGeometry() {
  const zs = []; for (let z = Z_START; z >= Z_END - 0.01; z -= 1) zs.push(z);
  const nR = zs.length, nV = SEG + 1;
  const pos = new Float32Array(nR * nV * 3), uv = new Float32Array(nR * nV * 2), hgt = new Float32Array(nR * nV);
  const s = {};
  for (let r = 0; r < nR; r++) {
    const z = zs[r]; section(z, s);
    const a = Math.max(0.2, s.a), h = s.hC;
    const yL = floorSurf(s.cx - a, z), yR = floorSurf(s.cx + a, z);
    const freq = 1 / (2 + 0.25 * a), amp = 0.45 + 0.09 * a;
    let arc = 0, px = 0, py = 0;
    for (let j = 0; j < nV; j++) {
      const ph = (j / SEG) * Math.PI, c = Math.cos(ph), sn = Math.sin(ph);
      let x = s.cx - a * c, y = yL + (yR - yL) * (j / SEG) + h * sn;
      // ellipse normal (outward)
      let nx = -c / a, ny = sn / Math.max(0.3, h); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      const n = noise3(x * freq, y * freq, z * freq) * 0.65 + noise3(x * freq * 2.7 + 9, y * freq * 2.7, z * freq * 2.7) * 0.35;
      const d = amp * n * smooth(sn / 0.3) + 0.06 * a * smooth(sn / 0.5) * Math.sin(z * 0.6 + j * 0.3) * 0.5;
      x += nx * d; y += ny * d;
      if (j) arc += Math.hypot(x - px, y - py); px = x; py = y;
      const k = (r * nV + j);
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
      uv[k * 2] = arc / 3.2; uv[k * 2 + 1] = z / 3.2;
      hgt[k] = sn;
    }
  }
  const idx = [];
  for (let r = 0; r < nR - 1; r++) for (let j = 0; j < SEG; j++) {
    const a = r * nV + j, b = a + 1, c = a + nV, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aH', new THREE.BufferAttribute(hgt, 1));
  g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
/** Floor ribbon following floorSurf exactly (lift = vertical offset, used for the mist layer too). */
export function buildFloorGeometry(lift = 0, NL = 48, dz = 1) {
  const zs = []; for (let z = Z_START; z >= Z_END - 0.01; z -= dz) zs.push(z);
  const nR = zs.length, nV = NL + 1;
  const pos = new Float32Array(nR * nV * 3), uv = new Float32Array(nR * nV * 2), lat = new Float32Array(nR * nV);
  const s = {};
  for (let r = 0; r < nR; r++) {
    const z = zs[r]; section(z, s);
    const a = Math.max(0.2, s.a);
    for (let j = 0; j < nV; j++) {
      const u = j / NL, x = s.cx - a + 2 * a * u, k = r * nV + j;
      pos[k * 3] = x; pos[k * 3 + 1] = floorSurf(x, z) + lift; pos[k * 3 + 2] = z;
      uv[k * 2] = x / 3; uv[k * 2 + 1] = z / 3; lat[k] = Math.abs(u * 2 - 1);
    }
  }
  const idx = [];
  for (let r = 0; r < nR - 1; r++) for (let j = 0; j < NL; j++) { const a = r * nV + j, b = a + 1, c = a + nV, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aLat', new THREE.BufferAttribute(lat, 1));
  g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

// ---------------------------------------------------------------- procedural textures
export function makeTextures(R, keep) {
  const mk = (w, h, draw, srgb = true) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4; keep(t); return t;
  };
  const blots = (g, w, h, n, col, r0, r1) => {
    for (let i = 0; i < n; i++) {
      const x = R() * w, y = R() * h, r = r0 + R() * (r1 - r0);
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  };
  const fibres = (g, w, h, n, rgb, alpha) => {
    for (let i = 0; i < n; i++) {
      const x = R() * w, y = R() * h, l = 10 + R() * 40, a = -0.3 + Math.sin(y * 0.02) * 0.5 + (R() - 0.5) * 0.3;
      g.strokeStyle = `rgba(${rgb[0] + (R() * 40 | 0)},${rgb[1]},${rgb[2]},${alpha})`; g.lineWidth = 1 + R() * 2.5;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 + 4, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  };
  const veinsOn = (g, w, h, n, col, glow) => {
    g.lineCap = 'round';
    if (glow) { g.shadowColor = col; g.shadowBlur = glow; }
    const branch = (x, y, a, wd, depth) => {
      for (let s = 0; s < 22 && wd > 0.4; s++) {
        const nx = x + Math.cos(a) * 10, ny = y + Math.sin(a) * 10;
        g.lineWidth = wd; g.strokeStyle = col;
        for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(nx + ox, ny + oy); g.stroke(); }
        x = nx; y = ny; a += (R() - 0.5) * 0.7; wd *= 0.93;
        if (R() < 0.17 && depth < 3) branch(x, y, a + (R() - 0.5) * 2.2, wd * 0.7, depth + 1);
      }
    };
    for (let i = 0; i < n; i++) branch(R() * w, R() * h, R() * 6.28, 2.5 + R() * 4, 0);
    g.shadowBlur = 0;
  };
  // wall flesh: deep red muscle, fibres, fat, bruises, dark veins
  const flesh = mk(512, 512, (g, w, h) => {
    g.fillStyle = '#4a0c12'; g.fillRect(0, 0, w, h);
    blots(g, w, h, 40, 'rgba(110,22,30,0.5)', 30, 90);
    fibres(g, w, h, 2600, [90, 16, 22], 0.35);
    blots(g, w, h, 22, 'rgba(18,2,6,0.55)', 20, 70);
    blots(g, w, h, 18, 'rgba(150,110,70,0.32)', 10, 34);
    veinsOn(g, w, h, 10, 'rgba(25,4,10,0.75)', 0);
  });
  // emissive veins (black + glowing branches)
  const veins = mk(512, 512, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); veinsOn(g, w, h, 9, 'rgba(255,70,30,0.9)', 8); blots(g, w, h, 30, 'rgba(255,60,20,0.25)', 3, 10); });
  // floor: darker, wet pools (roughness map), ridges
  const floor = mk(512, 512, (g, w, h) => {
    g.fillStyle = '#3a080d'; g.fillRect(0, 0, w, h);
    blots(g, w, h, 50, 'rgba(90,14,20,0.55)', 20, 70);
    fibres(g, w, h, 1500, [70, 10, 16], 0.4);
    blots(g, w, h, 30, 'rgba(12,0,3,0.6)', 15, 60);
    veinsOn(g, w, h, 7, 'rgba(20,2,6,0.8)', 0);
  });
  const floorRough = mk(256, 256, (g, w, h) => {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h);
    blots(g, w, h, 26, 'rgba(10,10,10,0.95)', 12, 36);   // puddles: glossy
    blots(g, w, h, 40, 'rgba(60,60,60,0.6)', 6, 16);
  }, false);
  const bone = mk(256, 256, (g, w, h) => {
    g.fillStyle = '#8a7a62'; g.fillRect(0, 0, w, h);
    blots(g, w, h, 40, 'rgba(60,40,30,0.4)', 8, 30);
    fibres(g, w, h, 500, [120, 100, 80], 0.3);
    blots(g, w, h, 16, 'rgba(90,10,14,0.45)', 6, 22);
  });
  return { flesh, veins, floor, floorRough, bone };
}

/** Patch a MeshStandardMaterial so its emissive pulses with the heart: a beat front travels out from the heart,
 *  uRise floods the lower walls red (escape), uAlarm brightens everything. U = shared uniform object. */
export function patchPulse(mat, U, key) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vL8W;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvL8W = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vL8W;\nuniform float uL8Env, uL8Ph, uL8Rise, uL8Alarm, uL8Base, uL8T;\nuniform vec3 uL8Heart, uL8Front;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    float dH = length(vL8W - uL8Heart);
    float wave = pow(0.5 + 0.5 * sin(dH * 0.09 - uL8Ph * 6.2831), 6.0);
    float near = 1.0 / (1.0 + dH * 0.012);
    totalEmissiveRadiance *= uL8Base + uL8Env * (0.35 + 0.9 * wave) * (0.4 + near) + uL8Alarm;
    float fr = smoothstep(60.0, 0.0, abs(vL8W.z - uL8Front.z)) * uL8Rise;
    float low = smoothstep(uL8Front.y + 9.0, uL8Front.y - 1.0, vL8W.y);
    totalEmissiveRadiance += vec3(0.9, 0.06, 0.02) * (fr * (0.25 + 0.75 * low) * (0.7 + 0.3 * sin(uL8T * 3.0 + vL8W.x * 0.4)));${key === 'pus' ? `
    float pF = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    totalEmissiveRadiance *= 0.12 + 0.88 * pF * pF; // glowing core, dark rim: reads as a blister, not a flat disc` : ''}
  }`);
  };
  mat.customProgramCacheKey = () => 'l8pulse-' + key;
  return mat;
}
