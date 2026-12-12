// CHAPTER IV — THE LONG NIGHT: shaders (owner: L5). Pure visuals, no gameplay state.
// - The Maw: camera-following backdrop sphere with a ray-marched, gravitationally lensed black hole (Schwarzschild
//   bending a = -1.5 h^2 p / r^5, thin Keplerian accretion disk with Doppler beaming, lensed far-side arc over the
//   shadow, photon ring, lensed star field). Drawn AFTER opaque geometry with depth test so walls early-z reject it;
//   only pixels seen through windows pay for the march.
// - Additive light shafts, drifting floor mist, instanced glow billboards, and the station shell patch
//   (world-space box UVs, frost creeping up from the floor and down from the ceiling, wet sheen, emergency wash).
import * as THREE from 'three';

export const NOISE = `
float l5h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float l5n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(l5h(i), l5h(i + vec2(1.0, 0.0)), f.x), mix(l5h(i + vec2(0.0, 1.0)), l5h(i + vec2(1.0, 1.0)), f.x), f.y); }
float l5f(vec2 p){ return l5n(p) * 0.55 + l5n(p * 2.17 + vec2(7.1, 3.7)) * 0.3 + l5n(p * 4.9 + vec2(1.3, 9.2)) * 0.15; }
`;

// ------------------------------------------------------------------ the Maw
const BH_VS = `varying vec3 vW;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const BH_FS = `
uniform float uT; uniform vec3 uBH; uniform vec3 uN; uniform vec3 uX; uniform vec3 uY; uniform float uDist; uniform float uI; uniform float uWarp;
varying vec3 vW;
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 stars(vec3 d, float sc, float th){
  vec3 p = d * sc; vec3 c = floor(p); vec3 f = fract(p) - 0.5;
  float h = h3(c); float k = h3(c + 17.3);
  vec3 o = vec3(k, h3(c + 4.1), h3(c + 8.7)) - 0.5;
  float s = 1.0 - smoothstep(0.0, 0.28, length(f - o * 0.5)); s *= s;
  float tw = 0.7 + 0.3 * sin(uT * (0.6 + 2.0 * k) + h * 91.0);
  return mix(vec3(0.6, 0.72, 1.0), vec3(1.0, 0.85, 0.7), k) * s * step(th, h) * tw * (0.4 + 2.2 * (h - th) / (1.0 - th));
}
vec3 space(vec3 d){
  vec3 c = vec3(0.002, 0.003, 0.008);
  float neb = n2(vec2(atan(d.z, d.x) * 2.0, d.y * 3.0) + 3.0) * n2(vec2(atan(d.z, d.x) * 5.0, d.y * 7.0));
  c += vec3(0.02, 0.012, 0.03) * neb;
  c += stars(d, 140.0, 0.93) + stars(d, 320.0, 0.965) * 0.7;
  return c;
}
vec3 diskCol(vec3 hit, vec3 vdir, float r){
  float rin = 2.6, rout = 11.5;
  float phi = atan(dot(hit, uY), dot(hit, uX));
  float spin = uT * 0.9 * pow(rin / r, 1.5);
  float sw = n2(vec2(r * 2.3, (phi + spin) * 4.0)) * 0.6 + n2(vec2(r * 6.1, (phi + spin * 1.3) * 11.0)) * 0.4;
  float lanes = 0.55 + 0.45 * sin(r * 5.5 + sw * 3.0);
  float temp = pow(rin / r, 1.35);
  vec3 c = mix(vec3(0.85, 0.22, 0.04), vec3(1.0, 0.62, 0.25), smoothstep(0.15, 0.55, temp));
  c = mix(c, vec3(1.0, 0.93, 0.82), smoothstep(0.55, 0.95, temp));
  vec3 vel = normalize(cross(uN, hit));
  float beam = dot(vel, -vdir);
  float dop = pow(max(0.2, 1.0 + 0.5 * beam), 2.5);
  c *= mix(vec3(1.0, 0.8, 0.65), vec3(0.85, 0.95, 1.15), smoothstep(-0.4, 0.8, beam));
  float a = smoothstep(rin, rin + 0.45, r) * smoothstep(rout, rout * 0.55, r);
  return c * a * (0.35 + 1.2 * sw * lanes) * temp * 1.1 * dop;
}
void main(){
  vec3 rd = normalize(vW - cameraPosition);
  float ang = acos(clamp(dot(rd, uBH), -1.0, 1.0));
  vec3 col = vec3(0.0);
  float glow = exp(-ang * 4.0);
  if (ang < 1.15) {
    vec3 p = -uBH * uDist; vec3 v = rd;
    vec3 hh = cross(p, v); float hsq = dot(hh, hh);
    float alpha = 0.0; float rmin = 1e5; bool hole = false;
    for (int i = 0; i < BH_STEPS; i++) {
      float r = length(p);
      rmin = min(rmin, r);
      if (r < 1.0) { hole = true; break; }
      if (r > uDist * 1.25 && dot(p, v) > 0.0) break;
      float dt = clamp(0.11 * r, 0.04, 2.5);
      vec3 pp = p;
      v += -1.5 * hsq * p / pow(r, 5.0) * dt;
      p += v * dt;
      float s0 = dot(pp, uN), s1 = dot(p, uN);
      if (s0 * s1 < 0.0) {
        vec3 hit = mix(pp, p, s0 / (s0 - s1));
        float rr = length(hit);
        if (rr > 2.4 && rr < 12.0) {
          vec3 dc = diskCol(hit, normalize(v), rr);
          float a = clamp(length(dc) * 0.8, 0.0, 0.95);
          col += (1.0 - alpha) * dc;
          alpha += (1.0 - alpha) * a;
          if (alpha > 0.97) break;
        }
      }
    }
    if (!hole) col += (1.0 - alpha) * space(normalize(v));
    // photon ring + soft inner halo
    col += vec3(1.0, 0.7, 0.42) * 0.6 * exp(-max(0.0, rmin - 1.5) * 12.0) * (hole ? 0.0 : 1.0);
  } else {
    col = space(rd);
  }
  col += vec3(1.0, 0.42, 0.12) * glow * 0.05;
  // gravitational warp ripple (launch): brighten + swirl near the hole
  col += vec3(0.6, 0.8, 1.0) * uWarp * exp(-ang * 2.5) * (0.5 + 0.5 * sin(ang * 40.0 - uT * 12.0));
  gl_FragColor = vec4(col * uI, 1.0);
}`;

export function buildMaw(low) {
  const B = new THREE.Vector3(0.0, 0.26, -1).normalize();
  // disk normal: mostly world-up, tipped ~9 degrees toward the viewer and rolled a little
  const N = new THREE.Vector3(0.18, 1, 0).normalize();
  N.addScaledVector(B, -N.dot(B) * 0.0).normalize();
  N.applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.1).normalize();
  const X = new THREE.Vector3().crossVectors(N, B).normalize(), Y = new THREE.Vector3().crossVectors(N, X).normalize();
  const mat = new THREE.ShaderMaterial({
    vertexShader: BH_VS, fragmentShader: BH_FS, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
    defines: { BH_STEPS: low ? 48 : 90 },
    uniforms: { uT: { value: 0 }, uBH: { value: B }, uN: { value: N }, uX: { value: X }, uY: { value: Y }, uDist: { value: 16.5 }, uI: { value: 1 }, uWarp: { value: 0 } },
  });
  const geo = new THREE.SphereGeometry(600, 48, 24);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 1; mesh.frustumCulled = false; mesh.name = 'l5_maw';
  return { mesh, mat, geo, dir: B };
}

// ------------------------------------------------------------------ shafts (additive, noisy, view-faded)
export const SHAFT_VS = `varying vec3 vW; varying vec3 vN; varying vec2 vUv;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w; }`;
export const SHAFT_FS = NOISE + `uniform float uT; uniform vec3 uCol; uniform float uI;
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
void main(){
  vec3 V = normalize(cameraPosition - vW);
  float e = abs(dot(normalize(vN), V)); e *= e;
  float n = l5f(vec2(vW.x * 0.7 + vW.z * 0.5, vW.y * 0.3 - uT * 0.25));
  float s = l5n(vec2((vW.x - vW.z) * 2.3 + vW.y * 0.05, uT * 0.15)); s = s * s;
  float a = e * smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.8, vUv.y) * (0.3 + n * n * 1.4) * (0.3 + 1.4 * s);
  a *= smoothstep(0.6, 3.0, length(cameraPosition - vW));
  gl_FragColor = vec4(uCol * (a * uI), 1.0);
}`;

// ------------------------------------------------------------------ floor mist (instanced planes)
export const MIST_VS = `varying vec3 vW;
void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const MIST_FS = NOISE + `uniform float uT; uniform vec3 uCol; uniform float uA;
varying vec3 vW;
void main(){
  vec2 p = vW.xz * 0.24 + vec2(vW.y * 3.1);
  float n = l5f(p + vec2(uT * 0.05, uT * 0.03));
  float m = l5f(p * 1.7 - vec2(uT * 0.04, -uT * 0.06) + n * 1.3);
  float a = smoothstep(0.4, 1.0, n * 0.62 + m * 0.62) * uA;
  float d = length(cameraPosition.xz - vW.xz);
  a *= smoothstep(0.5, 2.6, d) * exp(-d * 0.04);
  gl_FragColor = vec4(uCol, a);
}`;

