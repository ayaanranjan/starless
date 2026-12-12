// CHAPTER VI — MIRROR: procedural canvas textures + text decals (owner: L6). Deterministic via the passed RNG.
import * as THREE from 'three';

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function tex(cv, rep, srgb = true) {
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4; if (rep) t.repeat.set(rep, rep); return t;
}

// clean human sci-fi wall panel: white/grey plates, seams, rivets, vent grilles, stencils, grime; emissive = blue strip
export function wallTextures(R) {
  const S = 512, b = canvas(S, S), e = canvas(S, S), g = b.getContext('2d'), q = e.getContext('2d');
  g.fillStyle = '#c9ccd0'; g.fillRect(0, 0, S, S);
  // plates: two columns per cell face, a tall upper plate and a kick plate
  const plate = (x, y, w, h, tone) => {
    const gr = g.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, `rgb(${tone + 14},${tone + 16},${tone + 20})`); gr.addColorStop(1, `rgb(${tone - 10},${tone - 8},${tone - 4})`);
    g.fillStyle = gr; g.fillRect(x + 3, y + 3, w - 6, h - 6);
    g.strokeStyle = 'rgba(40,44,50,.85)'; g.lineWidth = 3; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 4, y + h - 4); g.lineTo(x + 4, y + 4); g.lineTo(x + w - 4, y + 4); g.stroke();
    g.fillStyle = 'rgba(60,64,70,.8)'; for (const [a, c] of [[8, 8], [w - 10, 8], [8, h - 10], [w - 10, h - 10]]) { g.beginPath(); g.arc(x + a, y + c, 2.2, 0, 7); g.fill(); }
  };
  for (let i = 0; i < 2; i++) { plate(i * 256, 0, 256, 300, 196 + (R() * 14 | 0)); plate(i * 256, 300, 256, 140, 178 + (R() * 10 | 0)); plate(i * 256, 440, 256, 72, 120); }
  // vent grille + stencil
  g.fillStyle = 'rgba(30,34,40,.9)'; g.fillRect(300, 330, 150, 70);
  for (let y = 336; y < 396; y += 8) { g.fillStyle = 'rgba(120,126,134,.8)'; g.fillRect(306, y, 138, 3); }
  g.fillStyle = 'rgba(40,46,56,.75)'; g.font = 'bold 22px monospace'; g.fillText('ICV PERIHELION', 40, 60); g.font = '14px monospace'; g.fillText('DECK 2 · FRAME ' + (10 + (R() * 80 | 0)), 40, 82);
  g.fillStyle = 'rgba(200,40,30,.8)'; g.fillRect(40, 96, 90, 6);
  // hazard kick stripe
  for (let x = 0; x < S; x += 32) { g.fillStyle = 'rgba(30,30,30,.55)'; g.beginPath(); g.moveTo(x, 512); g.lineTo(x + 16, 440); g.lineTo(x + 32, 440); g.lineTo(x + 16, 512); g.fill(); }
  // grime streaks + speckle
  for (let i = 0; i < 26; i++) { const x = R() * S, w = 2 + R() * 10, h = 30 + R() * 200, gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(50,40,36,.22)'); gr.addColorStop(1, 'rgba(50,40,36,0)'); g.fillStyle = gr; g.fillRect(x, R() * 200, w, h); }
  for (let i = 0; i < 3000; i++) { const v = R() < 0.5 ? 40 : 240; g.fillStyle = `rgba(${v},${v},${v},${R() * 0.06})`; g.fillRect(R() * S, R() * S, 2, 2); }
  // emissive: thin light strip at the top of the kick plate + small status LEDs
  q.fillStyle = '#000'; q.fillRect(0, 0, S, S);
  q.shadowColor = '#fff'; q.shadowBlur = 8; q.fillStyle = '#fff'; q.fillRect(0, 296, S, 5);
  q.fillRect(470, 40, 10, 10); q.fillStyle = '#888'; q.fillRect(470, 60, 10, 10); q.shadowBlur = 0;
  return { map: tex(b), emi: tex(e) };
}

