// CHAPTER III — THE HIVE (owner: L4): tile map, procedural flesh textures, organic shell geometry (bulging wall panels,
// vaulted/sagging ceilings, wet floors), the breathing-wall shader patch and the pure-visual FX layers
// (floor mist, toxic haze, light shafts, glow billboards, drifting spores, the abyss below the spine).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CELL = 3.5, OX = 19, OZ = 16, TUN_H = 3.4;
// '#' flesh  '.' tunnel  'r' side room  'l' lung alcove  '1'-'4' membrane gates (open after N stems)
// 'S' spawn chamber (Ark wreck)  'o' chamber (hub / gut / ganglion)  'e' egg nursery  'g' cocoon gallery
// 'a'..'d' nerve stems  'h' spinal-shaft room  'L' bone lift
export const MAP = [
  '########################################', // 0
  '####ooooo########hhh#########ooooo######', // 1
  '###ooooooo######hhhhh######ooooooooo####', // 2
  '#loooodoooo####hhhLhhh####ooooocooooo###', // 3
  '##ooooooooo#####hhhhh#####ooooooooooo###', // 4
  '###ooooooo#######h.h#######ooooooooo####', // 5
  '####oo.oo#########4###rrr####.oooo.#####', // 6
  '######.###########.###r.r####3####.#####', // 7
  '######.###########.####.#####.####.#####', // 8
  '######........................####.#####', // 9
  '###########.####.#########.#######.#####', // 10
  '###########l##...#########...#####2#####', // 11
  '#####eee#######################ggg.g####', // 12
  '###eeeeeee###l################ggggggg###', // 13
  '##eeeeeeeee##.###ooooo#######ggggggggg##', // 14
  '##eeeeeeeee##.##ooooooo######gggggggggl#', // 15
  '##eeeeaeeee......ooooo.1..###ggggbgggg##', // 16
  '##eeeeeeeee#####ooooooo##.##.ggggggggg##', // 17
  '##eeeeeeeee######oo.oo###.##.#ggggggg###', // 18
  '###eeeeeee#########.#####....##ggggg####', // 19
  '#####e.e###########.#####.##############', // 20
  '######.#####.######.###...##############', // 21
  '######.#####.#####S.SS##################', // 22
  '####ee.ee###.###SSSSSSSS################', // 23
  '####eeeee###....SSSSSSSSS###############', // 24
  '####eeeee######SSSSSSSSSS###############', // 25
  '################SSSSSSSS################', // 26
  '##################SSSS##################', // 27
  '########################################', // 28
  '########################################', // 29
];
export const H = MAP.length, W = MAP[0].length;
const WALKC = '.oheSgabcdLlr1234';
export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const ch = (c, r) => (r < 0 || r >= H || c < 0 || c >= W) ? '#' : MAP[r][c];
export const isWalk = (c, r) => { const k = ch(c, r); return k !== '#' && WALKC.includes(k); };
export const cx = (c) => (c - OX) * CELL;
export const cz = (r) => (r - OZ) * CELL;
export const cellOf = (x, z) => [Math.round(x / CELL + OX), Math.round(z / CELL + OZ)];
export function cellH(c, r) {
  const k = ch(c, r);
  if (k === '#') return 0;
  if ('.lr1234'.includes(k)) return TUN_H;
  if (k === 'h' || k === 'L') return 11;
  if (k === 'S') return 7;
  if (k === 'e' || k === 'a') return r >= 21 ? 4.4 : 6.5;
  if (k === 'g' || k === 'b') return 8;
  if (r <= 7 && c >= 24) return 9;   // ganglion
  if (r <= 7) return 7;              // gut
  return 5.5;                        // junction hub
}
export const isChamber = (c, r) => cellH(c, r) > TUN_H + 0.1;

export function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// BFS over walkable cells; gates '1'..'4' passable when their number <= open.
export function bfs(a, b, open = 4) {
  const key = (c, r) => r * W + c, prev = new Map([[key(a[0], a[1]), -1]]), q = [a];
  // stems ('a'-'d') are solid and the lift cell is a hole: routes go around them
  const pass = (c, r) => { if (!isWalk(c, r)) return false; const k = ch(c, r); if ('abcdL'.includes(k)) return false; return !('1234'.includes(k) && +k > open); };
  for (let qi = 0; qi < q.length; qi++) {
    const [c, r] = q[qi]; if (c === b[0] && r === b[1]) break;
    for (const [dc, dr] of DIRS) { const nc = c + dc, nr = r + dr, k = key(nc, nr); if (!pass(nc, nr) || prev.has(k)) continue; prev.set(k, key(c, r)); q.push([nc, nr]); }
  }
  let k = key(b[0], b[1]); if (!prev.has(k)) return [a];
  const out = []; while (k !== -1) { out.push([k % W, (k / W) | 0]); k = prev.get(k); }
  return out.reverse();
}

