// CHAPTER VI — MIRROR: shaders (owner: L6). Sky with stars that move wrong, instanced light shafts, mirror-door surface.
import * as THREE from 'three';

const HASH = `
float h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;

// Backdrop sphere: deep space, faint blue nebula, stars that crawl in a differential swirl (wrong) and blink out.
export const SKY_VS = `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const SKY_FS = `
uniform float uTime; uniform float uWrong; uniform float uInv; varying vec3 vDir;
${HASH}
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float stars(vec3 d, float scale, float thr){
  vec3 p = d * scale; vec3 i = floor(p); vec3 f = fract(p) - 0.5;
  vec3 o = h33(i) - 0.5; float b = h13(i + 7.1);
  float s = smoothstep(0.08, 0.0, length(f - o * 0.7)) * step(thr, b);
  float tw = 0.6 + 0.4 * sin(uTime * (1.0 + b * 4.0) + b * 40.0);
  return s * tw * (0.4 + 1.6 * fract(b * 13.0));
}
void main(){
  vec3 d = normalize(vDir);
  // wrong motion: stars orbit an axis, faster near it, and the whole field drifts backwards in pulses
  float lat = d.y; float sw = uWrong * (0.15 * uTime + 0.9 * sin(uTime * 0.21) * (1.0 - abs(lat)));
  d.xz = rot(sw * (1.2 - abs(lat))) * d.xz;
  d.xy = rot(uWrong * 0.05 * sin(uTime * 0.13 + d.z * 3.0)) * d.xy;
  float n = vn(d * 3.0 + vec3(0.0, uTime * 0.01, 0.0)) * 0.6 + vn(d * 7.0) * 0.4;
  vec3 col = vec3(0.004, 0.008, 0.016) + vec3(0.02, 0.05, 0.09) * pow(n, 3.0) * 1.6 + vec3(0.05, 0.02, 0.06) * pow(vn(d * 2.0 + 4.0), 4.0);
  float s = (stars(d, 90.0, 0.78) + stars(d, 190.0, 0.86) * 0.7 + stars(d, 40.0, 0.95) * 1.6) * 1.8;
  // the starless patch: a dark region that eats stars, slowly breathing
  vec3 pc = normalize(vec3(0.3, 0.25, -1.0));
  float dk = smoothstep(0.86 - 0.04 * sin(uTime * 0.3), 0.97, dot(normalize(vDir), pc));
  s *= 1.0 - dk; col *= 1.0 - dk * 0.9;
  // blinking-out stars when wrong
  s *= 1.0 - uWrong * step(0.93, h13(floor(d * 90.0) + floor(uTime * 0.7)));
  col += vec3(0.8, 0.88, 1.0) * s;
  col = mix(col, vec3(0.86, 0.85, 0.83) - col * 0.9, uInv);
  gl_FragColor = vec4(col, 1.0);
}`;

export function makeSky(radius = 150) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uWrong: { value: 0.15 }, uInv: { value: 0 } }, vertexShader: SKY_VS, fragmentShader: SKY_FS,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const geo = new THREE.SphereGeometry(radius, 48, 24);
  const m = new THREE.Mesh(geo, mat); m.renderOrder = -10; m.frustumCulled = false;
  return { mesh: m, mat, geo };
}

// Instanced volumetric light shaft: an open cone, brightest at the top, fading down and at grazing angles.
const SHAFT_VS = `
varying float vH; varying float vF;
void main(){
  vec4 lp = vec4(position, 1.0);
  #ifdef USE_INSTANCING
  lp = instanceMatrix * lp;
  #endif
  vec4 wp = modelMatrix * lp;
  vH = uv.y;
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vec3 v = normalize(cameraPosition - wp.xyz);
  vF = abs(dot(n, v));
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const SHAFT_FS = `
uniform vec3 uCol; uniform float uI; uniform float uTime; varying float vH; varying float vF;
void main(){
  float a = pow(vH, 1.6) * smoothstep(0.0, 0.6, vF) * uI;
  a *= 0.85 + 0.15 * sin(uTime * 1.7 + vH * 6.0);
  gl_FragColor = vec4(uCol * a, a);
}`;
export function makeShaftMaterial(color, intensity) {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(color) }, uI: { value: intensity }, uTime: { value: 0 } }, vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

// Mirror door: a liquid quicksilver membrane that ripples and shows a smeared, inverted reflection-ish sheen.
const MIR_VS = `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const MIR_FS = `
uniform float uTime; uniform vec3 uTint; varying vec2 vUv; varying vec3 vW;
${HASH}
void main(){
  vec2 p = vUv - 0.5;
  float r = length(p * vec2(1.0, 0.55));
  float rip = sin(r * 40.0 - uTime * 3.0) * 0.5 + 0.5;
  float n = vn(vec3(vUv * vec2(4.0, 8.0), uTime * 0.35)) * 0.7 + vn(vec3(vUv * 18.0, uTime)) * 0.3;
  float sheen = smoothstep(0.35, 0.95, n + rip * 0.15);
  vec3 col = mix(vec3(0.03, 0.035, 0.04), vec3(0.75, 0.8, 0.85), sheen * 0.55);
  col += uTint * pow(1.0 - smoothstep(0.0, 0.5, abs(p.x) * 2.0 - 0.6), 2.0) * 0.4;
  float edge = smoothstep(0.42, 0.5, max(abs(p.x), abs(p.y)));
  col += uTint * edge * 2.5;
  gl_FragColor = vec4(col, 0.92);
}`;
export function makeMirrorDoorMaterial(tint) {
  return new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uTint: { value: new THREE.Color(tint) } }, vertexShader: MIR_VS, fragmentShader: MIR_FS, transparent: true, side: THREE.DoubleSide });
}

// merge non-indexed geometries (position/normal/uv)
export function mergeGeos(list) {
  let n = 0; const parts = [];
  for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; parts.push(g); n += g.attributes.position.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of parts) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += c;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}
