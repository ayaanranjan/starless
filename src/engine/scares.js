// STARLESS — scares.js (v2 core horror systems). LOCAL-only cosmetic jump scares, strobes, proximity triggers and the
// ambient scare director. Built by main.js: createScares(ctx) -> api; main wires ctx.scare / ctx.strobe /
// ctx.addTrigger / ctx.scareDirector to it and calls api.update(dt) every frame, api.resetLevel() on teardown.
// Everything here is procedural (canvas faces, primitive meshes) and honors ctx.settings.reduceFlashing.
import * as THREE from 'three';

const COOLDOWN_MS = 8000;
const HIDE_Y = -9999;

// ------------------------------------------------------------------ helpers
function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rgb = (c, a = 1) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

// ------------------------------------------------------------------ procedural faces
const VARIANTS = {
  pale:      { skin: [176, 168, 154], dark: [34, 26, 24], vein: [80, 12, 34], stretch: 1.0, eyes: 2, mouth: 1.0, blood: true },
  alien:     { skin: [112, 134, 116], dark: [12, 26, 20], vein: [18, 84, 70], stretch: 0.92, eyes: 4, pupils: '#aef6ff', mouth: 0.8, cranium: 1.35 },
  burnt:     { skin: [118, 58, 42], dark: [26, 6, 4], vein: [170, 46, 12], stretch: 1.06, eyes: 2, mouth: 1.25, blood: true },
  frost:     { skin: [196, 212, 224], dark: [26, 36, 52], vein: [64, 86, 130], stretch: 1.0, eyes: 2, mouth: 1.05, cracks: true, visor: true },
  stretched: { skin: [188, 176, 164], dark: [40, 30, 28], vein: [90, 20, 40], stretch: 1.38, eyes: 2, mouth: 1.7, blood: true, pupils: '#fff' },
  eyeless:   { skin: [92, 88, 94], dark: [10, 8, 12], vein: [40, 20, 50], stretch: 1.12, eyes: 0, mouth: 1.5, teeth: 2 },
};
const FACE_KINDS = ['pale', 'alien', 'burnt', 'frost', 'stretched', 'eyeless'];

function drawVein(g, R, x, y, ang, len, w, col, depth) {
  g.strokeStyle = col; g.lineCap = 'round';
  let px = x, py = y;
  const steps = 8 + (R() * 8 | 0);
  for (let i = 0; i < steps; i++) {
    ang += (R() - 0.5) * 0.9;
    const nx = px + Math.cos(ang) * len / steps, ny = py + Math.sin(ang) * len / steps;
    g.lineWidth = Math.max(0.6, w * (1 - i / steps));
    g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
    if (depth > 0 && R() < 0.22) drawVein(g, R, nx, ny, ang + (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.7), len * 0.5, w * 0.6, col, depth - 1);
    px = nx; py = ny;
  }
}