// ------------------------------------------------------------------ textures
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function genVeins(R, S, n) {
  const out = [], stack = [];
  for (let i = 0; i < n; i++) stack.push([R() * S, R() * S, R() * Math.PI * 2, 2 + R() * 3.5, 0]);
  while (stack.length && out.length < 260) {
    let [x, y, a, w, d] = stack.pop();
    const pts = [[x, y]]; const len = 10 + (R() * 30 | 0);
    for (let k = 0; k < len; k++) {
      a += (R() - 0.5) * 0.7; x += Math.cos(a) * 7; y += Math.sin(a) * 7; pts.push([x, y]);
      if (R() < 0.08 && d < 3 && w > 0.9) stack.push([x, y, a + (R() < 0.5 ? 1 : -1) * (0.6 + R() * 0.6), w * 0.65, d + 1]);
    }
    out.push({ pts, w });
  }
  return out;
}
function strokeVeins(g, veins, style, wMul, wAdd) {
  g.strokeStyle = style; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const v of veins) {
    g.lineWidth = v.w * wMul + wAdd; g.beginPath(); g.moveTo(v.pts[0][0], v.pts[0][1]);
    for (let i = 1; i < v.pts.length; i++) g.lineTo(v.pts[i][0], v.pts[i][1]);
    g.stroke();
  }
}
function blob(g, x, y, r, rgba0, rgba1) { const grd = g.createRadialGradient(x, y, 0, x, y, r); grd.addColorStop(0, rgba0); grd.addColorStop(1, rgba1); g.fillStyle = grd; g.fillRect(x - r, y - r, r * 2, r * 2); }