// ------------------------------------------------------------------ glow billboards
// aG = (w, h, phase, kind): 0 red emergency (slow rotating pulse, off with power), 1 heater (warm steady),
// 2 fluorescent (off -> on with power, a few flicker), 3 reactor/console accent (uC3)
export const GLOW_VS = `attribute vec4 aG; uniform float uT; uniform float uPow; uniform float uFlick; uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
varying vec2 vUv; varying vec3 vC;
float gh(float x){ return fract(sin(x * 91.7) * 43758.55); }
void main(){
  vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 w = c + r * position.x * aG.x + u * position.y * aG.y;
  float k = aG.w, b;
  if (k < 0.5) { b = (0.12 + 1.3 * pow(max(0.0, sin(uT * 1.6 + aG.z)), 10.0)) * (1.0 - 0.85 * uPow); vC = uC0; }
  else if (k < 1.5) { b = 0.8 + 0.15 * sin(uT * 2.1 + aG.z) + 0.05 * sin(uT * 13.0 + aG.z * 3.0); vC = uC1; }
  else if (k < 2.5) {
    float fl = step(999.0, aG.z) * uFlick;
    b = uPow * (1.0 - 0.85 * fl * step(0.55, gh(floor(uT * 2.5) + aG.z))); vC = uC2;
  } else { b = 0.8 + 0.2 * sin(uT * 3.0 + aG.z); vC = uC3; }
  vC *= b; vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
export const GLOW_FS = `varying vec2 vUv; varying vec3 vC;
void main(){ float d = length(vUv * 2.0 - 1.0); float a = pow(max(0.0, 1.0 - d), 2.6) + 0.5 * pow(max(0.0, 1.0 - d * 3.2), 3.0);
  gl_FragColor = vec4(vC * a, 1.0); }`;

// ------------------------------------------------------------------ BH window glass: frost creeping in from the frame
export const GLASS_FS = NOISE + `uniform float uT; uniform vec3 uTint; varying vec3 vW; varying vec3 vN; varying vec2 vUv;
void main(){
  vec2 q = vUv;
  float edge = min(min(q.x, 1.0 - q.x) * 3.2, min(q.y, 1.0 - q.y) * 1.6);
  float n = l5f(vW.xy * 1.4 + vW.z * 0.3);
  float fr = smoothstep(0.55, 0.0, edge + (n - 0.5) * 0.5);
  float sp = step(0.985, l5h(floor(vW.xy * 60.0))) * fr;
  vec3 V = normalize(cameraPosition - vW);
  float fres = pow(1.0 - abs(dot(normalize(vN), V)), 3.0);
  vec3 c = uTint * (0.02 + fres * 0.12) + vec3(0.55, 0.68, 0.8) * fr * 0.22 + vec3(0.9, 0.95, 1.0) * sp * 0.6;
  gl_FragColor = vec4(c, clamp(0.04 + fr * 0.55 + fres * 0.2, 0.0, 0.85));
}`;

// ------------------------------------------------------------------ station shell patch
// kind: 0 wall, 1 floor, 2 ceiling, 3 props (no world UVs, frost only)
export function patchShell(mat, kind, U, uvScale = 1 / 3) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    const worldUV = kind !== 3;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL5W; varying vec3 vL5N;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  {
    vec4 l5p = vec4(transformed, 1.0); vec3 l5n = objectNormal;
  #ifdef USE_INSTANCING
    l5p = instanceMatrix * l5p; l5n = mat3(instanceMatrix) * l5n;
  #endif
    vL5W = (modelMatrix * l5p).xyz; vL5N = normalize(mat3(modelMatrix) * l5n);
  ${worldUV ? `
    vec2 l5uv = abs(vL5N.y) > 0.5 ? vL5W.xz : (abs(vL5N.x) > abs(vL5N.z) ? vec2(vL5W.z, vL5W.y) : vL5W.xy);
    l5uv *= ${uvScale.toFixed(5)};
  #ifdef USE_MAP
    vMapUv = l5uv;
  #endif
  #ifdef USE_BUMPMAP
    vBumpMapUv = l5uv;
  #endif
  #ifdef USE_EMISSIVEMAP
    vEmissiveMapUv = l5uv;
  #endif
  #ifdef USE_ROUGHNESSMAP
    vRoughnessMapUv = l5uv;
  #endif` : ''}
  }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
