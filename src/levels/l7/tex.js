// CHAPTER VII — HOMECOMING: procedural canvas textures (owner: L7). Seeded so every peer paints the same town.
import * as THREE from 'three';

export function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
export function tex(cv, { rep = 1, srgb = true, wrap = true, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(cv);
  if (wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso; return t;
}
function speckle(g, R, W, H, n, rgb, aMax, sz = 2) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${rgb},${R() * aMax})`; g.fillRect(R() * W, R() * H, sz, sz); } }
function blot(g, R, W, H, n, col, rMin, rMax, aMin, aMax) {
  for (let i = 0; i < n; i++) {
    const x = R() * W, y = R() * H, r = rMin + R() * (rMax - rMin), gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${col},${aMin + R() * (aMax - aMin)})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

// clapboard siding (greyscale; houses tint it with vertex colors). 1 tile = 2.4 m.
export function sidingTex(R) {
  const S = 256, c = canvas(S), g = c.getContext('2d');
  g.fillStyle = '#d8d6d0'; g.fillRect(0, 0, S, S);
  const rows = 12, h = S / rows;
  for (let i = 0; i < rows; i++) {
    const y = i * h;
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(0.85, 'rgba(0,0,0,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0.45)');
    g.fillStyle = gr; g.fillRect(0, y, S, h);
    // butt joints
    for (let k = 0; k < 2; k++) { const x = R() * S; g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, y, 1.5, h); }
  }
  blot(g, R, S, S, 40, '60,58,50', 8, 50, 0.08, 0.3);       // grime
  blot(g, R, S, S, 14, '40,52,38', 6, 30, 0.1, 0.35);        // mildew
  for (let i = 0; i < 60; i++) { const x = R() * S, y = R() * S, l = 10 + R() * 70; const gr = g.createLinearGradient(x, y, x, y + l); gr.addColorStop(0, 'rgba(30,28,24,0.35)'); gr.addColorStop(1, 'rgba(30,28,24,0)'); g.fillStyle = gr; g.fillRect(x, y, 1 + R() * 2, l); }
  for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(250,250,245,${0.2 + R() * 0.3})`; g.fillRect(R() * S, R() * S, 3 + R() * 10, 1 + R() * 2); } // peeling paint
  speckle(g, R, S, S, 3000, '0,0,0', 0.1);
  return tex(c);
}
// asphalt shingles, 1 tile = 3 m
export function shingleTex(R) {
  const S = 256, c = canvas(S), g = c.getContext('2d');
  g.fillStyle = '#3a3836'; g.fillRect(0, 0, S, S);
  const rows = 16, h = S / rows, w = 20;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * w / 2;
    for (let x = -w; x < S + w; x += w) {
      const v = 40 + R() * 30 | 0;
      g.fillStyle = `rgb(${v},${v - 2},${v - 4})`; g.fillRect(x + off, r * h, w - 1.5, h - 1);
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x + off, r * h + h - 2, w, 2);
    }
  }
  blot(g, R, S, S, 26, '50,70,40', 6, 26, 0.15, 0.4); // moss
  speckle(g, R, S, S, 4000, '200,200,200', 0.08);
  return tex(c);
}
// wet asphalt with a dashed yellow centre line along V. u = across the road (0..1), v = along (1 tile = 12 m)
export function roadTex(R) {
  const W = 256, H = 512, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#26282b'; g.fillRect(0, 0, W, H);
  speckle(g, R, W, H, 9000, '120,120,120', 0.12); speckle(g, R, W, H, 6000, '0,0,0', 0.25);
  blot(g, R, W, H, 30, '10,10,12', 10, 60, 0.2, 0.5);
  // tar-sealed cracks
  g.strokeStyle = 'rgba(8,8,9,0.8)'; g.lineWidth = 2;
  for (let i = 0; i < 18; i++) { let x = R() * W, y = R() * H; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (R() - 0.5) * 40; y += (R() - 0.3) * 30; g.lineTo(x, y); } g.stroke(); }
  // patches
  for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(18,18,20,0.7)'; g.fillRect(R() * W, R() * H, 30 + R() * 60, 20 + R() * 40); }
  // centre double dashed line
  for (let y = 0; y < H; y += 128) { g.fillStyle = 'rgba(196,160,40,0.75)'; g.fillRect(W / 2 - 7, y + 10, 5, 70); g.fillRect(W / 2 + 2, y + 10, 5, 70); }
  // edge lines (worn)
  g.fillStyle = 'rgba(190,190,180,0.45)'; g.fillRect(10, 0, 4, H); g.fillRect(W - 14, 0, 4, H);
  for (let i = 0; i < 40; i++) { g.fillStyle = '#26282b'; g.fillRect(R() < 0.5 ? 8 : W - 16, R() * H, 8, 4 + R() * 20); }
  return tex(c);
}
// roughness map for the road: puddles are glossy (dark = smooth)
export function puddleTex(R) {
  const S = 256, c = canvas(S), g = c.getContext('2d');
  g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, S, S);
  blot(g, R, S, S, 26, '20,20,20', 10, 46, 0.6, 0.95);
  blot(g, R, S, S, 60, '90,90,90', 6, 20, 0.3, 0.6);
  return tex(c, { srgb: false });
}
// dead grass / mud ground, 1 tile = 8 m
export function groundTex(R) {
  const S = 512, c = canvas(S), g = c.getContext('2d');
  g.fillStyle = '#4a4a3c'; g.fillRect(0, 0, S, S);
  blot(g, R, S, S, 80, '34,32,26', 20, 90, 0.2, 0.5);
  blot(g, R, S, S, 50, '80,78,60', 20, 70, 0.1, 0.3);
  for (let i = 0; i < 9000; i++) { // grass blades
    const x = R() * S, y = R() * S, l = 3 + R() * 9, a = -Math.PI / 2 + (R() - 0.5) * 0.9, v = 60 + R() * 70 | 0;
    g.strokeStyle = `rgba(${v},${v - 4},${v * 0.7 | 0},${0.25 + R() * 0.4})`; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  blot(g, R, S, S, 20, '20,20,18', 10, 40, 0.3, 0.6); // mud
  speckle(g, R, S, S, 5000, '0,0,0', 0.2);
  return tex(c);
}
// sidewalk slabs, 1 tile = 3 m
export function concreteTex(R) {
  const S = 256, c = canvas(S), g = c.getContext('2d');
  g.fillStyle = '#6a6a66'; g.fillRect(0, 0, S, S);
  blot(g, R, S, S, 40, '40,40,38', 10, 50, 0.1, 0.3);
  speckle(g, R, S, S, 6000, '0,0,0', 0.15); speckle(g, R, S, S, 3000, '200,200,190', 0.08);
  g.strokeStyle = 'rgba(20,20,20,0.7)'; g.lineWidth = 2;
  for (const p of [0, 128]) { g.beginPath(); g.moveTo(p, 0); g.lineTo(p, S); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(S, p); g.stroke(); }
  for (let i = 0; i < 6; i++) { let x = R() * S, y = R() * S; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 30; y += (R() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
  return tex(c);
}
// warm lit window: curtains half drawn, lamp glow behind. Used as emissiveMap.
export function litWindowTex(R) {
  const W = 128, H = 192, c = canvas(W, H), g = c.getContext('2d');
  const gr = g.createRadialGradient(W * 0.5, H * 0.55, 4, W * 0.5, H * 0.5, H * 0.7);
  gr.addColorStop(0, '#ffd9a0'); gr.addColorStop(0.5, '#d88a3c'); gr.addColorStop(1, '#40200c');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // curtains: two folded panels from the sides
  const curtain = (x0, x1, dir) => {
    for (let x = x0; x < x1; x += 2) {
      const f = 0.5 + 0.5 * Math.sin((x - x0) * 0.35 * dir + R() * 0.3);
      g.fillStyle = `rgba(${150 + f * 60 | 0},${70 + f * 40 | 0},${30 + f * 20 | 0},0.9)`; g.fillRect(x, 0, 2, H);
    }
  };
  curtain(0, W * 0.36, 1); curtain(W * 0.64, W, -1);
  // pelmet + sash bars
  g.fillStyle = 'rgba(30,16,8,0.9)'; g.fillRect(0, 0, W, 10);
  g.fillStyle = '#1a120c'; g.fillRect(W / 2 - 3, 0, 6, H); g.fillRect(0, H / 2 - 3, W, 6);
  g.strokeStyle = '#120c08'; g.lineWidth = 8; g.strokeRect(0, 0, W, H);
  return tex(c, { wrap: false });
}
// dark window glass (night reflection, sash bars) as color map
export function darkWindowTex(R) {
  const W = 128, H = 192, c = canvas(W, H), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, W, H);
  gr.addColorStop(0, '#2a3440'); gr.addColorStop(0.5, '#0c1016'); gr.addColorStop(1, '#141a22');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(180,200,220,0.08)'; g.beginPath(); g.moveTo(10, H); g.lineTo(60, 0); g.lineTo(80, 0); g.lineTo(30, H); g.fill();
  if (R() < 2) { g.fillStyle = 'rgba(40,30,26,0.8)'; g.fillRect(4, 0, 26, H); g.fillRect(W - 30, 0, 26, H); }
  g.fillStyle = '#d0ccc4'; g.fillRect(W / 2 - 3, 0, 6, H); g.fillRect(0, H / 2 - 3, W, 6);
  g.strokeStyle = '#d0ccc4'; g.lineWidth = 8; g.strokeRect(0, 0, W, H);
  return tex(c, { wrap: false });
}
// the one window: plain sheer curtain lit from behind (the silhouette is a separate plane)
export function sheerTex() {
  const W = 128, H = 192, c = canvas(W, H), g = c.getContext('2d');
  const gr = g.createRadialGradient(W * 0.5, H * 0.45, 4, W * 0.5, H * 0.5, H * 0.75);
  gr.addColorStop(0, '#fff0c8'); gr.addColorStop(0.6, '#e0a050'); gr.addColorStop(1, '#5a3010');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 3) { g.fillStyle = `rgba(120,70,30,${0.08 + 0.08 * Math.sin(x * 0.4)})`; g.fillRect(x, 0, 2, H); }
  g.strokeStyle = '#120c08'; g.lineWidth = 8; g.strokeRect(0, 0, W, H);
  g.fillStyle = '#1a120c'; g.fillRect(0, H / 2 - 3, W, 6);
  return tex(c, { wrap: false });
}
// soft silhouette of something too tall with a stretched head, as seen through a curtain
export function silhouetteTex() {
  const W = 128, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.filter = 'blur(5px)';
  g.fillStyle = 'rgba(0,0,0,0.92)';
  g.beginPath(); g.ellipse(W / 2, 46, 15, 40, 0, 0, Math.PI * 2); g.fill();                 // long head
  g.fillRect(W / 2 - 7, 80, 14, 20);                                                          // neck
  g.beginPath(); g.moveTo(W / 2 - 34, 104); g.lineTo(W / 2 + 34, 104); g.lineTo(W / 2 + 26, H); g.lineTo(W / 2 - 26, H); g.fill(); // shoulders/torso
  g.fillRect(W / 2 - 44, 108, 12, H - 108); g.fillRect(W / 2 + 32, 108, 12, H - 108);        // arms too long
  return tex(c, { wrap: false, srgb: false });
}
// stained glass (emissive)
export function stainedTex(R) {
  const W = 128, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#100808'; g.fillRect(0, 0, W, H);
  const cols = ['#a01818', '#1a3aa0', '#c89a20', '#1e7a3a', '#6a1a8a', '#c04a10'];
  g.save(); g.beginPath(); g.moveTo(0, H); g.lineTo(0, 50); g.quadraticCurveTo(W / 2, -30, W, 50); g.lineTo(W, H); g.closePath(); g.clip();
  for (let y = 0; y < H; y += 22) for (let x = 0; x < W; x += 20) {
    g.fillStyle = cols[(R() * cols.length) | 0]; g.globalAlpha = 0.55 + R() * 0.45;
    g.beginPath(); g.moveTo(x + R() * 6, y + R() * 6); g.lineTo(x + 20 + R() * 4, y + R() * 6); g.lineTo(x + 18 + R() * 4, y + 22); g.lineTo(x + R() * 4, y + 22 + R() * 4); g.fill();
  }
  g.globalAlpha = 1;
  // a single great eye in the centre panel
  g.fillStyle = '#e8d8a0'; g.beginPath(); g.ellipse(W / 2, 110, 40, 22, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#7a1010'; g.beginPath(); g.arc(W / 2, 110, 16, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#000'; g.beginPath(); g.ellipse(W / 2, 110, 4, 13, 0, 0, Math.PI * 2); g.fill();
  g.restore();
  g.strokeStyle = '#050303'; g.lineWidth = 3;
  for (let y = 0; y < H; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + 4); g.stroke(); }
  for (let x = 0; x < W; x += 20) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 3, H); g.stroke(); }
  g.lineWidth = 10; g.beginPath(); g.moveTo(0, H); g.lineTo(0, 50); g.quadraticCurveTo(W / 2, -30, W, 50); g.lineTo(W, H); g.stroke();
  return tex(c, { wrap: false });
}
// chain-link fence (alpha)
export function chainTex() {
  const S = 64, c = canvas(S), g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  g.strokeStyle = 'rgba(170,175,180,1)'; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(0, S / 2); g.lineTo(S / 2, 0); g.lineTo(S, S / 2); g.lineTo(S / 2, S); g.closePath(); g.stroke();
  return tex(c, { srgb: true });
}
// painted sign
export function signTex(lines, { w = 512, h = 256, bg = '#1c3a26', fg = '#e8e4d0', border = '#e8e4d0', font = 'bold 64px Georgia, serif', glow = false, R = Math.random } = {}) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if (border) { g.strokeStyle = border; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (glow) { g.shadowColor = fg; g.shadowBlur = 16; }
  const n = lines.length;
  lines.forEach((ln, i) => {
    const [txt, f] = Array.isArray(ln) ? ln : [ln, font];
    g.font = f; g.fillText(txt, w / 2, h * (i + 0.5) / n + (n > 1 ? (i - (n - 1) / 2) * -4 : 0));
  });
  g.shadowBlur = 0;
  blot(g, R, w, h, 24, '20,16,10', 8, 40, 0.1, 0.4);
  for (let i = 0; i < 14; i++) { const x = R() * w, l = 10 + R() * 60; g.fillStyle = 'rgba(60,30,10,0.4)'; g.fillRect(x, R() * h * 0.6, 2, l); } // rust runs
  speckle(g, R, w, h, 1500, '0,0,0', 0.25);
  return tex(c, { wrap: false });
}
// soft round glow / light pool
export function glowTex(soft = 0.25) {
  const S = 128, c = canvas(S), g = c.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(soft, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return tex(c, { wrap: false });
}
// vertical gradient for light cones (alphaMap: green channel; bright at top v=1)
export function coneTex() {
  const c = canvas(8, 128), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 128, 0, 0);
  gr.addColorStop(0, 'rgb(0,0,0)'); gr.addColorStop(0.55, 'rgb(70,70,70)'); gr.addColorStop(0.92, 'rgb(230,230,230)'); gr.addColorStop(1, 'rgb(255,255,255)');
  g.fillStyle = gr; g.fillRect(0, 0, 8, 128);
  return tex(c, { wrap: false, srgb: false });
}
// bark for dead trees
export function barkTex(R) {
  const W = 128, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#2a2622'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) { const x = R() * W, v = 20 + R() * 40 | 0; g.fillStyle = `rgba(${v},${v - 3},${v - 6},0.8)`; g.fillRect(x, 0, 1 + R() * 3, H); }
  for (let i = 0; i < 50; i++) { g.fillStyle = 'rgba(8,6,5,0.7)'; g.fillRect(R() * W, R() * H, 2 + R() * 3, 6 + R() * 30); }
  blot(g, R, W, H, 10, '60,70,50', 6, 20, 0.2, 0.4);
  return tex(c);
}
// galvanised steel (tower, substation)
export function steelTex(R) {
  const S = 128, c = canvas(S), g = c.getContext('2d');
  g.fillStyle = '#7a7e82'; g.fillRect(0, 0, S, S);
  blot(g, R, S, S, 30, '40,42,44', 6, 26, 0.2, 0.5);
  blot(g, R, S, S, 16, '110,60,30', 4, 16, 0.2, 0.55);
  speckle(g, R, S, S, 2000, '0,0,0', 0.2);
  return tex(c);
}