export function makeTextures(R, keep) {
  const tex = (cv, srgb = true) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; keep(t); return t; };
  const S = 512;
  // flesh wall: maroon muscle with horizontal fibres, pores, dark veins; emissive = bioluminescent vein net + pores
  const fb = canvas(S, S), fe = canvas(S, S), g = fb.getContext('2d'), e = fe.getContext('2d');
  g.fillStyle = '#5a1c26'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) { const x = R() * S, y = R() * S, r = 12 + R() * 70; blob(g, x, y, r, R() < 0.55 ? `rgba(${130 + R() * 60 | 0},${36 + R() * 30 | 0},${48 + R() * 26 | 0},${0.2 + R() * 0.3})` : `rgba(14,3,8,${0.2 + R() * 0.3})`, 'rgba(0,0,0,0)'); }
  for (let i = 0; i < 900; i++) { // muscle fibres (wrap-safe: drawn twice)
    const y = R() * S, x = R() * S, len = 40 + R() * 160, a = (R() - 0.5) * 0.25, w = 0.6 + R() * 2.2;
    g.strokeStyle = R() < 0.55 ? `rgba(190,90,100,${0.08 + R() * 0.16})` : `rgba(20,4,10,${0.1 + R() * 0.2})`; g.lineWidth = w;
    for (const ox of [0, -S]) { g.beginPath(); g.moveTo(x + ox, y); g.quadraticCurveTo(x + ox + len / 2, y + Math.sin(a) * len + (R() - 0.5) * 8, x + ox + len, y + Math.sin(a) * len * 2); g.stroke(); }
  }
  for (let x = 0; x < S; x += 128) { const grd = g.createLinearGradient(x, 0, x + 128, 0); grd.addColorStop(0, 'rgba(0,0,0,.55)'); grd.addColorStop(0.2, 'rgba(150,70,80,.12)'); grd.addColorStop(0.55, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = grd; g.fillRect(x, 0, 128, S); }
  const veins = genVeins(R, S, 11);
  strokeVeins(g, veins, 'rgba(4,0,2,.85)', 1.1, 3); strokeVeins(g, veins, 'rgba(70,20,40,.9)', 1, 0);
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S); e.shadowColor = '#fff'; e.shadowBlur = 9;
  const ev = veins.filter((v, i) => v.w > 1.2 || i % 3 === 0);
  strokeVeins(e, ev, 'rgba(255,255,255,.85)', 0.32, 0.2); e.shadowBlur = 0;
  for (let i = 0; i < 90; i++) { const x = R() * S, y = R() * S; blob(e, x, y, 2 + R() * 5, 'rgba(255,255,255,.8)', 'rgba(255,255,255,0)'); g.fillStyle = 'rgba(0,0,0,.8)'; g.beginPath(); g.arc(x, y, 1.5 + R() * 2, 0, 7); g.fill(); }
  for (let i = 0; i < 5000; i++) { const b = R() < 0.5 ? 0 : 140; g.fillStyle = `rgba(${b},${b * 0.5 | 0},${b * 0.55 | 0},${R() * 0.08})`; g.fillRect(R() * S, R() * S, 2, 2); }
  // floor: darker, ridged, slick
  const ob = canvas(S, S), oe = canvas(S, S), f = ob.getContext('2d'), q = oe.getContext('2d');
  f.fillStyle = '#3a141a'; f.fillRect(0, 0, S, S);
  for (let i = 0; i < 200; i++) blob(f, R() * S, R() * S, 16 + R() * 60, `rgba(${70 + R() * 50 | 0},18,26,.32)`, 'rgba(30,6,10,0)');
  for (let y = 0; y < S; y += 32) { f.strokeStyle = 'rgba(0,0,0,.5)'; f.lineWidth = 6; f.beginPath(); f.moveTo(0, y); for (let x = 0; x <= S; x += 32) f.lineTo(x, y + Math.sin(x * 0.03 + y) * 5); f.stroke(); f.strokeStyle = 'rgba(140,60,70,.16)'; f.lineWidth = 2; f.stroke(); }
  const fv = genVeins(R, S, 9);
  strokeVeins(f, fv, 'rgba(5,0,2,.8)', 1, 2); strokeVeins(f, fv, 'rgba(90,30,44,.55)', 0.8, 0);
  q.fillStyle = '#000'; q.fillRect(0, 0, S, S); q.shadowColor = '#fff'; q.shadowBlur = 8; strokeVeins(q, fv, 'rgba(255,255,255,.6)', 0.45, 0.4); q.shadowBlur = 0;
  // membrane / sac skin
  const mb = canvas(256, 256), m = mb.getContext('2d');
  const mg = m.createRadialGradient(128, 128, 10, 128, 128, 190); mg.addColorStop(0, '#c8707a'); mg.addColorStop(1, '#3a1018');
  m.fillStyle = mg; m.fillRect(0, 0, 256, 256);
  const mv = genVeins(R, 256, 10); strokeVeins(m, mv, 'rgba(60,6,16,.85)', 0.9, 1); strokeVeins(m, mv, 'rgba(255,170,170,.25)', 0.3, 0);
  // silk (cocoons): long pale strands
  const sb = canvas(256, 256), s = sb.getContext('2d');
  s.fillStyle = '#8f8778'; s.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) {
    const y = R() * 256, a = (R() - 0.5) * 0.9; s.strokeStyle = R() < 0.6 ? `rgba(235,228,210,${0.12 + R() * 0.3})` : `rgba(40,30,26,${0.1 + R() * 0.25})`; s.lineWidth = 0.5 + R() * 1.6;
    for (const ox of [0, -256, 256]) { s.beginPath(); s.moveTo(ox - 20, y); s.lineTo(ox + 280, y + Math.tan(a) * 300); s.stroke(); }
  }
  for (let i = 0; i < 40; i++) blob(s, R() * 256, R() * 256, 8 + R() * 30, 'rgba(60,40,20,.35)', 'rgba(60,40,20,0)');
  // soft sprite
  const sp = canvas(64, 64), x = sp.getContext('2d'); blob(x, 32, 32, 32, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)');
  return {
    flesh: tex(fb), fleshE: tex(fe), floor: tex(ob), floorE: tex(oe), mem: tex(mb), silk: tex(sb),
    sprite: (() => { const t = new THREE.CanvasTexture(sp); keep(t); return t; })(),
  };
}