#define L5KIND ${kind}
varying vec3 vL5W; varying vec3 vL5N; uniform float uL5T; uniform float uL5Frost; uniform float uL5Pow; uniform vec3 uL5Emg; uniform float uL5Ceil;
${NOISE}
float l5frost(){
  float n = l5f(vL5W.xz * 0.6 + vL5W.y * 0.9);
  float n2 = l5f(vec2(vL5W.x + vL5W.z, vL5W.y) * 2.2);
  float low = smoothstep(1.4 + n * 1.1, 0.0, vL5W.y);
#if L5KIND == 2
  low = 1.0;
#endif
#if L5KIND == 1
  low = 0.75 * smoothstep(0.45, 0.85, n);
#endif
  float hi = smoothstep(uL5Ceil - 0.9 - n * 0.8, uL5Ceil, vL5W.y) * step(vL5W.y, uL5Ceil + 0.05);
  return clamp(max(low, hi) * smoothstep(0.25, 0.65, n2 * 0.6 + n * 0.6), 0.0, 1.0) * uL5Frost;
}`).replace('#include <map_fragment>', `#include <map_fragment>
  float l5fr = l5frost();
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.098, 0.118), l5fr * 0.65);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  // frost is micro-crystalline (rough): a glossy frost lobe sat right on the camera-mounted flashlight and blew props out to white
  roughnessFactor = mix(roughnessFactor, 0.64, l5fr);
#if L5KIND == 1
  roughnessFactor = mix(roughnessFactor, 0.26, smoothstep(0.6, 0.85, l5f(vL5W.xz * 0.3)));
#endif`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  metalnessFactor = mix(metalnessFactor, 0.0, l5fr);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    totalEmissiveRadiance *= 0.25 + 0.75 * uL5Pow;
    float l5e = pow(max(0.0, sin(uL5T * 1.6 + dot(vL5W.xz, vec2(0.05, 0.07)))), 10.0);
    totalEmissiveRadiance += uL5Emg * (1.0 - uL5Pow) * (0.012 + 0.05 * l5e) * (0.25 + diffuseColor.rgb * 1.5);
    float l5sp = step(0.992, l5h(floor(vL5W.xz * 23.0 + vL5W.y * 17.0))) * l5fr;
    totalEmissiveRadiance += vec3(0.5, 0.65, 0.8) * l5sp * 0.08;
  }`);
  };
  mat.customProgramCacheKey = () => 'l5shell' + kind;
  mat.needsUpdate = true;
}
