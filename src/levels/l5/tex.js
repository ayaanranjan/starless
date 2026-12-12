// CHAPTER IV — procedural canvas textures (owner: L5). Deterministic (seeded) so every peer paints the same station.
import * as THREE from 'three';

export function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function tex(cv, { rep = 1, srgb = true, wrap = true } = {}) {
  const t = new THREE.CanvasTexture(cv);
  if (wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4; return t;
}
function speckle(g, R, S, n, rgb, aMax, sz = 2) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${rgb},${R() * aMax})`; g.fillRect(R() * S, R() * S, sz, sz); } }
function blot(g, R, S, n, col, rMin, rMax, aMin, aMax) {
  for (let i = 0; i < n; i++) {
    const x = R() * S, y = R() * S, r = rMin + R() * (rMax - rMin), gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${col},${aMin + R() * (aMax - aMin)})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

// Wall panels: 1 tile = 3 m x 3 m (v=0 at floor). base / emissive (guidance strip + status LEDs) / bump
export function wallTextures(R) {
  const S = 512, b = canvas(S, S), e = canvas(S, S), g = b.getContext('2d'), q = e.getContext('2d');
  g.fillStyle = '#4a515a'; g.fillRect(0, 0, S, S);
  blot(g, R, S, 90, '20,24,30', 20, 90, 0.1, 0.35);
  blot(g, R, S, 40, '120,128,136', 20, 70, 0.05, 0.15);
  // kick plate (bottom ~0.5 m) and upper duct band
  g.fillStyle = 'rgba(18,20,24,.75)'; g.fillRect(0, S - 86, S, 86);
  g.fillStyle = 'rgba(28,30,36,.55)'; g.fillRect(0, 0, S, 52);
  // hazard stripes on the kick plate
  g.save(); g.beginPath(); g.rect(0, S - 30, S, 18); g.clip();
  for (let x = -40; x < S + 40; x += 28) { g.fillStyle = 'rgba(170,120,20,.55)'; g.beginPath(); g.moveTo(x, S - 30); g.lineTo(x + 14, S - 30); g.lineTo(x - 4, S - 12); g.lineTo(x - 18, S - 12); g.fill(); }
  g.restore();
  // panel seams
  const seam = (x0, y0, x1, y1) => { g.strokeStyle = 'rgba(6,8,10,.9)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.strokeStyle = 'rgba(150,160,170,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 + 2, y0 + 2); g.lineTo(x1 + 2, y1 + 2); g.stroke(); };
  for (const x of [0, 170, 341]) seam(x, 52, x, S - 86);
  seam(0, 52, S, 52); seam(0, S - 86, S, S - 86); seam(0, 260, S, 260);
  // rivets
  for (const x of [8, 162, 178, 333, 349, 504]) for (let y = 62; y < S - 90; y += 34) { g.fillStyle = 'rgba(10,12,14,.8)'; g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); g.fillStyle = 'rgba(170,180,190,.35)'; g.fillRect(x - 1, y - 2, 1.5, 1.5); }
  // vent grille + access hatch
  g.fillStyle = 'rgba(8,9,11,.85)'; for (let i = 0; i < 7; i++) g.fillRect(200, 300 + i * 12, 110, 6);
  g.strokeStyle = 'rgba(8,9,11,.9)'; g.lineWidth = 2; g.strokeRect(372, 120, 110, 120);
  g.fillStyle = 'rgba(200,60,40,.5)'; g.fillRect(380, 128, 30, 8);
  // stencils
  g.fillStyle = 'rgba(210,214,220,.42)'; g.font = 'bold 22px monospace'; g.fillText('TETHYS-4', 22, 92); g.font = 'bold 14px monospace'; g.fillText('KESTREL EXP. 2063', 22, 112);
  g.fillStyle = 'rgba(200,200,200,.3)'; g.font = 'bold 12px monospace'; g.fillText('O2 LINE  ▲', 380, 280); g.fillText('PRESSURE  12.1kPa', 190, 400);
  // grime streaks from the duct band
  for (let i = 0; i < 70; i++) { const x = R() * S, l = 30 + R() * 220; const gr = g.createLinearGradient(x, 52, x, 52 + l); gr.addColorStop(0, 'rgba(14,12,10,.45)'); gr.addColorStop(1, 'rgba(14,12,10,0)'); g.fillStyle = gr; g.fillRect(x, 52, 1 + R() * 3, l); }
  // condensation drips (light)
  for (let i = 0; i < 40; i++) { const x = R() * S, y = 60 + R() * 300, l = 20 + R() * 90; g.fillStyle = 'rgba(190,210,225,.12)'; g.fillRect(x, y, 1.2, l); g.fillStyle = 'rgba(220,235,245,.35)'; g.beginPath(); g.arc(x + 0.6, y + l, 1.6, 0, 7); g.fill(); }
  // rust
  blot(g, R, S, 18, '90,46,22', 4, 22, 0.2, 0.45);
  speckle(g, R, S, 5000, '0,0,0', 0.12); speckle(g, R, S, 2500, '200,210,220', 0.06);
  // emissive: guidance strip at ~2.25 m (y = S*(1-2.25/3)), status LEDs, hatch light
  q.fillStyle = '#000'; q.fillRect(0, 0, S, S);
  const sy = Math.round(S * (1 - 2.25 / 3));
  q.fillStyle = 'rgba(255,255,255,.9)'; q.shadowColor = '#fff'; q.shadowBlur = 6; q.fillRect(0, sy, S, 4);
  for (let x = 20; x < S; x += 64) q.fillRect(x, sy - 2, 18, 8);
  q.fillStyle = '#fff'; for (const [x, y] of [[396, 150], [410, 150], [424, 150]]) { q.beginPath(); q.arc(x, y, 3, 0, 7); q.fill(); }
  q.shadowBlur = 0;
  g.fillStyle = 'rgba(30,34,40,.9)'; g.fillRect(0, sy - 3, S, 10); // strip housing
  return { map: tex(b), emi: tex(e), bump: tex(b, { srgb: false }) };
}

// Grated floor: 1 tile = 3 m. diamond-plate walkway frame + open grates showing a dark sub-floor
export function floorTextures(R) {
  const S = 512, b = canvas(S, S), g = b.getContext('2d');
  g.fillStyle = '#272b30'; g.fillRect(0, 0, S, S);
  for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
    const ox = tx * 256, oy = ty * 256;
    g.fillStyle = '#05070a'; g.fillRect(ox + 18, oy + 18, 220, 220);
    g.fillStyle = '#3a4047';
    for (let i = 0; i < 12; i++) g.fillRect(ox + 18, oy + 22 + i * 18.5, 220, 6);
    for (let i = 0; i < 6; i++) g.fillRect(ox + 22 + i * 43, oy + 18, 4, 220);
    g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineWidth = 5; g.strokeRect(ox + 16, oy + 16, 224, 224);
    g.strokeStyle = 'rgba(150,160,170,.25)'; g.lineWidth = 1.5; g.strokeRect(ox + 4, oy + 4, 248, 248);
    for (const [x, y] of [[8, 8], [248, 8], [8, 248], [248, 248]]) { g.fillStyle = 'rgba(160,170,180,.5)'; g.beginPath(); g.arc(ox + x, oy + y, 3, 0, 7); g.fill(); }
  }
  // diamond plate texture on the frame
  for (let y = 0; y < S; y += 10) for (let x = (y / 10) % 2 * 5; x < S; x += 10) { g.fillStyle = 'rgba(160,170,180,.12)'; g.fillRect(x, y, 4, 1.5); }
  blot(g, R, S, 60, '10,10,10', 10, 60, 0.1, 0.4);
  blot(g, R, S, 12, '70,30,20', 6, 26, 0.15, 0.3);
  speckle(g, R, S, 4000, '0,0,0', 0.15); speckle(g, R, S, 1500, '210,220,230', 0.08);
  return { map: tex(b), bump: tex(b, { srgb: false }) };
}

export function ceilTextures(R) {
  const S = 256, b = canvas(S, S), g = b.getContext('2d');
  g.fillStyle = '#2c3036'; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(0,0,0,.85)'; g.lineWidth = 3;
  for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, S); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(S, i * 128); g.stroke(); }
  g.fillStyle = 'rgba(5,6,8,.85)'; for (let i = 0; i < 9; i++) g.fillRect(150, 20 + i * 10, 90, 5);
  blot(g, R, S, 30, '8,8,8', 10, 50, 0.15, 0.4);
  speckle(g, R, S, 1500, '0,0,0', 0.2);
  return { map: tex(b), bump: tex(b, { srgb: false }) };
}

export function spriteTex() {
  const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c, { wrap: false });
}

// Signs / wall writing atlas: 8 rows x 1 col of 512x64 (uv rows)
export const SIGNS = ['DOCKING BAY', 'CREW QUARTERS', 'LABORATORY', 'MEDBAY', 'OBSERVATORY', 'REACTOR CORE', 'HANGAR', 'COMMS'];
export function signTexture() {
  const W = 512, Hh = 64, c = canvas(W, Hh * SIGNS.length), g = c.getContext('2d');
  SIGNS.forEach((s, i) => {
    const y = i * Hh;
    g.fillStyle = '#0b0d10'; g.fillRect(0, y, W, Hh);
    g.strokeStyle = '#d8a030'; g.lineWidth = 3; g.strokeRect(4, y + 4, W - 8, Hh - 8);
    g.fillStyle = '#ffd890'; g.font = 'bold 36px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, W / 2, y + Hh / 2 + 2);
  });
  return tex(c, { wrap: false });
}
export const SCRAWL = ["DON'T LOOK AWAY", 'WATCH EACH OTHER', 'IT WAS 3 WEEKS. IT WAS 40 YEARS.', 'THEY MOVE WHEN YOU BLINK', 'SKIFF -> THE MAW', 'WE ARE STILL COUNTING'];
export function scrawlTexture(R) {
  const W = 1024, Hh = 128, c = canvas(W, Hh * SCRAWL.length), g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  SCRAWL.forEach((s, i) => {
    const y = i * Hh + Hh * 0.62;
    g.font = 'bold 64px "Courier New", monospace'; g.textAlign = 'center';
    g.fillStyle = 'rgba(70,6,4,.9)';
    let x = W / 2 - g.measureText(s).width / 2;
    for (const ch of s) { const w = g.measureText(ch).width; g.save(); g.translate(x + w / 2, y + (R() - 0.5) * 8); g.rotate((R() - 0.5) * 0.12); g.fillText(ch, 0, 0); g.restore(); x += w; }
    for (let k = 0; k < 14; k++) { const dx = W / 2 + (R() - 0.5) * W * 0.8; g.fillStyle = 'rgba(70,6,4,.7)'; g.fillRect(dx, y + 4, 2, 10 + R() * 40); }
  });
  return tex(c, { wrap: false });
}

// Locker doors (names of the Kestrel crew)
export function lockerTexture(R) {
  const W = 512, Hh = 512, c = canvas(W, Hh), g = c.getContext('2d');
  const names = ['VOSS', 'SATO', 'MARLOW', 'HARUKI', 'DEE', 'OKONJO', 'BRANDT', 'REYES'];
  for (let i = 0; i < 4; i++) {
    const x = i * 128;
    g.fillStyle = i % 2 ? '#56606a' : '#4c5660'; g.fillRect(x, 0, 128, Hh);
    g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(x + 2, 2, 124, Hh - 4);
    g.fillStyle = '#0c0d0f'; for (let k = 0; k < 6; k++) g.fillRect(x + 30, 40 + k * 12, 68, 5);
    g.fillStyle = '#ddd'; g.fillRect(x + 28, 130, 72, 22); g.fillStyle = '#222'; g.font = 'bold 16px monospace'; g.textAlign = 'center'; g.fillText(names[i], x + 64, 147);
    g.fillStyle = '#1a1a1a'; g.fillRect(x + 100, 240, 10, 50);
  }
  blot(g, R, W, 30, '200,215,230', 8, 40, 0.1, 0.35);
  speckle(g, R, W, 3000, '0,0,0', 0.15);
  return tex(c, { wrap: false });
}

// Skiff hull: white composite panels + faded Kestrel orange stripe
export function hullTexture(R) {
  const S = 512, c = canvas(S, S), g = c.getContext('2d');
  g.fillStyle = '#c9c6bd'; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(40,40,40,.6)'; g.lineWidth = 2;
  for (let x = 0; x < S; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, S); g.stroke(); }
  for (let y = 0; y < S; y += 96) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
  g.fillStyle = '#b4581e'; g.fillRect(0, 200, S, 34); g.fillStyle = '#222'; g.fillRect(0, 238, S, 6);
  g.fillStyle = '#333'; g.font = 'bold 34px monospace'; g.fillText('TS-SKIFF 02  KESTREL', 30, 300);
  blot(g, R, S, 40, '60,55,50', 10, 50, 0.1, 0.3);
  blot(g, R, S, 30, '230,240,250', 10, 40, 0.15, 0.4);
  speckle(g, R, S, 3000, '0,0,0', 0.1);
  return tex(c);
}

// Mirror: dark silvered glass, smudges, frost bloom from the corners
export function mirrorTexture(R) {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, '#20262c'); gr.addColorStop(0.5, '#0b0e11'); gr.addColorStop(1, '#171c21');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(200,215,230,.08)'; g.lineWidth = 18; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(R() * S, R() * S); g.quadraticCurveTo(R() * S, R() * S, R() * S, R() * S); g.stroke(); }
  blot(g, R, S, 20, '210,225,240', 20, 80, 0.15, 0.5);
  g.strokeStyle = 'rgba(230,240,250,.5)'; g.lineWidth = 1; for (let i = 0; i < 10; i++) { g.beginPath(); g.moveTo(40, 30); g.lineTo(40 + R() * 160, 30 + R() * 200); g.stroke(); }
  return tex(c, { wrap: false });
}

// Clock atlas: 4 x 2 cells of 128 x 96 (512 x 192). Redrawn ~2 Hz by the level.
export function clockCanvas() { return canvas(512, 192); }
export function drawClocks(cv, vals, t) {
  const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  vals.forEach((v, i) => {
    const x = (i % 4) * 128, y = ((i / 4) | 0) * 96;
    g.fillStyle = '#060202'; g.fillRect(x + 4, y + 4, 120, 88);
    const glitch = v.glitch && Math.sin(t * 7 + i * 3) > 0.6;
    g.fillStyle = glitch ? '#ff9a7a' : '#ff2a12'; g.shadowColor = '#ff2a12'; g.shadowBlur = 8;
    g.font = 'bold 30px monospace'; g.fillText(v.time, x + 64, y + 40);
    g.font = 'bold 15px monospace'; g.fillStyle = '#c8301c'; g.fillText(v.date, x + 64, y + 72);
    g.shadowBlur = 0;
  });
}