// ------------------------------------------------------------------ shell geometry
// Wall panels bulge into the tunnel between cell boundaries (ribs sit on the boundaries), tapering to zero at
// every panel border so neighbours always meet. aMask (0 on borders) scales the breathing displacement in the shader.
function panel(E, T, N, y0, y1, amp, R, lintel) {
  const su = 6, sv = Math.max(3, Math.round((y1 - y0) / 0.5));
  const pos = [], uv = [], mask = [], idx = [];
  const ph = R() * 6.28, wob = 0.25 + R() * 0.5;
  for (let j = 0; j <= sv; j++) for (let i = 0; i <= su; i++) {
    const u = i / su, v = j / sv, y = y0 + (y1 - y0) * v;
    const tu = Math.pow(Math.sin(Math.PI * u), 0.75), tv = Math.sin(Math.PI * v);
    let b = lintel ? 0.1 * tv : amp * Math.pow(tv, 1.1) * (1 + 0.35 * Math.sin(v * 7 + ph) * wob) + 0.16 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 2.2)), 2) * (1 - v);
    b *= tu;
    const t = (u - 0.5) * CELL;
    pos.push(E.x + T.x * t + N.x * b, y, E.z + T.z * t + N.z * b);
    uv.push(u + E.x * 0.0, y / CELL); mask.push(tu * Math.pow(tv, 0.8));
  }
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) {
    const a = j * (su + 1) + i, b = a + 1, c = a + su + 1, d = c + 1;
    idx.push(a, b, c, b, d, c); // (T x Up) == N with N = -(a,b), T = (-b,a): faces point into the tunnel
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aMask', new THREE.Float32BufferAttribute(mask, 1));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function slab(x, z, y, up, sag, seg) {
  const g = new THREE.PlaneGeometry(CELL, CELL, seg, seg); g.rotateX(up ? -Math.PI / 2 : Math.PI / 2);
  const p = g.attributes.position, mask = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const lx = p.getX(i), lz = p.getZ(i), m = Math.sin(Math.PI * (lx / CELL + 0.5)) * Math.sin(Math.PI * (lz / CELL + 0.5));
    mask[i] = m; p.setY(i, y + sag * Math.pow(m, 1.3));
  }
  g.translate(x, 0, z); g.setAttribute('aMask', new THREE.BufferAttribute(mask, 1));
  g.computeVertexNormals();
  return g;
}
export function buildShellGeometry(R) {
  const walls = [], floors = [], ceils = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (!isWalk(c, r)) continue;
    const h = cellH(c, r), x = cx(c), z = cz(r), lift = ch(c, r) === 'L';
    if (!lift) floors.push(slab(x, z, 0, true, 0, 4));
    if (!lift) ceils.push(slab(x, z, h, false, isChamber(c, r) ? 1.1 + R() * 0.8 : -(0.15 + R() * 0.2), 4));
    for (const [a, b] of DIRS) {
      const nb = isWalk(c + a, r + b), nh = nb ? cellH(c + a, r + b) : 0;
      if (nh >= h) continue;
      const E = new THREE.Vector3(x + a * CELL / 2, 0, z + b * CELL / 2), T = new THREE.Vector3(-b, 0, a), N = new THREE.Vector3(-a, 0, -b);
      walls.push(panel(E, T, N, nh, h, 0.3 + R() * 0.22, R, nb));
    }
  }
  const m = (list) => { const g = mergeGeometries(list); list.forEach((x) => x.dispose()); return g; };
  return { walls: m(walls), floors: m(floors), ceils: m(ceils) };
}

export function buildColliders(world) {
  if (!world) return;
  const E = 0.22, half = CELL / 2;
  for (let r = 0; r < H; r++) {
    let c = 0;
    while (c < W) {
      if (isWalk(c, r)) { c++; continue; }
      const s = c; while (c < W && !isWalk(c, r)) c++;
      world.addBox(new THREE.Vector3(cx(s) - half - E, -0.5, cz(r) - half - E), new THREE.Vector3(cx(c - 1) + half + E, 14, cz(r) + half + E));
    }
    // floor slab (gap under the bone lift)
    const lc = MAP[r].indexOf('L');
    if (lc < 0) world.addBox(new THREE.Vector3(cx(0) - half, -2, cz(r) - half), new THREE.Vector3(cx(W - 1) + half, 0, cz(r) + half));
    else {
      world.addBox(new THREE.Vector3(cx(0) - half, -2, cz(r) - half), new THREE.Vector3(cx(lc) - half, 0, cz(r) + half));
      world.addBox(new THREE.Vector3(cx(lc) + half, -2, cz(r) - half), new THREE.Vector3(cx(W - 1) + half, 0, cz(r) + half));
      // spinal shaft walls below the lift
      const x = cx(lc), z = cz(r);
      world.addBox(new THREE.Vector3(x - half - 2, -90, z - half - 2), new THREE.Vector3(x - half, 0, z + half + 2));
      world.addBox(new THREE.Vector3(x + half, -90, z - half - 2), new THREE.Vector3(x + half + 2, 0, z + half + 2));
      world.addBox(new THREE.Vector3(x - half, -90, z - half - 2), new THREE.Vector3(x + half, 0, z - half));
      world.addBox(new THREE.Vector3(x - half, -90, z + half), new THREE.Vector3(x + half, 0, z + half + 2));
    }
  }
  world.bounds = { minX: cx(0) - 2, maxX: cx(W - 1) + 2, minZ: cz(0) - 2, maxZ: cz(H - 1) + 2 };
  world.killY = -150;
}