// wet anti-slip floor: dark grey tread plate, hazard edge, puddles (roughness map: puddles shiny)
export function floorTextures(R) {
  const S = 512, b = canvas(S, S), r = canvas(S, S), g = b.getContext('2d'), q = r.getContext('2d');
  g.fillStyle = '#3a3d42'; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 32) for (let x = 0; x < S; x += 32) {
    const o = ((x / 32 + y / 32) % 2) ? 1 : -1;
    g.save(); g.translate(x + 16, y + 16); g.rotate(o * 0.785); g.fillStyle = 'rgba(90,96,104,.55)'; g.fillRect(-10, -2.5, 20, 5); g.restore();
  }
  g.strokeStyle = 'rgba(15,16,18,.9)'; g.lineWidth = 4; for (let i = 0; i <= S; i += 256) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
  q.fillStyle = '#b4b4b4'; q.fillRect(0, 0, S, S);
  for (let i = 0; i < 14; i++) {
    const x = R() * S, y = R() * S, rad = 20 + R() * 70;
    const gr = q.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(10,10,10,.95)'); gr.addColorStop(0.7, 'rgba(10,10,10,.6)'); gr.addColorStop(1, 'rgba(10,10,10,0)');
    q.fillStyle = gr; q.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    const gd = g.createRadialGradient(x, y, 0, x, y, rad); gd.addColorStop(0, 'rgba(10,14,20,.35)'); gd.addColorStop(1, 'rgba(10,14,20,0)'); g.fillStyle = gd; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${R() * 0.12})`; g.fillRect(R() * S, R() * S, 2, 2); }
  return { map: tex(b), rough: tex(r, 0, false) };
}

// ceiling: recessed panels with a long light slot (emissive)
export function ceilTextures() {
  const S = 256, b = canvas(S, S), e = canvas(S, S), g = b.getContext('2d'), q = e.getContext('2d');
  g.fillStyle = '#8c9096'; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(30,32,36,.9)'; g.lineWidth = 3; g.strokeRect(2, 2, S - 4, S - 4); g.strokeRect(2, 2, S / 2 - 2, S - 4);
  g.fillStyle = '#3a3e44'; g.fillRect(S / 2 - 10, 10, 20, S - 20);
  q.fillStyle = '#000'; q.fillRect(0, 0, S, S); q.shadowColor = '#fff'; q.shadowBlur = 10; q.fillStyle = '#fff'; q.fillRect(S / 2 - 6, 14, 12, S - 28);
  return { map: tex(b), emi: tex(e) };
}

// soft round sprite (dust / glow)
export function dotTexture() {
  const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t;
}

// red hand-painted scrawl with drips. lines: [{text, strike?, size?}] ; mirror = reversed writing
export function scrawl(R, lines, opts = {}) {
  const W = opts.w || 1024, H = opts.h || 512, c = canvas(W, H), g = c.getContext('2d');
  if (opts.mirror) { g.translate(W, 0); g.scale(-1, 1); }
  const col = opts.color || 'rgba(150,8,6,0.92)';
  const n = lines.length, lh = H / (n + 0.4);
  lines.forEach((ln, i) => {
    const size = (ln.size || 1) * Math.min(lh * 0.8, W / (ln.text.length * 0.62));
    g.font = `900 ${size | 0}px Impact, "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const y = lh * (i + 0.7), x = W / 2 + (R() - 0.5) * 30;
    g.save(); g.translate(x, y); g.rotate((R() - 0.5) * 0.08);
    // smeared double pass
    g.fillStyle = 'rgba(90,4,4,.45)'; g.fillText(ln.text, 3, 4);
    g.fillStyle = col; g.fillText(ln.text, 0, 0);
    const tw = g.measureText(ln.text).width;
    if (ln.strike) { g.strokeStyle = col; g.lineWidth = size * 0.12; g.lineCap = 'round'; g.beginPath(); g.moveTo(-tw / 2 - 10, (R() - 0.5) * 10); g.lineTo(tw / 2 + 10, (R() - 0.5) * 14); g.stroke(); }
    g.restore();
    // drips
    for (let k = 0; k < 4 + (R() * 6 | 0); k++) {
      const dx = x - tw / 2 + R() * tw, dy = y + size * 0.3, len = 20 + R() * lh * 0.9;
      const gr = g.createLinearGradient(0, dy, 0, dy + len); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(120,6,6,0)');
      g.fillStyle = gr; g.fillRect(dx, dy, 2 + R() * 4, len);
    }
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// clean stencil label (bunks, doors, name tags). mirror = reversed
export function label(text, opts = {}) {
  const W = opts.w || 512, H = opts.h || 128, c = canvas(W, H), g = c.getContext('2d');
  if (opts.mirror) { g.translate(W, 0); g.scale(-1, 1); }
  g.fillStyle = opts.bg || 'rgba(20,24,30,.9)'; g.fillRect(0, 0, W, H);
  if (opts.stripe) { g.fillStyle = opts.stripe; g.fillRect(0, 0, 18, H); g.fillRect(W - 18, 0, 18, H); }
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.strokeRect(6, 6, W - 12, H - 12);
  g.fillStyle = opts.fg || '#e8eef4'; g.font = `bold ${opts.size || 64}px monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, W / 2, H / 2 + 2);
  if (opts.sub) { g.font = `${(opts.size || 64) * 0.32 | 0}px monospace`; g.fillStyle = 'rgba(200,210,220,.7)'; g.fillText(opts.sub, W / 2, H - 16); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// bed sheet cloth (off-white, folds, faint stains)
export function sheetTexture(R) {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  g.fillStyle = '#d8d6cf'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 40; i++) { const x = R() * S; g.fillStyle = `rgba(120,118,110,${0.05 + R() * 0.08})`; g.fillRect(x, 0, 1 + R() * 3, S); }
  for (let i = 0; i < 5; i++) { const x = R() * S, y = R() * S, r = 6 + R() * 26, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(110,30,20,.45)'); gr.addColorStop(1, 'rgba(110,30,20,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  return tex(c);
}

// screen glyphs for consoles (emissive)
export function screenTexture(R, hue = '#7fd8ff') {
  const W = 256, H = 128, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#02060a'; g.fillRect(0, 0, W, H);
  g.fillStyle = hue; g.globalAlpha = 0.85;
  for (let y = 10; y < H - 8; y += 9) { let x = 8; while (x < W - 20) { const w = 4 + R() * 26; if (R() < 0.8) g.fillRect(x, y, w, 4); x += w + 4; } }
  g.globalAlpha = 0.5; g.strokeStyle = hue; g.lineWidth = 2; g.beginPath(); for (let x = 0; x < W; x += 4) g.lineTo(x, 90 + Math.sin(x * 0.08) * 12 + (R() - 0.5) * 8); g.stroke();
  g.globalAlpha = 1; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