/** Draws a ghastly face on a new canvas. kind = VARIANTS key. alpha=true -> transparent outside the head. */
function drawFace(kind, W, H, seed, alpha) {
  const V = VARIANTS[kind] || VARIANTS.pale;
  const R = mulberry(seed >>> 0);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  if (!alpha) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); }
  const cx = W / 2, cy = H * 0.5;
  const rx = W * 0.34 * (V.cranium ? 1.05 : 1), ry = H * 0.4 * Math.min(1.18, V.stretch);
  // head silhouette, lit from above-left
  g.save();
  g.beginPath();
  if (V.cranium) {
    g.ellipse(cx, cy - ry * 0.18, rx * 1.12, ry * 0.82, 0, Math.PI, 0);
    g.ellipse(cx, cy + ry * 0.12, rx * 0.78, ry * 0.86, 0, 0, Math.PI);
  } else {
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  }
  g.closePath();
  const sk = g.createRadialGradient(cx - rx * 0.3, cy - ry * 0.45, rx * 0.1, cx, cy, ry * 1.15);
  sk.addColorStop(0, rgb(V.skin.map((v) => v * 1.12)));
  sk.addColorStop(0.55, rgb(V.skin.map((v) => v * 0.72)));
  sk.addColorStop(1, rgb(V.dark));
  g.fillStyle = sk; g.fill();
  g.clip();
  // mottled skin
  for (let i = 0; i < 260; i++) {
    const x = cx + (R() - 0.5) * rx * 2.2, y = cy + (R() - 0.5) * ry * 2.2, r = 2 + R() * W * 0.05;
    g.fillStyle = R() < 0.6 ? rgb(V.dark, 0.05 + R() * 0.12) : rgb(V.skin.map((v) => v * 1.2), 0.04 + R() * 0.06);
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // rim falloff so the head melts into the dark instead of reading as a clean oval
  g.save();
  g.translate(cx, cy); g.scale(rx / ry, 1);
  const rim = g.createRadialGradient(0, 0, ry * 0.5, 0, 0, ry * 1.02);
  rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(0.7, rgb(V.dark, 0.45)); rim.addColorStop(1, 'rgba(0,0,0,.95)');
  g.fillStyle = rim; g.fillRect(-ry * 2, -ry * 2, ry * 4, ry * 4);
  g.restore();
  // cheek hollows / brow shadow
  for (const s of [-1, 1]) {
    const hg = g.createRadialGradient(cx + s * rx * 0.48, cy + ry * 0.18, 2, cx + s * rx * 0.48, cy + ry * 0.18, rx * 0.42);
    hg.addColorStop(0, rgb(V.dark, 0.7)); hg.addColorStop(1, rgb(V.dark, 0));
    g.fillStyle = hg; g.fillRect(0, 0, W, H);
  }
  // veins
  const veinCol = rgb(V.vein, 0.55);
  for (let i = 0; i < 16; i++) {
    const a = R() * Math.PI * 2;
    drawVein(g, R, cx + Math.cos(a) * rx * 0.95, cy + Math.sin(a) * ry * 0.95, a + Math.PI + (R() - 0.5), rx * (0.5 + R() * 0.7), 1 + R() * W * 0.006, veinCol, 2);
  }
  // eye sockets
  const eyeY = cy - ry * 0.16;
  const sockets = [];
  if (V.eyes === 2) sockets.push([-0.36, 0], [0.36, 0]);
  if (V.eyes === 4) sockets.push([-0.42, -0.05], [0.42, -0.05], [-0.22, 0.16], [0.22, 0.16]);
  for (const [sx, sy] of sockets) {
    const ex = cx + sx * rx, ey = eyeY + sy * ry, er = rx * (V.eyes === 4 ? 0.15 : 0.22), eh = er * (1.15 + (V.stretch - 1) * 1.5);
    const sg = g.createRadialGradient(ex, ey, er * 0.2, ex, ey, er * 1.9);
    sg.addColorStop(0, 'rgba(0,0,0,1)'); sg.addColorStop(0.45, 'rgba(0,0,0,.95)'); sg.addColorStop(1, rgb(V.dark, 0));
    g.fillStyle = sg; g.beginPath(); g.ellipse(ex, ey, er * 1.9, eh * 1.9, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#000'; g.beginPath(); g.ellipse(ex, ey + eh * 0.1, er, eh, (R() - 0.5) * 0.3, 0, Math.PI * 2); g.fill();
    if (V.pupils) {
      g.fillStyle = V.pupils; g.shadowColor = V.pupils; g.shadowBlur = W * 0.02;
      g.beginPath(); g.arc(ex + (R() - 0.5) * er * 0.3, ey + eh * 0.15, Math.max(1.2, W * 0.006), 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0;
    }
    if (V.blood) { // black-red tears
      g.strokeStyle = 'rgba(40,0,4,.85)';
      for (let k = 0; k < 2; k++) {
        g.lineWidth = 1 + R() * W * 0.008;
        g.beginPath(); g.moveTo(ex + (R() - 0.5) * er, ey + eh * 0.8);
        g.quadraticCurveTo(ex + (R() - 0.5) * er * 1.5, ey + eh * 2.5, ex + (R() - 0.5) * er, ey + eh * (3 + R() * 3)); g.stroke();
      }
    }
  }
  // stretched mouth
  const my = cy + ry * (0.38 + (V.mouth - 1) * 0.12), mw = rx * 0.34, mh = ry * 0.25 * V.mouth;
  const mg = g.createRadialGradient(cx, my, 2, cx, my, mh * 1.6);
  mg.addColorStop(0, 'rgba(0,0,0,.9)'); mg.addColorStop(1, rgb(V.dark, 0));
  g.fillStyle = mg; g.beginPath(); g.ellipse(cx, my, mw * 1.6, mh * 1.5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#030000';
  g.beginPath();
  g.moveTo(cx - mw, my - mh * 0.25);
  g.bezierCurveTo(cx - mw * 0.6, my - mh * 1.05, cx + mw * 0.6, my - mh * 1.05, cx + mw, my - mh * 0.25);
  g.bezierCurveTo(cx + mw * 0.7, my + mh * 1.2, cx - mw * 0.7, my + mh * 1.2, cx - mw, my - mh * 0.25);
  g.fill();
  // teeth
  const nT = 9 + (R() * 6 | 0) + (V.teeth ? 6 : 0);
  g.fillStyle = 'rgba(214,204,176,.92)';
  for (let i = 0; i < nT; i++) {
    const t = (i + 0.5) / nT, tx = cx - mw * 0.85 + t * mw * 1.7;
    const topY = my - mh * (0.25 + 0.75 * Math.sin(t * Math.PI)), botY = my + mh * (0.1 + 0.95 * Math.sin(t * Math.PI));
    const tw = mw * 0.09 * (0.6 + R() * 0.8), tl = mh * (0.18 + R() * 0.35) * (V.teeth || 1);
    g.beginPath(); g.moveTo(tx - tw, topY); g.lineTo(tx + tw, topY); g.lineTo(tx + (R() - 0.5) * tw, topY + tl); g.fill();
    g.beginPath(); g.moveTo(tx - tw, botY); g.lineTo(tx + tw, botY); g.lineTo(tx + (R() - 0.5) * tw, botY - tl); g.fill();
  }
  // frost cracks
  if (V.cracks) {
    g.strokeStyle = 'rgba(235,248,255,.55)';
    for (let i = 0; i < 9; i++) drawVein(g, R, cx + (R() - 0.5) * rx, cy + (R() - 0.5) * ry, R() * 6.28, rx * 0.8, 1.2, 'rgba(235,248,255,.5)', 2);
  }
  g.restore();
  // cracked visor ring
  if (V.visor) {
    g.lineWidth = W * 0.035; g.strokeStyle = 'rgba(60,70,82,.95)';
    g.beginPath(); g.ellipse(cx, cy, rx * 1.12, ry * 1.08, 0, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(220,240,255,.6)';
    for (let i = 0; i < 6; i++) {
      const a = R() * 6.28; g.beginPath(); g.moveTo(cx + Math.cos(a) * rx * 1.1, cy + Math.sin(a) * ry * 1.06);
      g.lineTo(cx + Math.cos(a + 0.2) * rx * 0.6, cy + Math.sin(a + 0.25) * ry * 0.55); g.stroke();
    }
  }
  // grain + vignette (opaque full-screen variant only)
  if (!alpha) {
    try {
      const img = g.getImageData(0, 0, W, H), d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const n = (R() - 0.5) * 38;
        d[i] = clamp(d[i] + n, 0, 255); d[i + 1] = clamp(d[i + 1] + n, 0, 255); d[i + 2] = clamp(d[i + 2] + n, 0, 255);
      }
      g.putImageData(img, 0, 0);
    } catch (e) { /* tainted / no getImageData */ }
    const vg = g.createRadialGradient(cx, cy, Math.min(W, H) * 0.25, cx, cy, Math.max(W, H) * 0.65);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.95)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }
  return c;
}

// ------------------------------------------------------------------ factory
export function createScares(ctx) {
  const scene = ctx.scene;
  const faces = {};         // full-screen face canvases by kind (built lazily / in idle time)
  const texCache = {};      // CanvasTextures for 3D faces
  function faceCanvas(kind) {
    if (!faces[kind]) faces[kind] = drawFace(kind, 512, 640, (Math.random() * 1e9) | 0, false);
    return faces[kind];
  }
  function faceTex(kind) {
    if (!texCache[kind]) {
      const t = new THREE.CanvasTexture(drawFace(kind, 256, 320, 1234 + kind.length * 77, true));
      t.colorSpace = THREE.SRGBColorSpace;
      texCache[kind] = t;
    }
    return texCache[kind];
  }
  // warm the full-screen faces in idle time so the first scare has no hitch
  (function warm(i) {
    if (i >= FACE_KINDS.length) return;
    setTimeout(() => { try { faceCanvas(FACE_KINDS[i]); } catch (e) { /* ignore */ } warm(i + 1); }, 400 + i * 150);
  })(0);

  // ---------------------------------------------------------------- DOM layers
  let strobeEl = null, faceEl = null, darkEl = null;
  try {
    strobeEl = document.createElement('div');
    strobeEl.id = 'fx-strobe';
    Object.assign(strobeEl.style, { position: 'fixed', inset: '0', pointerEvents: 'none', opacity: '0', background: '#fff', willChange: 'opacity' });
    darkEl = document.createElement('div');
    darkEl.id = 'fx-dark';
    Object.assign(darkEl.style, { position: 'fixed', inset: '0', pointerEvents: 'none', opacity: '0', background: '#000', willChange: 'opacity' });
    const uiRoot = document.getElementById('ui');
    if (uiRoot && uiRoot.parentNode) { uiRoot.parentNode.insertBefore(strobeEl, uiRoot); uiRoot.parentNode.insertBefore(darkEl, uiRoot); }
    else { document.body.appendChild(strobeEl); document.body.appendChild(darkEl); }
    faceEl = document.createElement('div');
    faceEl.id = 'fx-face';
    Object.assign(faceEl.style, {
      position: 'fixed', inset: '0', pointerEvents: 'none', display: 'none', background: '#000', zIndex: '50',
      alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    });
    document.body.appendChild(faceEl);
  } catch (e) { /* no DOM */ }

  // ---------------------------------------------------------------- 3D rigs (persistent, hidden; compiled with the level)
  const geo = {
    torso: new THREE.CylinderGeometry(0.2, 0.13, 0.78, 8),
    limb: new THREE.CylinderGeometry(0.05, 0.03, 1, 6),
    head: new THREE.SphereGeometry(0.15, 14, 12),
    face: new THREE.PlaneGeometry(0.26, 0.34),
    leg: new THREE.CylinderGeometry(0.02, 0.012, 0.7, 5),
  };
  geo.limb.translate(0, -0.5, 0); // pivot at the shoulder/hip
  geo.leg.translate(0, -0.35, 0);
  function mkMat(color, opts) { return new THREE.MeshBasicMaterial(Object.assign({ color, fog: false }, opts || {})); }

  // lunge: head/torso snapping in front of the camera (drawn on top of everything)
  const lunge = new THREE.Group();
  lunge.name = 'scare-lunge'; lunge.userData.persistent = true; lunge.visible = false;
  const lSkin = mkMat(0x3a3634, { depthTest: false, depthWrite: false });
  const lFace = mkMat(0xbbbbbb, { depthTest: false, depthWrite: false, transparent: true, alphaTest: 0.05 });
  const lTorso = new THREE.Mesh(geo.torso, lSkin); lTorso.position.set(0, -0.62, 0.05); lTorso.renderOrder = 997;
  const lHead = new THREE.Mesh(geo.head, lSkin); lHead.scale.set(1.05, 1.45, 1); lHead.renderOrder = 998;
  const lFaceM = new THREE.Mesh(geo.face, lFace); lFaceM.position.set(0, -0.02, 0.152); lFaceM.renderOrder = 999;
  const lArms = [-1, 1].map((s) => {
    const a = new THREE.Mesh(geo.limb, lSkin); a.position.set(s * 0.26, -0.32, 0); a.rotation.set(-1.25, 0, s * 0.35); a.scale.set(1, 1.05, 1); a.renderOrder = 996; return a;
  });
  const lLegs = [];
  for (let i = 0; i < 8; i++) {
    const s = i < 4 ? -1 : 1, k = i % 4;
    const l = new THREE.Mesh(geo.leg, lSkin); l.position.set(s * 0.12, -0.05 - k * 0.07, -0.02);
    l.rotation.set(-0.4 + k * 0.15, 0, s * (1.2 + k * 0.18)); l.renderOrder = 996; lLegs.push(l);
  }
  lunge.add(lTorso, lHead, lFaceM, ...lArms, ...lLegs);

  // figure: full-body humanoid (blackout reveal is lit-looking; shadow variant is pure black)
  function buildFigure(mat, faceMat) {
    const f = new THREE.Group();
    const torso = new THREE.Mesh(geo.torso, mat); torso.position.y = 1.42;
    const hips = new THREE.Mesh(geo.head, mat); hips.scale.set(1.2, 0.8, 0.9); hips.position.y = 1.0;
    const neck = new THREE.Group(); neck.position.set(0, 1.84, 0); neck.rotation.set(0.25, 0, 0.42); // broken-neck tilt
    const head = new THREE.Mesh(geo.head, mat); head.scale.set(0.95, 1.35, 1); head.position.set(0, 0.16, 0.02);
    neck.add(head);
    torso.scale.set(0.8, 1, 0.75);
    f.add(torso, hips, neck);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(geo.limb, mat); arm.position.set(s * 0.21, 1.76, 0.03); arm.scale.set(0.7, 1.45, 0.7); arm.rotation.set(-0.12, 0, s * 0.08); f.add(arm);
      const leg = new THREE.Mesh(geo.limb, mat); leg.position.set(s * 0.1, 1.0, 0); leg.scale.set(1.25, 1.0, 1.25); f.add(leg);
    }
    if (faceMat) { const fm = new THREE.Mesh(geo.face, faceMat); fm.position.set(0, 0.14, 0.17); fm.scale.set(0.85, 0.95, 1); neck.add(fm); f.userData.face = fm; }
    return f;
  }
  const figMat = new THREE.MeshLambertMaterial({ color: 0x1d1a19 });
  const figFace = new THREE.MeshBasicMaterial({ color: 0xc8c8c8, transparent: true, alphaTest: 0.05 });
  const figure = buildFigure(figMat, figFace);
  figure.name = 'scare-figure'; figure.userData.persistent = true; figure.visible = false;
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false, transparent: true, opacity: 0.92, depthWrite: false });
  const shadow = buildFigure(shadowMat, null);
  shadow.name = 'scare-shadow'; shadow.userData.persistent = true; shadow.visible = false;
  // maps are set up front so swapping faces later never changes the shader program (no hitch mid-scare)
  try { lFace.map = faceTex('eyeless'); figFace.map = faceTex('pale'); } catch (e) { /* no canvas */ }
  for (const o of [lunge, figure, shadow]) { o.position.y = HIDE_Y; o.frustumCulled = false; }
  function ensureInScene() { for (const o of [lunge, figure, shadow]) if (o.parent !== scene) scene.add(o); }
  ensureInScene();

  // ---------------------------------------------------------------- state
  let lastScare = -1e9;
  let active = null;          // current visual scare { kind, t, dur, ... }
  let strobe = null;          // { t, dur, hz, color, intensity, reduce }
  const triggers = new Map(); // id -> { pos, radius, once, onEnter, inside }
  let trigSeq = 0;
  const dir = { t: 0, next: -1, check: 0 };
  let chroma = null;          // { base, amount, t, dur, last }
  const _cam = new THREE.Vector3(), _fwd = new THREE.Vector3(), _right = new THREE.Vector3(), _tmp = new THREE.Vector3();
  const _q = new THREE.Quaternion();

  const reduce = () => !!(ctx.settings && ctx.settings.reduceFlashing);
  const me = () => (ctx.getLocalPlayer ? ctx.getLocalPlayer() : null);
  const audio = (name, o) => { try { ctx.audio && ctx.audio.play && ctx.audio.play(name, o || {}); } catch (e) { /* ignore */ } };
  const playing = () => ctx.gameState === 'playing' && !ctx.cinematic && !!ctx.level;
  function canScare() {
    if (!playing()) return false;
    const p = me();
    return !(p && p.downed);
  }

  // ---- light modulation (strobe flicker / blackout). Preserves any intensity change the level makes meanwhile.
  const mod = { lights: null, base: [], last: [] };
  function modCollect() {
    if (mod.lights) return;
    mod.lights = []; mod.base = []; mod.last = [];
    const own = ctx.localPlayer && ctx.localPlayer.flashlight;
    try {
      scene.traverse((o) => {
        if (!o.isLight || o === own) return;
        mod.lights.push(o); mod.base.push(o.intensity); mod.last.push(NaN);
      });
    } catch (e) { /* ignore */ }
  }
  function modApply(f) {
    if (!mod.lights) return;
    for (let i = 0; i < mod.lights.length; i++) {
      const L = mod.lights[i];
      if (L.intensity !== mod.last[i]) mod.base[i] = L.intensity;
      const v = mod.base[i] * f;
      L.intensity = v; mod.last[i] = v;
    }
  }
  function modEnd() {
    if (!mod.lights) return;
    for (let i = 0; i < mod.lights.length; i++) {
      const L = mod.lights[i];
      if (L.intensity === mod.last[i]) L.intensity = mod.base[i];
    }
    mod.lights = null;
  }

  function chromaPulse(amount, dur) {
    const post = ctx.post;
    if (!post || !post.get || !post.set) return;
    let base = 0;
    try { base = chroma ? chroma.base : (+post.get().chroma || 0); } catch (e) { base = 0; }
    chroma = { base, amount: reduce() ? amount * 0.5 : amount, t: 0, dur, last: NaN };
  }
  function chromaUpdate(dt) {
    if (!chroma) return;
    const post = ctx.post;
    chroma.t += dt;
    const k = 1 - chroma.t / chroma.dur;
    try {
      const cur = +post.get().chroma;
      if (Number.isFinite(chroma.last) && Math.abs(cur - chroma.last) > 1e-4) chroma.base = cur; // someone else changed it
      if (k <= 0) { post.set({ chroma: chroma.base }); chroma = null; return; }
      const v = chroma.base + chroma.amount * k * k;
      post.set({ chroma: v }); chroma.last = v;
    } catch (e) { chroma = null; }
  }

  function flashlightOff(off) {
    const lp = ctx.localPlayer;
    if (!lp) return;
    try {
      if (off && lp.flashlight) lp.flashlight.intensity = 0;
      if (lp._beam) lp._beam.visible = !off;
      if (lp._motes) lp._motes.visible = !off;
    } catch (e) { /* ignore */ }
  }

  function camBasis() {
    const cam = ctx.camera;
    cam.getWorldPosition(_cam);
    cam.getWorldDirection(_fwd);
    _right.set(-_fwd.z, 0, _fwd.x).normalize(); // camera right on the ground plane
    return cam;
  }
  function groundAt(x, z, fromY) {
    try { const h = ctx.world.groundHeight(x, z, fromY); return Number.isFinite(h) ? h : null; } catch (e) { return null; }
  }
  function facePlayer(obj) {
    const dx = _cam.x - obj.position.x, dz = _cam.z - obj.position.z;
    obj.rotation.set(0, Math.atan2(dx, dz), 0);
  }

  // ---------------------------------------------------------------- scare kinds
  function startFace(opts) {
    if (!faceEl) return false;
    const kind = VARIANTS[opts.variant] ? opts.variant : pick(FACE_KINDS);
    let cv;
    try { cv = faceCanvas(kind); } catch (e) { return false; }
    faceEl.textContent = '';
    Object.assign(cv.style, { height: '118vh', width: 'auto', maxWidth: 'none', filter: 'contrast(1.25) saturate(.8)', imageRendering: 'auto' });
    faceEl.appendChild(cv);
    faceEl.style.display = 'flex';
    faceEl.style.opacity = reduce() ? '0' : '1';
    active = { kind: 'face', t: 0, dur: clamp(+opts.duration || rand(0.26, 0.38), 0.2, 0.6), cv };
    audio('stinger', { volume: 1 });
    audio('screech', { volume: 0.9, pitch: rand(0.8, 1.15) });
    try { ctx.fx.shake(0.85, 0.6); ctx.fx.pulseGlitch(0.9, 0.55); } catch (e) { /* ignore */ }
    chromaPulse(1.6, 0.7);
    return true;
  }
  function updateFace(dt) {
    const a = active, k = a.t / a.dur;
    if (k >= 1) {
      faceEl.style.display = 'none'; faceEl.textContent = '';
      try { ctx.fx.flash(0x2a0000, 0.45, 0.5); } catch (e) { /* ignore */ }
      active = null; return;
    }
    const red = reduce();
    let op = 1;
    if (red) op = Math.min(0.85, a.t / 0.09) * (k > 0.8 ? (1 - k) / 0.2 : 1);
    else if (k > 0.42 && k < 0.52) op = 0.0; // one hard flicker
    faceEl.style.opacity = op.toFixed(3);
    const j = red ? 3 : 14;
    const s = 1 + k * 0.22;
    a.cv.style.transform = 'translate(' + ((Math.random() - 0.5) * j).toFixed(1) + 'px,' + ((Math.random() - 0.5) * j).toFixed(1) + 'px) scale(' + s.toFixed(3) + ')';
  }

  const LUNGE_STYLE = {
    stalker: { face: 'eyeless', skin: 0x2b2a2e, head: [1.0, 1.55, 1.0], legs: false },
    husk: { face: 'frost', skin: 0x8fa2b0, head: [1.05, 1.3, 1.0], legs: false },
    hollow: { face: 'stretched', skin: 0x6b625a, head: [0.95, 1.75, 1.0], legs: false },
    brood: { face: 'alien', skin: 0x26302a, head: [0.8, 0.8, 0.8], legs: true },
  };
  function startLunge(opts) {
    const st = LUNGE_STYLE[opts.style] ? opts.style : pick(Object.keys(LUNGE_STYLE));
    const S = LUNGE_STYLE[st];
    ensureInScene();
    lSkin.color.setHex(S.skin);
    try { lFace.map = faceTex(S.face); } catch (e) { /* ignore */ }
    lHead.scale.set(S.head[0], S.head[1], S.head[2]);
    lFaceM.scale.set(S.head[0] * 0.95, S.head[1] / 1.45, 1);
    lFaceM.position.y = -0.02;
    for (const l of lLegs) l.visible = S.legs;
    lTorso.visible = !S.legs;
    for (const a of lArms) a.visible = !S.legs;
    lunge.scale.setScalar(S.legs ? 1.2 : 1.35);
    lunge.visible = true;
    active = { kind: 'lunge', t: 0, dur: clamp(+opts.duration || 0.36, 0.2, 0.7), side: (Math.random() - 0.5) * 0.3 };
    audio('screech', { volume: 1, pitch: st === 'brood' ? 1.4 : rand(0.85, 1.05) });
    audio('stinger', { volume: 0.9 });
    try { ctx.fx.shake(0.95, 0.6); ctx.fx.pulseGlitch(0.75, 0.45); ctx.ui && ctx.ui.damageFlash && ctx.ui.damageFlash(0.35); } catch (e) { /* ignore */ }
    chromaPulse(1.2, 0.5);
    return true;
  }
  function updateLunge() {
    const a = active, k = a.t / a.dur;
    if (k >= 1) { lunge.visible = false; lunge.position.y = HIDE_Y; active = null; return; }
    const cam = camBasis();
    const snap = Math.min(1, a.t / 0.06);
    const d = 1.7 - 1.22 * (1 - (1 - snap) * (1 - snap)); // 1.7m -> 0.48m in 60ms
    const jx = (Math.random() - 0.5) * 0.03, jy = (Math.random() - 0.5) * 0.03;
    lunge.position.copy(_cam).addScaledVector(_fwd, d);
    cam.getWorldQuaternion(_q);
    lunge.quaternion.copy(_q); // local +Z (the face) points back at the camera
    _tmp.set(a.side + jx, -0.03 + jy, 0).applyQuaternion(_q);
    lunge.position.add(_tmp);
    lunge.rotateZ((Math.random() - 0.5) * 0.12);
  }

  function startBlackout(opts) {
    const dur = clamp(+opts.duration || rand(1.5, 3), 1, 4);
    modCollect();
    active = { kind: 'blackout', t: 0, dur, reveal: 0.55, phase: 0, beat: 0, whisper: rand(0.4, 0.9), shown: false };
    audio('click', { volume: 0.7, pitch: 0.7 });
    audio('static', { volume: 0.5 });
    return true;
  }
  function updateBlackout(dt) {
    const a = active, red = reduce();
    const dark = a.t < a.dur;
    if (dark) {
      // first 0.35s: dying flicker (a slow fade with reduce-flashing)
      let f = 0;
      if (a.t < 0.35) f = red ? 1 - a.t / 0.35 : (Math.random() < 0.5 ? 0.9 : 0.05) * (1 - a.t / 0.35);
      modApply(f * 0.4);
      flashlightOff(true);
      if (darkEl) darkEl.style.opacity = String(Math.min(0.9, a.t / 0.25 * 0.9).toFixed(3));
      a.beat -= dt;
      if (a.beat <= 0) { a.beat = 0.72; audio('heartbeat', { volume: 0.9 }); }
      a.whisper -= dt;
      if (a.whisper <= 0) {
        a.whisper = 99;
        camBasis();
        audio('whisper', { position: _tmp.copy(_cam).addScaledVector(_fwd, -1.4).addScaledVector(_right, rand(-1, 1)), volume: 1 });
      }
      return;
    }
    if (!a.shown) {
      // lights back — and something is standing right there
      a.shown = true;
      modEnd();
      flashlightOff(false);
      if (darkEl) darkEl.style.opacity = '0';
      camBasis();
      ensureInScene();
      const d = rand(1.3, 1.8);
      const x = _cam.x + _fwd.x * d, z = _cam.z + _fwd.z * d;
      const p = me();
      const feet = p && p.position ? p.position.y : _cam.y - 1.62;
      const gy = groundAt(x, z, feet + 1.0);
      figure.position.set(x, gy != null && Math.abs(gy - feet) < 1.5 ? gy : feet, z);
      facePlayer(figure);
      try { figFace.map = faceTex(pick(['pale', 'stretched', 'eyeless', 'burnt'])); } catch (e) { /* ignore */ }
      figure.visible = true;
      audio('stinger', { volume: 1 });
      try { ctx.fx.shake(0.6, 0.5); ctx.fx.pulseGlitch(0.6, 0.5); } catch (e) { /* ignore */ }
      chromaPulse(1.0, 0.6);
    }
    if (a.t >= a.dur + a.reveal) {
      figure.visible = false; figure.position.y = HIDE_Y;
      try { ctx.fx.pulseGlitch(0.5, 0.25); } catch (e) { /* ignore */ }
      active = null;
    }
  }

  function startShadow() {
    camBasis();
    ensureInScene();
    let d = rand(8, 20);
    try {
      const flat = _tmp.set(_fwd.x, 0, _fwd.z).normalize();
      const hit = ctx.world.raycast(_cam, flat, d + 1);
      if (hit && hit.distance < d) d = hit.distance - 0.8;
    } catch (e) { /* ignore */ }
    if (d < 3.5) return false; // no room to dart across: skip
    const span = Math.min(7, d * 0.55), side = Math.random() < 0.5 ? -1 : 1;
    const cx = _cam.x + _fwd.x * d, cz = _cam.z + _fwd.z * d;
    const p = me();
    const feet = p && p.position ? p.position.y : _cam.y - 1.62;
    const a = {
      kind: 'shadow', t: 0, dur: rand(0.45, 0.7),
      from: new THREE.Vector3(cx - _right.x * span * side, feet, cz - _right.z * span * side),
      to: new THREE.Vector3(cx + _right.x * span * side, feet, cz + _right.z * span * side),
    };
    shadow.rotation.set(0, Math.atan2(a.to.x - a.from.x, a.to.z - a.from.z), 0);
    shadow.scale.set(1, rand(0.95, 1.15), 1);
    shadow.visible = true;
    active = a;
    if (Math.random() < 0.5) audio('whisper', { position: a.to, volume: 0.5 });
    return true;
  }
  function updateShadow() {
    const a = active, k = a.t / a.dur;
    if (k >= 1) { shadow.visible = false; shadow.position.y = HIDE_Y; active = null; return; }
    shadow.position.lerpVectors(a.from, a.to, k);
    const gy = groundAt(shadow.position.x, shadow.position.z, a.from.y + 1.5);
    if (gy != null && Math.abs(gy - a.from.y) < 2) shadow.position.y = gy;
    shadow.rotation.z = Math.sin(a.t * 30) * 0.06; // loping run
  }

  function doWhisper() {
    camBasis();
    const pos = _tmp.copy(_cam).addScaledVector(_fwd, -rand(1.2, 2.2)).addScaledVector(_right, rand(-0.8, 0.8));
    audio('whisper', { position: pos.clone(), volume: 1, pitch: rand(0.75, 1.05) });
    try { ctx.fx.pulseGlitch(0.22, 0.6); } catch (e) { /* ignore */ }
    if (Math.random() < 0.4) setTimeout(() => audio('breath', { volume: 0.5 }), 700);
    return true;
  }

  function stopActive() {
    if (!active) return;
    if (faceEl) { faceEl.style.display = 'none'; faceEl.textContent = ''; }
    lunge.visible = false; lunge.position.y = HIDE_Y;
    figure.visible = false; figure.position.y = HIDE_Y;
    shadow.visible = false; shadow.position.y = HIDE_Y;
    if (darkEl) darkEl.style.opacity = '0';
    if (active.kind === 'blackout') { flashlightOff(false); if (!strobe) modEnd(); }
    active = null;
  }

  // ---------------------------------------------------------------- public: scare / strobe
  function scare(kind, opts) {
    opts = opts || {};
    try {
      if (!canScare()) return false;
      const t = performance.now();
      if (!opts.force && t - lastScare < COOLDOWN_MS) return false;
      if (active) { if (!opts.force) return false; stopActive(); }
      let ok = false;
      switch (kind) {
        case 'face': ok = startFace(opts); break;
        case 'lunge': ok = startLunge(opts); break;
        case 'blackout': ok = startBlackout(opts); break;
        case 'whisper': ok = doWhisper(opts); break;
        case 'shadow': ok = startShadow(opts); break;
        default: return false;
      }
      if (ok) lastScare = t;
      return !!ok;
    } catch (e) {
      try { ctx.reportError && ctx.reportError('scare ' + kind, e); } catch (_) { /* ignore */ }
      stopActive();
      return false;
    }
  }

  function strobeFn(opts) {
    opts = opts || {};
    const red = reduce();
    const dur = clamp(Number.isFinite(+opts.duration) ? +opts.duration : 2, 0.1, 30);
    let color = '#ffffff';
    try { color = '#' + new THREE.Color(opts.color != null ? opts.color : 0xffffff).getHexString(); } catch (e) { /* ignore */ }
    strobe = {
      t: 0, reduce: red, color,
      dur: red ? clamp(dur, 1, 2.5) : dur,                           // one slow pulse (<= 1 Hz) when reducing
      hz: clamp(Number.isFinite(+opts.hz) ? +opts.hz : 8, 0.5, 20),
      intensity: red ? Math.min(0.25, clamp(opts.intensity != null ? +opts.intensity : 0.7, 0, 1)) : clamp(opts.intensity != null ? +opts.intensity : 0.7, 0, 1),
    };
    if (strobeEl) strobeEl.style.background = color;
    modCollect();
  }
  function updateStrobe(dt) {
    const s = strobe;
    s.t += dt;
    if (s.t >= s.dur) {
      if (strobeEl) strobeEl.style.opacity = '0';
      strobe = null;
      if (!active || active.kind !== 'blackout') modEnd();
      return;
    }
    let o, f;
    if (s.reduce) {
      const w = Math.sin(Math.PI * s.t / s.dur);
      o = s.intensity * w; f = 1 - 0.3 * w;
    } else {
      const on = ((s.t * s.hz) % 1) < 0.5;
      o = on ? s.intensity : 0; f = on ? 1.25 : 0.12;
    }
    if (strobeEl) strobeEl.style.opacity = o.toFixed(3);
    if (!active || active.kind !== 'blackout') modApply(f);
  }

  // ---------------------------------------------------------------- triggers
  function addTrigger(def) {
    def = def || {};
    const id = def.id != null ? String(def.id) : 'trig' + (++trigSeq);
    const p = def.pos || def.position;
    const pos = p && p.isVector3 ? p.clone() : new THREE.Vector3(+(p && p.x) || 0, +(p && p.y) || 0, +(p && p.z) || 0);
    const t = { id, pos, radius: Number.isFinite(+def.radius) && +def.radius > 0 ? +def.radius : 3, once: def.once !== false, onEnter: def.onEnter, inside: false };
    triggers.set(id, t);
    return () => { if (triggers.get(id) === t) triggers.delete(id); };
  }
  function updateTriggers() {
    if (!triggers.size || !playing()) return;
    const p = me();
    if (!p || p.downed || !p.position) return;
    for (const t of triggers.values()) {
      const dx = p.position.x - t.pos.x, dz = p.position.z - t.pos.z, dy = p.position.y - t.pos.y;
      const inside = dx * dx + dz * dz <= t.radius * t.radius && Math.abs(dy) <= Math.max(3, t.radius);
      if (inside && !t.inside) {
        if (t.once) triggers.delete(t.id);
        try { t.onEnter && t.onEnter(ctx.localId); } catch (e) { try { ctx.reportError && ctx.reportError('trigger "' + t.id + '"', e); } catch (_) { /* ignore */ } }
      }
      t.inside = inside;
    }
  }

  // ---------------------------------------------------------------- director
  function chaseNearby() {
    const L = ctx.level;
    if (!L) return false;
    try {
      for (const k of Object.keys(L)) {
        const v = L[k];
        const list = Array.isArray(v) ? v : (v && typeof v.state === 'string' && typeof v.getNetState === 'function' ? [v] : null);
        if (!list) continue;
        for (const c of list) {
          if (c && typeof c === 'object' && (c.state === 'chase' || c.state === 'attack') && typeof c.getNetState === 'function') return true;
        }
      }
    } catch (e) { /* ignore */ }
    return false;
  }
  function updateDirector(dt) {
    const D = ctx.scareDirector;
    if (!D || D.enabled === false || !canScare()) return;
    const minGap = Math.max(5, +D.minGap || 90), maxGap = Math.max(minGap, +D.maxGap || 200);
    if (dir.next < 0) dir.next = rand(minGap, maxGap);
    dir.t += dt;
    if (dir.t < dir.next) return;
    if (active || chaseNearby()) { dir.next = dir.t + 8; return; }
    const r = Math.random();
    const kind = r < 0.42 ? 'whisper' : r < 0.78 ? 'shadow' : r < 0.9 ? 'blackout' : 'face';
    let ok = scare(kind);
    if (!ok && kind === 'shadow') ok = scare('whisper');
    dir.t = 0;
    dir.next = ok ? rand(minGap, maxGap) : 10;
  }

  // ---------------------------------------------------------------- frame + lifecycle
  function update(dt) {
    if (!(dt > 0)) return;
    if (dt > 0.1) dt = 0.1;
    try {
      if (strobe) updateStrobe(dt);
      if (active) {
        if (active.kind !== 'blackout' && !canScare() && ctx.gameState !== 'paused') stopActive();
        else {
          active.t += dt;
          if (active.kind === 'face') updateFace(dt);
          else if (active.kind === 'lunge') updateLunge(dt);
          else if (active.kind === 'blackout') updateBlackout(dt);
          else if (active.kind === 'shadow') updateShadow(dt);
        }
      }
      chromaUpdate(dt);
      updateTriggers();
      updateDirector(dt);
    } catch (e) {
      try { ctx.reportError && ctx.reportError('scares.update', e); } catch (_) { /* ignore */ }
      stopActive();
    }
  }

  /** Level teardown / new level: cancel everything and restore defaults. */
  function resetLevel() {
    stopActive();
    strobe = null;
    if (strobeEl) strobeEl.style.opacity = '0';
    mod.lights = null;
    chroma = null;
    triggers.clear();
    dir.t = 0; dir.next = -1;
    ctx.scareDirector = { enabled: true, minGap: 90, maxGap: 200 };
  }
  /** Cutscene / menu: stop visuals but keep triggers (main calls resetLevel on teardown anyway). */
  function cancel() { stopActive(); }

  ctx.scareDirector = { enabled: true, minGap: 90, maxGap: 200 };
  return {
    scare, strobe: strobeFn, addTrigger, update, resetLevel, cancel, canScare,
    get active() { return active ? active.kind : null; },
    get strobing() { return !!strobe; },
    triggers,
    drawFace, // exposed for previews / cutscenes
  };
}

export default createScares;