// ------------------------------------------------------------------ shaders
export const NOISE = `
float l4h(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float l4n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(l4h(i), l4h(i + vec3(1,0,0)), f.x), mix(l4h(i + vec3(0,1,0)), l4h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(l4h(i + vec3(0,0,1)), l4h(i + vec3(1,0,1)), f.x), mix(l4h(i + vec3(0,1,1)), l4h(i + vec3(1,1,1)), f.x), f.y), f.z); }
float l4f(vec3 p){ return l4n3(p) * 0.6 + l4n3(p * 2.13 + 7.7) * 0.4; }
`;

// kind 0 walls (breathing, drips), 1 floor (puddles + sheen), 2 ceiling (breathing sag)
export function patchShell(mat, U, kind) {
  const amp = kind === 0 ? '1.0' : kind === 1 ? '0.1' : '0.8';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float aMask; uniform float uL4T; uniform float uL4Br; varying vec3 vL4W;
${NOISE}`).replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec3 wp = position;
    float br = sin(uL4T * 1.15 + wp.x * 0.29 + wp.z * 0.21) * 0.6 + sin(uL4T * 0.53 + wp.z * 0.4) * 0.4;
    float n = l4f(wp * 0.62) - 0.5;
    transformed += objectNormal * aMask * (n * 0.55 + br * 0.13 * uL4Br) * ${amp};
    vL4W = wp; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
#define L4KIND ${kind}
varying vec3 vL4W; uniform float uL4T; uniform float uL4Alarm; uniform float uL4Dim; uniform vec3 uL4Src;
${NOISE}`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  {
  #if L4KIND == 1
    float pud = smoothstep(0.48, 0.66, l4f(vec3(vL4W.xz * 0.42, 1.3)));
    roughnessFactor = mix(roughnessFactor, 0.05, pud);
  #else
    float drip = l4n3(vec3(vL4W.x * 2.6 + vL4W.z * 2.6, vL4W.y * 0.35 - uL4T * 0.05, vL4W.z * 1.3));
    roughnessFactor *= mix(0.3, 1.0, smoothstep(0.3, 0.75, drip));
  #endif
  }`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    float t = uL4T;
    float d = length(vL4W - uL4Src);
    float sp = 1.7 + uL4Alarm * 4.0;
    float w = pow(0.5 + 0.5 * sin(d * 0.33 - t * sp), 7.0);
    float w2 = pow(0.5 + 0.5 * sin(d * 0.09 - t * 0.6), 3.0);
    float fl = step(0.86, l4h(floor(vL4W * 0.2) + 3.1)) * step(0.45, l4n3(vec3(t * 6.0, floor(vL4W.xz * 0.2))));
    totalEmissiveRadiance *= (0.3 + 1.9 * w + 0.5 * w2) * (1.0 - 0.8 * fl) * uL4Dim;
  #if L4KIND == 1
    float fr = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
    float wet = smoothstep(0.45, 0.7, l4f(vec3(vL4W.xz * 0.42, 1.3)));
    totalEmissiveRadiance += emissive * (0.12 + 0.6 * w) * fr * (0.25 + 0.75 * wet) * uL4Dim;
  #endif
    totalEmissiveRadiance += vec3(0.9, 0.04, 0.03) * uL4Alarm * (0.55 + 0.45 * sin(t * 4.2)) * 0.22 * (0.15 + diffuseColor.r * 2.0);
  }`);
  };
  mat.customProgramCacheKey = () => 'l4shell' + kind;
  mat.needsUpdate = true;
}

// Instanced organic blobs (egg sacs, alveoli): per-instance pulse + translucent inner glow toward the viewer.
export function patchPulse(mat, U, key, amp, speed, glow) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uL4T; varying float vL4P;`).replace('#include <begin_vertex>', `#include <begin_vertex>
  {
  #ifdef USE_INSTANCING
    vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  #else
    vec3 ip = vec3(0.0);
  #endif
    float ph = dot(ip, vec3(1.7, 0.9, 1.3));
    float p = sin(uL4T * ${speed.toFixed(2)} + ph);
    vL4P = p * 0.5 + 0.5;
    transformed *= 1.0 + ${amp.toFixed(3)} * p;
    transformed.y += ${(amp * 0.5).toFixed(3)} * p * position.y;
  }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vL4P; uniform float uL4Dim;`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float facing = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
    totalEmissiveRadiance *= (0.35 + 0.9 * pow(facing, 1.6) + ${glow.toFixed(2)} * vL4P) * (0.4 + 0.6 * uL4Dim); }`);
  };
  mat.customProgramCacheKey = () => 'l4pulse' + key;
  mat.needsUpdate = true;
}

// Nerve stems: light pulses climbing toward the ceiling; uSev fades a severed stem to dead grey.
export function patchStem(mat, U, key, sev) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); sh.uniforms.uSev = sev;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uL4T; varying vec3 vL4W;`).replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec4 wp4 = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp4 = instanceMatrix * wp4;
  #endif
    vL4W = (modelMatrix * wp4).xyz;
    transformed.xz *= 1.0 + 0.08 * sin(uL4T * 3.0 - vL4W.y * 1.4) * smoothstep(1.3, 0.4, length(transformed.xz)); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vL4W; uniform float uL4T; uniform float uL4Alarm; uniform float uSev;`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float up = pow(0.5 + 0.5 * sin(vL4W.y * 1.6 - uL4T * (3.2 + uL4Alarm * 6.0) + (vL4W.x + vL4W.z) * 0.7), 5.0);
    float fib = 0.6 + 0.4 * sin(atan(vL4W.x, vL4W.z) * 9.0 + vL4W.y * 2.0);
    totalEmissiveRadiance *= (0.25 + 2.4 * up) * fib * (1.0 - uSev);
    diffuseColor.rgb *= 1.0 - 0.6 * uSev; }`);
  };
  mat.customProgramCacheKey = () => 'l4stem' + key;
  mat.needsUpdate = true;
}

// ------------------------------------------------------------------ FX layer (pure visuals)
const SHAFT_VS = `varying vec3 vW; varying vec3 vN; varying float vY;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vY = uv.y;
  gl_Position = projectionMatrix * viewMatrix * w; }`;
const SHAFT_FS = NOISE + `uniform float uT; uniform vec3 uCol; uniform float uI;
varying vec3 vW; varying vec3 vN; varying float vY;
void main(){
  vec3 V = normalize(cameraPosition - vW);
  float e = abs(dot(normalize(vN), V)); e *= e;
  float n = l4f(vec3(vW.x * 0.9 + vW.z * 0.7, vW.y * 0.22 - uT * 0.3, 0.5));
  float s = l4n3(vec3((vW.x - vW.z) * 3.1 + vW.y * 0.04, uT * 0.2, 2.0)); s = s * s;
  float a = e * e * smoothstep(0.0, 0.35, vY) * (0.2 + 0.8 * vY * vY) * (0.25 + n * n * 1.4) * (0.25 + 1.4 * s);
  a *= smoothstep(0.6, 3.0, length(cameraPosition - vW));
  gl_FragColor = vec4(uCol * (a * uI), 1.0);
}`;
const MIST_VS = `varying vec3 vW;
void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const MIST_FS = NOISE + `uniform float uT; uniform vec3 uCol; uniform float uA;
varying vec3 vW;
void main(){
  vec3 p = vec3(vW.xz * 0.24, vW.y * 2.7);
  float n = l4f(p + vec3(uT * 0.05, uT * 0.03, 0.0));
  float m = l4f(p * 1.7 - vec3(uT * 0.04, -uT * 0.06, 0.0) + n * 1.3);
  float a = smoothstep(0.4, 1.0, n * 0.62 + m * 0.62) * uA;
  float d = length(cameraPosition.xz - vW.xz);
  a *= smoothstep(0.5, 2.6, d) * exp(-d * 0.04);
  gl_FragColor = vec4(uCol, a);
}`;
// instanced billboards: aG = (w, h, phase, kind); aC = colour; aI = intensity (dynamic)
const GLOW_VS = `attribute vec4 aG; attribute vec3 aC; attribute float aI; uniform float uT;
varying vec2 vUv; varying vec3 vC;
void main(){
  vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 w = c + r * position.x * aG.x + u * position.y * aG.y;
  float b = 0.82 + 0.18 * sin(uT * (aG.w > 0.5 ? 9.0 : 2.0) + aG.z);
  vC = aC * aI * b; vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const GLOW_FS = `varying vec2 vUv; varying vec3 vC;
void main(){ float d = length(vUv * 2.0 - 1.0); float a = pow(max(0.0, 1.0 - d), 2.4) + 0.5 * pow(max(0.0, 1.0 - d * 3.5), 3.0);
  gl_FragColor = vec4(vC * a, 1.0); }`;
const SPORE_VS = `attribute vec4 aS; uniform float uT; uniform float uPx; varying float vA; varying float vK;
void main(){
  vec3 p = position;
  p.x += sin(uT * 0.21 * aS.y + aS.x * 6.0) * 0.6; p.z += cos(uT * 0.17 * aS.y + aS.x * 4.0) * 0.6;
  p.y += mod(uT * 0.12 * aS.y + aS.x * 3.0, 3.0) - 1.5;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uPx * aS.z / max(0.1, -mv.z), 1.0, 40.0);
  vA = (0.5 + 0.5 * sin(uT * 2.0 + aS.x * 30.0)) * smoothstep(26.0, 6.0, -mv.z) * smoothstep(0.3, 1.2, -mv.z); vK = aS.w;
}`;
const SPORE_FS = `uniform vec3 uC0; uniform vec3 uC1; uniform float uDim; varying float vA; varying float vK;
void main(){ float d = length(gl_PointCoord * 2.0 - 1.0); if (d > 1.0) discard; float a = pow(1.0 - d, 2.0) * vA;
  gl_FragColor = vec4(mix(uC0 * uDim, uC1, vK) * a, 1.0); }`;
const ABYSS_FS = NOISE + `uniform float uT; uniform float uB; varying vec2 vUv;
void main(){
  vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
  float beat = pow(max(0.0, sin(uT * 2.4)), 8.0) + 0.6 * pow(max(0.0, sin(uT * 2.4 - 0.6)), 10.0);
  float sw = l4f(vec3(a * 2.0 + uT * 0.15, r * 3.0 - uT * 0.4, 0.0));
  float core = smoothstep(0.7, 0.0, r) * (0.35 + 0.65 * sw) * (0.5 + 0.8 * beat);
  float vein = pow(0.5 + 0.5 * sin(a * 11.0 + sw * 6.0 + r * 4.0), 18.0) * smoothstep(1.0, 0.2, r);
  vec3 col = vec3(1.0, 0.16, 0.08) * core * 1.6 + vec3(0.2, 0.9, 0.85) * vein * 0.5 * (0.4 + beat);
  gl_FragColor = vec4(col * uB * smoothstep(1.0, 0.75, r), 1.0);
}`;

export class HiveFx {
  constructor(lv) { this.lv = lv; this.T = { value: 0 }; }
  _keep(o) { this.lv.disp.push(o); return o; }
  _sm(o) { return this._keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, ...o })); }

  build({ floorCells, shafts, glows, toxic }) {
    const lv = this.lv, low = lv.low, R = mulberry32(7171), m4 = new THREE.Matrix4();
    // light shafts from ceiling orifices
    this.shaftMat = this._sm({ vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS, side: THREE.DoubleSide,
      uniforms: { uT: this.T, uCol: { value: new THREE.Color(0x6fe6d8) }, uI: { value: 0.55 } } });
    const sg = shafts.map(([x, z, h, rt, rb]) => { const g = new THREE.CylinderGeometry(rt, rb, h, 16, 1, true); g.translate(x, h / 2, z); return g; });
    if (sg.length) { const g = this._keep(mergeGeometries(sg)); sg.forEach((x) => x.dispose()); const m = new THREE.Mesh(g, this.shaftMat); m.renderOrder = 6; m.frustumCulled = false; lv.root.add(m); }
    // floor mist (dark rose) + toxic haze (sick yellow-green)
    const mg = this._keep(new THREE.PlaneGeometry(CELL, CELL)); mg.rotateX(-Math.PI / 2);
    const mk = (col, a, cells, layers) => {
      const mat = this._sm({ vertexShader: MIST_VS, fragmentShader: MIST_FS, blending: THREE.NormalBlending, uniforms: { uT: this.T, uCol: { value: new THREE.Color(col) }, uA: { value: a } } });
      const mesh = new THREE.InstancedMesh(mg, mat, Math.max(1, cells.length * layers.length)); let k = 0;
      for (const y of layers) for (const [x, z] of cells) { m4.makeTranslation(x, y, z); mesh.setMatrixAt(k++, m4); }
      mesh.count = k; mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = false; mesh.renderOrder = 4; lv.root.add(mesh); return mat;
    };
    this.mistMat = mk(0x3a1018, 0.5, floorCells.map(([c, r]) => [cx(c), cz(r)]), low ? [0.3] : [0.2, 0.65]);
    const tox = [];
    for (const [c, r] of floorCells) { const x = cx(c), z = cz(r); if (toxic.some(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) < tr)) tox.push([x, z]); }
    this.toxMat = tox.length ? mk(0x8a9a22, 0.55, tox, low ? [0.5, 1.4] : [0.35, 0.95, 1.6, 2.3]) : null;
    // glow billboards
    const bg = this._keep(new THREE.PlaneGeometry(1, 1));
    this.glowMat = this._sm({ vertexShader: GLOW_VS, fragmentShader: GLOW_FS, uniforms: { uT: this.T } });
    const n = Math.max(1, glows.length), gm = new THREE.InstancedMesh(bg, this.glowMat, n);
    const aG = new Float32Array(n * 4), aC = new Float32Array(n * 3), aI = new Float32Array(n);
    const col = new THREE.Color();
    glows.forEach((gl, i) => { m4.makeTranslation(gl.x, gl.y, gl.z); gm.setMatrixAt(i, m4); aG.set([gl.w, gl.h, gl.ph || i * 1.7, gl.fast ? 1 : 0], i * 4); col.set(gl.color); aC.set([col.r, col.g, col.b], i * 3); aI[i] = gl.i ?? 1; });
    bg.setAttribute('aG', new THREE.InstancedBufferAttribute(aG, 4));
    this.aC = new THREE.InstancedBufferAttribute(aC, 3); this.aC.setUsage(THREE.DynamicDrawUsage); bg.setAttribute('aC', this.aC);
    this.aI = new THREE.InstancedBufferAttribute(aI, 1); this.aI.setUsage(THREE.DynamicDrawUsage); bg.setAttribute('aI', this.aI);
    gm.count = glows.length; gm.instanceMatrix.needsUpdate = true; gm.frustumCulled = false; gm.renderOrder = 7; lv.root.add(gm);
    // spores (shader-driven drift, no CPU per frame)
    const N = low ? 600 : 1400, pos = new Float32Array(N * 3), aS = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const [c, r] = floorCells[(R() * floorCells.length) | 0], x = cx(c) + (R() - 0.5) * CELL, z = cz(r) + (R() - 0.5) * CELL;
      const isTox = toxic.some(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) < tr);
      pos.set([x, 0.3 + R() * (cellH(c, r) - 0.6), z], i * 3); aS.set([R(), 0.5 + R(), 0.02 + R() * 0.05 + (isTox ? 0.03 : 0), isTox ? 1 : 0], i * 4);
    }
    const pg = this._keep(new THREE.BufferGeometry());
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('aS', new THREE.BufferAttribute(aS, 4));
    this.sporeMat = this._sm({ vertexShader: SPORE_VS, fragmentShader: SPORE_FS, uniforms: { uT: this.T, uPx: { value: 520 }, uC0: { value: new THREE.Color(0x5ff0e0) }, uC1: { value: new THREE.Color(0xc8e040) }, uDim: { value: 1 } } });
    const pts = new THREE.Points(pg, this.sporeMat); pts.frustumCulled = false; pts.renderOrder = 5; lv.root.add(pts);
  }
  abyss(x, y, z, r) {
    this.abyssMat = this._keep(new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: ABYSS_FS, uniforms: { uT: this.T, uB: { value: 1 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const g = this._keep(new THREE.CircleGeometry(r, 48)); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, this.abyssMat); m.position.set(x, y, z); m.renderOrder = 3; this.lv.root.add(m); return m;
  }
  setGlow(i, color, intensity) {
    if (!this.aI || i < 0 || i >= this.aI.count) return;
    if (color != null) { const c = this._c.set(color); this.aC.setXYZ(i, c.r, c.g, c.b); this.aC.needsUpdate = true; }
    if (intensity != null) { this.aI.setX(i, intensity); this.aI.needsUpdate = true; }
  }
  update(t, dim) { this.T.value = t; if (this.sporeMat) this.sporeMat.uniforms.uDim.value = 0.35 + 0.65 * dim; if (this.shaftMat) this.shaftMat.uniforms.uI.value = 0.55 * (0.3 + 0.7 * dim); }
}
HiveFx.prototype._c = new THREE.Color();
