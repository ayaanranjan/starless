// src/story/cutscenes.js — STORY. playCutscene(name, ctx) -> { promise, skip() }; buildMenuBackdrop(ctx).
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { makeStars, makePerihelion, makeHarvester, makeBeam, makeCockpit, makeRocket, makeArk, makeWarpTunnel, makeEye, makeEarth, makeDarkPlanet, makeCloudLayer, glowTexture, sunTexture, makeNebula, makeFlare, makeDust,
  makeFleshTunnel, makeFleshCavern, makeHeart, makeBlackHole, makeRingStation, makeEscapePod, makeAstronaut, makeHollowFigure, makeFleshSky, makeTown } from './props.js';

const CANCEL = Symbol('cutscene-cancel');
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (t, a, b) => clamp01((t - a) / (b - a));
const PATCH = new THREE.Vector3(0.22, 0.14, -1).normalize();

function crew(ctx) {
  const list = [];
  // Slot order (not Map insertion order, which puts the local player first) so every peer attributes lines identically.
  try {
    const ps = Array.from(ctx.players?.values?.() || []).sort((a, b) => (+a?.slot || 0) - (+b?.slot || 0));
    for (const p of ps) if (p?.callsign && !list.includes(p.callsign)) list.push(p.callsign);
  } catch (e) { /* ignore */ }
  for (const c of CONFIG.callsigns || ['VEGA', 'ORION', 'LYRA', 'ATLAS']) if (!list.includes(c)) list.push(c);
  return list;
}

function disposeTree(root) {
  const geos = new Set(), mats = new Set(), texs = new Set();
  root.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) { mats.add(m); for (const k in m) { const v = m[k]; if (v && v.isTexture) texs.add(v); } if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k]?.value; if (v && v.isTexture) texs.add(v); } }
    if (o.isLight && o.dispose) o.dispose();
    if (o.isInstancedMesh && o.dispose) o.dispose(); // frees the instanceMatrix GPU buffer
  });
  geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); texs.forEach((t) => t.dispose());
}

// DOM overlay (caption + veil) inserted as first child of #ui so UI subtitles/cards stay above it.
function makeOverlay() {
  const parent = document.getElementById('ui') || document.body;
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:0;display:flex;align-items:center;justify-content:center;';
  const veil = document.createElement('div');
  veil.style.cssText = 'position:absolute;inset:0;background:#000;opacity:0;transition:opacity 0.5s linear;';
  const cap = document.createElement('div');
  cap.style.cssText = 'position:relative;color:#cfd9e2;font:400 20px "Share Tech Mono",monospace;letter-spacing:.32em;text-align:center;white-space:pre-line;opacity:1;transition:opacity 1.2s;text-shadow:0 0 12px rgba(120,200,255,.35);padding:0 16px;';
  el.append(veil, cap);
  const ensure = () => { if (!el.isConnected) parent.insertBefore(el, parent.firstChild); };
  ensure();
  return {
    veil(color, opacity, sec) { ensure(); veil.style.transition = `opacity ${Math.max(0.001, sec)}s linear`; veil.style.background = color; void veil.offsetWidth; veil.style.opacity = String(opacity); },
    text(s, style) { ensure(); cap.style.opacity = '1'; if (style === 'serif') { cap.style.font = '300 italic 44px "Cormorant Garamond",serif'; cap.style.letterSpacing = '.18em'; } else { cap.style.font = '400 20px "Share Tech Mono",monospace'; cap.style.letterSpacing = '.32em'; } cap.textContent = s; },
    hideText(sec = 1.2) { cap.style.transition = `opacity ${sec}s`; cap.style.opacity = '0'; },
    remove() { el.remove(); },
  };
}

let activeRun = null;

function createRun(ctx, name) {
  const scene = ctx.scene, camera = ctx.camera;
  const root = new THREE.Group(); root.name = 'cutscene-' + name;
  const saved = { bg: scene?.background ?? null, fog: scene?.fog ?? null, fov: 72, near: camera?.near ?? 0.05, far: camera?.far ?? 1000,
    parent: null, pos: camera?.position.clone(), quat: camera?.quaternion.clone(), up: camera?.up.clone(), hidden: [], cinematic: ctx.cinematic };
  if (camera && camera.parent && camera.parent !== scene) { saved.parent = camera.parent; scene?.add(camera); }
  // Never hide the camera itself: the player's flashlight rig is parented to it and must not stay hidden if a level loads.
  if (scene) { for (const ch of scene.children) if (ch.visible && ch !== camera) { ch.visible = false; saved.hidden.push(ch); } scene.add(root); }
  ctx.cinematic = true;
  const overlay = makeOverlay();
  const pending = new Set(), fns = new Set(), loops = [], sounds = [];
  let done = false, cancelled = false, external = false, clock = 0, shotFn = null, shotT = 0, resolveOuter;
  const promise = new Promise((r) => { resolveOuter = r; });
  // main.js moved on without us (menu / level load tore the scene down, or the game state changed):
  // abort at once and leave the new owner's scene, camera and UI alone.
  const startState = ctx.gameState;
  const superseded = () => (scene && root.parent !== scene) || (typeof startState === 'string' && ctx.gameState !== startState);
  const watchdog = setInterval(() => { try { if (!done && superseded()) { external = true; run.finish(); } } catch (e) { /* ignore */ } }, 200);

  const tick = (dt) => {
    if (done) return;
    if (superseded()) { external = true; run.finish(); return; }
    dt = Math.min(Math.max(dt || 0.016, 0), 0.1); clock += dt; shotT += dt;
    for (const f of fns) { try { f(dt, clock); } catch (e) { console.warn('[cutscene]', e); fns.delete(f); } }
    if (shotFn && camera) { try { shotFn(shotT, dt); } catch (e) { console.warn('[cutscene shot]', e); shotFn = null; } }
  };
  let removeUpdate = null;
  const r = typeof ctx.addUpdate === 'function' ? ctx.addUpdate(tick) : null;
  if (typeof r === 'function') removeUpdate = r;
  else if (r && typeof r.remove === 'function') removeUpdate = () => r.remove();
  else if (!ctx.addUpdate) { let last = performance.now(), raf = 0; const loop = () => { const n = performance.now(); tick((n - last) / 1000); last = n; raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop); removeUpdate = () => cancelAnimationFrame(raf); }

  const run = {
    ctx, root, scene, camera, overlay, promise,
    get cancelled() { return cancelled; }, get t() { return clock; },
    wait(sec) {
      if (cancelled) return Promise.reject(CANCEL);
      return new Promise((res, rej) => {
        const e = { rej, id: 0 };
        e.id = setTimeout(() => { pending.delete(e); if (cancelled) rej(CANCEL); else res(); }, Math.max(0, sec) * 1000);
        pending.add(e);
      });
    },
    on(fn) { fns.add(fn); return () => fns.delete(fn); },
    shot(fn) { shotFn = fn; shotT = 0; if (fn && camera) { try { fn(0, 0); } catch (e) { /* ignore */ } } },
    fov(f) { if (camera) { camera.fov = f; camera.updateProjectionMatrix(); } },
    space(far = 30000) { if (scene) { scene.background = new THREE.Color(0x000000); scene.fog = null; } if (camera) { camera.near = 0.5; camera.far = far; camera.updateProjectionMatrix(); } },
    sfx(n, o) {
      if (cancelled) return;
      try { const h = ctx.audio?.play?.(n, o); if (h && h.stop) { sounds.push(h); if (sounds.length > 48) sounds.shift(); } } catch (e) { /* ignore */ }
    },
    loop(n, o) { if (cancelled) return null; try { const h = ctx.audio?.loop?.(n, o); if (h) loops.push(h); return h; } catch (e) { return null; } },
    shake(i, d) { try { ctx.fx?.shake?.(i, d); } catch (e) { /* ignore */ } },
    flash(c, i, d) { try { ctx.fx?.flash?.(c, i, d); } catch (e) { /* ignore */ } },
    glitch(a, d) { try { ctx.fx?.pulseGlitch?.(a, d); } catch (e) { /* ignore */ } },
    line(who, text, secs, radio = true) {
      if (cancelled) return;
      try { ctx.ui?.subtitle?.(who, text, secs); } catch (e) { /* ignore */ }
      if (radio) { this.sfx('radio', { volume: 0.35 }); try { const h = ctx.audio?.speak?.(Math.max(0.6, secs - 0.8)); if (h && h.stop) sounds.push(h); } catch (e) { /* ignore */ } }
    },
    async say(who, text, secs, radio = true) { if (cancelled) throw CANCEL; this.line(who, text, secs, radio); await this.wait(secs + 0.2); },
    // v2 horror beats: always through the core APIs (they honor reduce-flashing); safe if scares.js is missing.
    get rf() { return !!(ctx.settings?.reduceFlashing); },
    scare(kind, opts = {}) {
      if (cancelled) return false;
      let ok = false;
      try { if (typeof ctx.scare === 'function') ok = !!ctx.scare(kind, Object.assign({ force: true }, opts)); } catch (e) { console.warn('[cutscene scare]', e); }
      if (typeof ctx.scare !== 'function') { this.sfx('stinger', { volume: 1 }); this.shake(0.6, 0.5); this.glitch(0.8, 0.35); }
      return ok;
    },
    strobe(opts = {}) {
      if (cancelled) return;
      try { if (typeof ctx.strobe === 'function') { ctx.strobe(opts); return; } } catch (e) { console.warn('[cutscene strobe]', e); return; }
      this.flash(opts.color ?? 0xffffff, Math.min(0.45, (opts.intensity ?? 0.7) * 0.6), 0.5);
    },
    async type(text, cps = 16) {
      for (let i = 1; i <= text.length; i++) {
        overlay.text(text.slice(0, i) + (i < text.length ? '▌' : ''));
        if (text[i - 1] !== ' ' && i % 2) this.sfx('typing', { volume: 0.25 });
        await this.wait(1 / cps);
      }
    },
    get done() { return done; },
    finish() {
      if (done) return; done = true; cancelled = true;
      if (activeRun === run) activeRun = null;
      try {
        clearInterval(watchdog);
        for (const e of pending) { clearTimeout(e.id); try { e.rej(CANCEL); } catch (er) { /* ignore */ } }
        pending.clear(); fns.clear(); shotFn = null;
        try { removeUpdate?.(); } catch (e) { /* ignore */ }
        for (const h of loops) { try { h?.stop?.(0.4); } catch (e) { /* ignore */ } }
        for (const h of sounds) { try { h?.stop?.(0.25); } catch (e) { /* ignore */ } }
        loops.length = 0; sounds.length = 0;
        try { scene?.remove(root); disposeTree(root); } catch (e) { console.warn('[cutscene] dispose', e); }
        if (scene) for (const o of saved.hidden) if (o.parent === scene) o.visible = true;
        if (!external) {
          if (scene) { scene.background = saved.bg; scene.fog = saved.fog; }
          if (camera) {
            if (saved.parent) saved.parent.add(camera);
            if (saved.pos) camera.position.copy(saved.pos); if (saved.quat) camera.quaternion.copy(saved.quat); if (saved.up) camera.up.copy(saved.up);
            camera.fov = 72; camera.near = saved.near; camera.far = saved.far; camera.updateProjectionMatrix();
          }
        }
        try { overlay.remove(); } catch (e) { /* ignore */ }
        ctx.cinematic = false;
        if (!external) {
          try { ctx.ui?.letterbox?.(false); ctx.ui?.fade?.(false, 0.6); } catch (e) { /* ignore */ }
          try { ctx.fx?.setGlitch?.(0); } catch (e) { /* ignore */ }
        }
      } catch (e) { console.warn('[cutscene] finish', e); }
      finally { resolveOuter(); }
    },
  };
  return run;
}

// ============================================================ INTRO
async function intro(run) {
  const { ctx, root, camera } = run;
  const [C1, C2] = crew(ctx);
  run.space();
  const stars = makeStars({ patchDir: PATCH, count: 8000 }); root.add(stars.points);
  root.add(new THREE.AmbientLight(0x1c2533, 1.0));
  const key = new THREE.DirectionalLight(0xfff0dd, 1.6); key.position.set(1, 0.6, 0.8); root.add(key);
  const rim = new THREE.DirectionalLight(0x6fc8ff, 1.0); rim.position.set(-0.4, 0.3, -1); root.add(rim);
  const ship = makePerihelion(); root.add(ship.group);
  const cockpit = makeCockpit(); cockpit.group.position.set(0, 0.2, -33.5); cockpit.group.visible = false; ship.group.add(cockpit.group);
  const harv = makeHarvester(); root.add(harv.group);
  const beam = makeBeam(0xe4f6ff, 58, 46); beam.mesh.visible = false; root.add(beam.mesh);

  const S = new THREE.Vector3(0, 0, 60), vel = new THREE.Vector3(0, 0, -7);
  const H = new THREE.Vector3(), maw = new THREE.Vector3(), tmp = new THREE.Vector3(), look = new THREE.Vector3();
  let hDist = 1900, pull = 0, pullT = 0;
  const placeHarv = () => { H.copy(S).addScaledVector(PATCH, hDist); harv.group.position.copy(H); harv.group.lookAt(S); };
  placeHarv();
  run.on((dt, t) => {
    if (pull > 0) { pullT += dt; harv.mawWorld(maw); tmp.subVectors(maw, S).normalize(); vel.lerp(tmp.multiplyScalar(Math.min(10 + 6 * pullT * pullT, 120)), Math.min(1, dt * 2)); }
    S.addScaledVector(vel, dt); ship.group.position.copy(S);
    if (pull > 0) { ship.group.rotation.z += dt * 0.25 * pull; ship.group.rotation.x += dt * 0.08 * pull; }
    ship.update(dt); cockpit.update(dt); harv.update(dt); beam.update(t);
    if (pull > 0) harv.group.lookAt(S); else placeHarv();
    stars.update(camera, t);
    if (beam.mesh.visible) { harv.mawWorld(maw); tmp.copy(S).addScaledVector(PATCH, -40); beam.set(tmp, maw); }
  });

  try { ctx.ui?.fade?.(false, 0.01); } catch (e) { /* ignore */ }
  run.overlay.veil('#000', 1, 0.001);
  ctx.ui?.letterbox?.(true);
  try { ctx.audio?.ambience?.('cutscene'); } catch (e) { /* ignore */ }
  await run.wait(1.0);
  await run.type('2091 — 7.2 AU BEYOND NEPTUNE', 15);
  await run.wait(1.2);
  await run.type('2091 — 7.2 AU BEYOND NEPTUNE\nICV PERIHELION · DEEP SURVEY · DAY 412', 22);
  await run.wait(1.6);
  run.overlay.hideText(1.0);

  // Shot A — the ship glides past
  run.fov(48); S.set(0, 0, 60);
  const camA = new THREE.Vector3(-13, -4.5, 0);
  run.shot((lt) => { camera.position.set(camA.x + lt * 0.15, camA.y + lt * 0.05, camA.z); look.copy(S); look.z -= 8; camera.lookAt(look); });
  run.overlay.veil('#000', 0, 3.0);
  const hum = run.loop('engine_hum', { volume: 0.35 });
  await run.wait(2.5);
  await run.say('CONTROL', 'Perihelion, Control. Survey telescopes lost another forty stars in your sector this week.', 5.2);
  await run.say('HALE', 'Confirmed, Dr. Okafor. The Lantern signal holds at one-point-four-two gigahertz. It is repeating our own carrier wave back to us.', 6.0);

  // Shot B — over the shoulder toward the dying patch
  run.fov(52);
  run.shot((lt) => { camera.position.copy(S).add(tmp.set(6, 7, 78 - lt * 1.6)); look.copy(S).addScaledVector(PATCH, 400); camera.lookAt(look); });
  const slow = run.on((dt) => { stars.dark = Math.min(0.38, stars.dark + dt * 0.03); });
  await run.say(C1, 'Then something out there knows we are listening.', 3.6);
  await run.say('CONTROL', 'Hold standoff distance. Observe, record, come home. That is the job.', 4.4);

  // Shot C — telephoto on the patch, stars dying faster
  run.fov(24);
  run.shot((lt) => { camera.position.copy(S).add(tmp.set(-4, 3.2, 26)); look.copy(S).addScaledVector(PATCH, 1000); look.y += Math.sin(lt * 0.7) * 3; camera.lookAt(look); });
  slow(); // otherwise it clamps dark back to 0.38 every frame and the stars never die faster
  const fast = run.on((dt) => { stars.dark = Math.min(1.25, stars.dark + dt * 0.11); });
  run.sfx('static', { volume: 0.25 });
  await run.say(C2, 'They are going out faster. Hale, are you seeing this?', 3.6);
  await run.say('HALE', 'I am. The dark region is no longer expanding. It is approaching.', 4.4);
  fast();

  // Shot D — the Harvester unfolds
  run.fov(58);
  run.stingerDone = false;
  run.sfx('stinger', { volume: 0.9 }); try { ctx.audio?.stinger?.(); } catch (e) { /* ignore */ }
  run.sfx('metal_groan', { volume: 0.8 });
  let dT = 0;
  run.on((dt) => {
    dT += dt; stars.dark = 1.3;
    harv.setVeins(clamp01(dT / 4) * (0.75 + 0.25 * Math.sin(dT * 9) * (dT < 4 ? 1 : 0.2)));
    harv.setUnfold(smooth((dT - 2) / 8)); harv.setMaw(smooth((dT - 6) / 6) * 0.65);
    hDist = lerp(1900, 820, smooth(dT / 13));
  });
  run.shot((lt) => { camera.position.copy(S).add(tmp.set(-46 - lt * 0.8, -14, 70 + lt * 1.5)); look.copy(S).lerp(H, 0.42); camera.lookAt(look); });
  run.shake(0.15, 3);
  await run.wait(3.5);
  await run.say(C1, 'Control, we have a contact. It is huge. It is—', 3.2);
  run.sfx('metal_groan', { volume: 1 });
  await run.wait(2.6);

  // power dies (exterior)
  run.sfx('alarm', { volume: 0.7 }); run.glitch(0.6, 0.5);
  let pT = 0;
  const pw = run.on((dt) => { pT += dt; const p = pT < 1.6 ? (Math.random() < 0.5 ? 1 - pT / 1.6 : 0.1) : 0; ship.setPower(p); cockpit.setPower(p); });
  await run.wait(2.2);
  pw(); ship.setPower(0); vel.multiplyScalar(0.4); hum?.stop?.(0.3);

  // Shot E — cockpit, red alarm
  ship.hull.visible = false; ship.ring.visible = false; cockpit.group.visible = true;
  cockpit.setAlarm(true); cockpit.setGlitch(0.85); cockpit.setPower(0.3);
  const al = run.loop('alarm_loop', { volume: 0.45 });
  root.children.forEach((c) => { if (c.isAmbientLight) c.intensity = 0.25; });
  run.fov(64);
  const cp = new THREE.Vector3(), ct = new THREE.Vector3();
  run.shot((lt) => {
    cockpit.group.localToWorld(cp.set(Math.sin(lt * 9) * 0.01, 0.3 + Math.sin(lt * 13) * 0.01, 1.25));
    cockpit.group.localToWorld(ct.set(0.4 + Math.sin(lt * 0.5) * 0.3, 0.55, -10));
    camera.position.copy(cp); camera.lookAt(ct);
  });
  run.shake(0.25, 1.0); run.glitch(0.5, 0.6);
  await run.say('HALE', 'Main bus offline. Reactor is not— is not resp— not responding.', 4.0);
  run.sfx('static', { volume: 0.6 }); run.glitch(0.7, 0.4);
  await run.say('CONTROL', 'Perihelion, respond— Perihelion, do you read—', 3.0);

  // Shot F — the beam
  ship.hull.visible = true; ship.ring.visible = true; cockpit.group.visible = false;
  beam.mesh.visible = true; pull = 0.25;
  let bT = 0;
  run.on((dt) => { bT += dt; beam.mat.uniforms.uReach.value = smooth(bT / 2.2); beam.mat.uniforms.uI.value = 0.4 + smooth(bT / 3) * 1.2 + Math.random() * 0.2; harv.setMaw(0.65 + 0.35 * smooth(bT / 4)); pull = 0.25 + bT * 0.25; });
  run.fov(50);
  run.shot((lt) => { camera.position.copy(S).add(tmp.set(34 - lt * 1.5, 12 + lt * 0.6, 48 - lt * 2)); camera.lookAt(S); });
  run.sfx('stinger', { volume: 1 }); run.sfx('static', { volume: 0.8 }); run.shake(0.5, 6); run.glitch(0.6, 1.2);
  await run.say(C2, 'It is pulling us in!', 2.4);
  run.glitch(1, 1.5); run.sfx('metal_groan', { volume: 1 }); run.shake(0.9, 3);
  run.line('HALE', 'I am sorry. I cannot— I c— I—', 2.6);
  await run.wait(2.2);
  run.flash?.(0xffffff, 1, 0.6);
  run.overlay.veil('#e9f4ff', 1, 0.9);
  await run.wait(1.4);
  al?.stop?.(0.2);
  run.overlay.veil('#000', 1, 0.08);
  try { ctx.audio?.ambience?.('silence'); } catch (e) { /* ignore */ }
  await run.wait(1.6);
  run.overlay.text('THEY TOOK US.', 'serif');
  await run.wait(4.0);
  run.overlay.hideText(1.2);
  await run.wait(1.4);
}

// ============================================================ L1 END — escape from Vesper
async function l1End(run) {
  const { ctx, root, scene, camera } = run;
  const [C1] = crew(ctx);
  run.space(30000);
  const bgLow = new THREE.Color(0x26330f), bgSpace = new THREE.Color(0x000000);
  scene.background = bgLow.clone();
  const fogLow = new THREE.Color(0x4b5c1d);
  scene.fog = new THREE.FogExp2(fogLow.clone(), 0.004);
  const hemi = new THREE.HemisphereLight(0xa8c860, 0x0c1006, 1.2); root.add(hemi);
  const dir = new THREE.DirectionalLight(0xd8e8a0, 0.7); dir.position.set(0.3, 1, 0.2); root.add(dir);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), new THREE.MeshStandardMaterial({ color: 0x1b2210, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -1; root.add(ground);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x3a3d35, roughness: 0.9, metalness: 0.3 });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 1.2, 24), padMat); pad.position.y = -0.6; root.add(pad);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(2, 28, 2), padMat); tower.position.set(-5.5, 13, 0); root.add(tower);
  for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.3, 0.3), padMat); b.position.set(-3.8, 3 + i * 4.2, 0); root.add(b); }
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x252b18, roughness: 1 }), 120);
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < 120; i++) { const a = Math.random() * 6.28, r = 20 + Math.random() * 300; p.set(Math.cos(a) * r, 0, Math.sin(a) * r); q.setFromEuler(new THREE.Euler(Math.random(), Math.random(), 0)); s.setScalar(1 + Math.random() * 6); rocks.setMatrixAt(i, m.compose(p, q, s)); } }
  root.add(rocks);
  const rocket = makeRocket(); root.add(rocket.group);
  const puff = glowTexture('rgba(255,255,255,0.9)', 'rgba(255,255,255,0.35)');
  const layers = [makeCloudLayer({ y: 120, map: puff, color: 0x93ad4d, opacity: 0.55 }), makeCloudLayer({ y: 175, map: puff, color: 0x7f9a3e, opacity: 0.6 }), makeCloudLayer({ y: 235, map: puff, color: 0x6f8a35, opacity: 0.65, size: 140 })];
  layers.forEach((l) => root.add(l));
  // smoke
  const SN = 260, sPos = new Float32Array(SN * 3), sVel = new Float32Array(SN * 3); let sIdx = 0;
  for (let i = 0; i < SN; i++) sPos[i * 3 + 1] = -9999;
  const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const smoke = new THREE.Points(sGeo, new THREE.PointsMaterial({ map: puff, size: 9, color: 0xa7a890, transparent: true, opacity: 0.35, depthWrite: false }));
  smoke.frustumCulled = false; root.add(smoke);
  // lightning
  const LN = 14, lPos = new Float32Array(LN * 3);
  const lGeo = new THREE.BufferGeometry(); lGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
  const bolt = new THREE.Line(lGeo, new THREE.LineBasicMaterial({ color: 0xe0ffb8, transparent: true, opacity: 0, fog: false })); bolt.frustumCulled = false; root.add(bolt);
  const strike = (camPos) => {
    const a = Math.random() * 6.28, r = 120 + Math.random() * 380;
    let x = camPos.x + Math.cos(a) * r, z = camPos.z + Math.sin(a) * r, y = 240;
    for (let i = 0; i < LN; i++) { lPos[i * 3] = x; lPos[i * 3 + 1] = y; lPos[i * 3 + 2] = z; x += (Math.random() - 0.5) * 30; z += (Math.random() - 0.5) * 30; y -= 240 / (LN - 1); }
    lGeo.attributes.position.needsUpdate = true; bolt.material.opacity = 1; hemi.intensity = 4.5;
    run.sfx('thunder', { volume: 0.5 + Math.random() * 0.4 });
  };
  const stars = makeStars({ patchDir: PATCH, count: 5000, dark: 1.3 }); stars.mat.uniforms.uOpacity.value = 0; root.add(stars.points);
  const ark = makeArk(); ark.group.position.set(0, 1450, -220); ark.group.rotation.y = 0.5; root.add(ark.group);
  const tractor = makeBeam(0x6bff9a, 55, 16); tractor.mesh.visible = false; root.add(tractor.mesh);

  const R = rocket.group.position; let vy = 0, ay = 0, nextBolt = 0.6, captured = 0;
  const arkPos = new THREE.Vector3(), tmp = new THREE.Vector3(), look = new THREE.Vector3();
  run.on((dt, t) => {
    vy += ay * dt; if (captured > 0) vy = lerp(vy, 6, Math.min(1, dt * 0.8)); R.y += vy * dt;
    if (captured > 0) { rocket.group.rotation.z = Math.sin(t * 9) * 0.03 * captured; }
    rocket.update(dt); stars.update(camera, t); tractor.update(t);
    // smoke emit
    const th = rocket.flame.visible ? 1 : 0;
    for (let k = 0; k < 3 && th; k++) { const i = sIdx++ % SN; sPos[i * 3] = R.x + (Math.random() - 0.5) * 2; sPos[i * 3 + 1] = R.y - 4; sPos[i * 3 + 2] = R.z + (Math.random() - 0.5) * 2; const a = Math.random() * 6.28, sp = R.y < 12 ? 9 : 2; sVel[i * 3] = Math.cos(a) * sp; sVel[i * 3 + 1] = R.y < 12 ? Math.random() * 2 : -6; sVel[i * 3 + 2] = Math.sin(a) * sp; }
    for (let i = 0; i < SN; i++) { sPos[i * 3] += sVel[i * 3] * dt; sPos[i * 3 + 1] += sVel[i * 3 + 1] * dt; sPos[i * 3 + 2] += sVel[i * 3 + 2] * dt; sVel[i * 3] *= 0.985; sVel[i * 3 + 2] *= 0.985; }
    sGeo.attributes.position.needsUpdate = true;
    // altitude → atmosphere
    const alt = clamp01((camera.position.y - 230) / 160);
    scene.background.copy(bgLow).lerp(bgSpace, alt);
    scene.fog.color.copy(fogLow).lerp(bgSpace, alt);
    const inCloud = camera.position.y > 100 && camera.position.y < 260 ? 1 : 0;
    scene.fog.density = lerp(lerp(0.004, 0.009, inCloud), 0.00012, alt);
    stars.mat.uniforms.uOpacity.value = alt;
    hemi.intensity = lerp(hemi.intensity, lerp(1.2, 0.35, alt), Math.min(1, dt * 6));
    bolt.material.opacity = Math.max(0, bolt.material.opacity - dt * 7);
    nextBolt -= dt; if (nextBolt < 0 && alt < 0.95) { strike(camera.position); nextBolt = 0.7 + Math.random() * 1.8; }
    if (tractor.mesh.visible) { ark.hangarWorld(arkPos); tmp.copy(R); tmp.y -= 6; tractor.set(tmp, arkPos); }
  });

  try { ctx.ui?.fade?.(false, 0.01); } catch (e) { /* ignore */ }
  run.overlay.veil('#000', 1, 0.001);
  ctx.ui?.letterbox?.(true);
  try { ctx.audio?.ambience?.('cutscene'); } catch (e) { /* ignore */ }
  // Shot 1 — ignition from the ground
  run.fov(58);
  run.shot((lt) => { camera.position.set(26 - lt * 0.4, 2.2, 34 - lt * 0.6); look.set(0, 9 + Math.max(0, R.y) * 0.9, 0); camera.lookAt(look); });
  run.overlay.veil('#000', 0, 1.2);
  rocket.setThrust(0.35); run.sfx('rocket_launch', { volume: 1 }); run.shake(0.25, 3);
  run.line('HALE', 'Valves holding. Main engine at full thrust.', 3.0);
  await run.wait(2.6);
  rocket.setThrust(1); ay = 7; run.shake(0.5, 3);
  await run.say(C1, 'Go, go, GO!', 2.0);
  await run.wait(1.5);
  // Shot 2 — chase through the cloud deck
  run.fov(66);
  run.shot((lt) => { camera.position.set(R.x + 7 + Math.sin(lt * 7) * 0.15, R.y - 16, R.z + 12); look.set(R.x, R.y + 18, R.z); camera.lookAt(look); });
  run.shake(0.35, 6);
  await run.wait(5.5);
  // Shot 3 — out into space; relief
  ay = -2; rocket.setThrust(0.6);
  run.fov(55);
  run.shot((lt) => { camera.position.set(R.x + 34, R.y + 6 - lt * 0.5, R.z + 46); look.set(R.x, R.y + 8, R.z); camera.lookAt(look); });
  await run.wait(1.0);
  try { ctx.audio?.ambience?.('silence'); } catch (e) { /* ignore */ }
  await run.say(C1, 'We are out... We are actually out.', 3.2);
  await run.say('HALE', 'Orbit in ninety seconds. Plotting a course for home.', 3.4);
  // Shot 4 — the Ark looms, tractor beam
  run.sfx('stinger', { volume: 0.9 }); run.sfx('metal_groan', { volume: 0.8 });
  run.fov(60);
  let aT = 0;
  run.on((dt) => { aT += dt; ark.setLights(smooth(aT / 2.5)); ark.group.position.y = lerp(1450, R.y + 380, smooth(aT / 6)); if (aT > 2.2) { tractor.mesh.visible = true; tractor.mat.uniforms.uReach.value = smooth((aT - 2.2) / 1.6); tractor.mat.uniforms.uI.value = 1.1 + Math.random() * 0.2; } if (aT > 3.6) { captured = Math.min(1, (aT - 3.6) / 1.5); rocket.setThrust(Math.random() < 0.5 ? 0.15 : 0.0); ay = 0; } });
  run.shot((lt) => { camera.position.set(R.x - 40, R.y - 34, R.z + 52); look.set(R.x, R.y + 120 + lt * 8, R.z - 40); camera.lookAt(look); });
  await run.wait(3.8);
  run.shake(0.6, 2.5); run.glitch(0.5, 0.8); run.sfx('static', { volume: 0.5 });
  await run.wait(1.2);
  await run.say('HALE', 'Something has us.', 2.8);
  run.overlay.veil('#000', 1, 1.2);
  await run.wait(1.5);
}

// ============================================================ L2 END — warp, then the eye
async function l2End(run) {
  const { ctx, root, scene, camera } = run;
  run.space(5000);
  const tunnel = makeWarpTunnel(); tunnel.mesh.position.z = -320; root.add(tunnel.mesh);
  const cols = [new THREE.Color(0xff1838), new THREE.Color(0x2cf0ff), new THREE.Color(0xffffff), new THREE.Color(0x000000)];
  let wT = 0;
  const warpFn = run.on((dt) => {
    wT += dt; tunnel.update(wT);
    const k = Math.min(2.999, wT / 3.2), i = Math.floor(k), f = smooth(k - i);
    tunnel.mat.uniforms.uColor.value.copy(cols[i]).lerp(cols[i + 1], f);
    tunnel.mat.uniforms.uSpeed.value = 2.5 + wT * 0.6;
    tunnel.mat.uniforms.uFade.value = 1 - smooth((wT - 9) / 1.2);
    camera.up.set(Math.sin(wT * 0.25), Math.cos(wT * 0.25), 0);
  });
  try { ctx.ui?.fade?.(false, 0.01); } catch (e) { /* ignore */ }
  ctx.ui?.letterbox?.(true);
  try { ctx.audio?.ambience?.('cutscene'); } catch (e) { /* ignore */ }
  run.fov(80);
  run.shot((lt) => { camera.position.set(Math.sin(lt * 3) * 0.4, Math.cos(lt * 2.3) * 0.4, 0); camera.lookAt(0, 0, -100); });
  run.overlay.veil('#fff', 0, 0.6);
  run.sfx('warp', { volume: 1 }); run.shake(0.4, 10); run.glitch(0.4, 0.6);
  run.line('HALE', 'Warp field unstable. I cannot hold the—', 3.0);
  await run.wait(3.2); run.sfx('warp', { volume: 0.8 }); run.glitch(0.7, 0.5);
  await run.wait(3.2); run.sfx('warp', { volume: 0.9 }); run.glitch(1, 0.6); run.flash(0xffffff, 0.8, 0.4);
  await run.wait(3.6);
  // silence — violet void
  warpFn(); root.remove(tunnel.mesh); tunnel.mesh.geometry.dispose(); tunnel.mat.dispose();
  camera.up.set(0, 1, 0);
  try { ctx.audio?.ambience?.('silence'); } catch (e) { /* ignore */ }
  scene.background = new THREE.Color(0x06020c);
  const dN = 1500, dPos = new Float32Array(dN * 3);
  for (let i = 0; i < dN; i++) { dPos[i * 3] = (Math.random() - 0.5) * 900; dPos[i * 3 + 1] = (Math.random() - 0.5) * 600; dPos[i * 3 + 2] = -Math.random() * 1400; }
  const dGeo = new THREE.BufferGeometry(); dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  const dust = new THREE.Points(dGeo, new THREE.PointsMaterial({ color: 0x8a5cff, size: 1.6, sizeAttenuation: true, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  root.add(dust);
  const eye = makeEye(1150); eye.mesh.position.set(0, 20, -950); root.add(eye.mesh);
  run.fov(52);
  run.shot((lt) => { camera.position.set(0, 0, -lt * 6); camera.lookAt(0, 12, -950); });
  let eT = 0;
  run.on((dt) => {
    eT += dt; eye.update(eT); dust.rotation.z += dt * 0.004;
    const open = eT < 3.5 ? 0 : smooth((eT - 3.5) / 5.5) * (1 - 0.08 * Math.max(0, Math.sin(eT * 0.9)));
    eye.mat.uniforms.uOpen.value = open;
    eye.mat.uniforms.uPupil.value = lerp(1.6, 0.7, smooth((eT - 8) / 3));
    eye.mat.uniforms.uLook.value.set(lerp(0.12, 0.0, smooth((eT - 7) / 3)), lerp(0.05, 0.0, smooth((eT - 7) / 3)));
  });
  run.overlay.veil('#000', 0, 1.5);
  await run.wait(2.5);
  run.line('HALE', '...Where are we?', 2.6, false);
  await run.wait(4.0);
  run.sfx('stinger', { volume: 0.6 }); run.sfx('whisper', { volume: 0.7 });
  await run.wait(2.5);
  await run.say('HALE', 'There is something in the dark. It is... looking at us.', 4.2, false);
  run.overlay.veil('#000', 1, 1.6);
  await run.wait(2.0);
}

// ============================================================ ENDING — Earth at dawn
async function ending(run) {
  const { ctx, root, camera } = run;
  const [C1, C2] = crew(ctx);
  run.space(40000);
  const tunnel = makeWarpTunnel(); tunnel.mesh.position.z = -320; root.add(tunnel.mesh);
  tunnel.mat.uniforms.uColor.value.set(0xa8d8ff);
  let wT = 0;
  const wf = run.on((dt) => { wT += dt; tunnel.update(wT * Math.max(0.2, 1 - wT * 0.15)); tunnel.mat.uniforms.uSpeed.value = Math.max(0.3, 4 - wT); });
  try { ctx.ui?.fade?.(false, 0.01); } catch (e) { /* ignore */ }
  ctx.ui?.letterbox?.(true);
  try { ctx.audio?.ambience?.('cutscene'); } catch (e) { /* ignore */ }
  run.fov(75);
  run.shot((lt) => { camera.position.set(0, 0, -lt * 2); camera.lookAt(0, 0, -200); });
  run.overlay.veil('#000', 0, 0.8);
  run.sfx('warp', { volume: 0.8 }); run.shake(0.3, 3);
  await run.wait(3.6);
  run.overlay.veil('#ffffff', 1, 0.5);
  await run.wait(0.6);
  wf(); root.remove(tunnel.mesh); tunnel.mesh.geometry.dispose(); tunnel.mat.dispose();
  try { ctx.audio?.ambience?.('silence'); } catch (e) { /* ignore */ }
  // Earth
  const stars = makeStars({ patchDir: PATCH, count: 6000, dark: 0 }); stars.mat.uniforms.uOpacity.value = 0.6; root.add(stars.points);
  const earth = makeEarth(1000); earth.group.position.set(0, -1150, -1400); root.add(earth.group);
  const sunMat = new THREE.SpriteMaterial({ map: sunTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  const sun = new THREE.Sprite(sunMat); sun.scale.setScalar(2600); root.add(sun);
  const sunDir = new THREE.Vector3(), look = new THREE.Vector3();
  const setSun = (el) => { const az = 0.2, e = el * Math.PI / 180; sunDir.set(Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e)); sun.position.copy(camera.position).addScaledVector(sunDir, 12000); };
  const flare = makeFlare({ color: 0xfff0d8, streak: 0x9ccfff, size: 1.1 }); root.add(flare.group);
  const ec = new THREE.Vector3(), bias = new THREE.Vector3(0.5, 0.25, 0.5);
  let sT = 0;
  run.on((dt, t) => {
    sT += dt; earth.update(t); stars.update(camera, t); setSun(lerp(-12, 1.5, smooth(sT / 30)));
    // light Earth from the real sun (biased toward camera so the day side reads), flare only once the sun clears the limb
    earth.sun.copy(sun.position).sub(earth.group.position).normalize().add(bias).normalize();
    ec.copy(earth.group.position).sub(camera.position);
    const vis = smooth((sunDir.angleTo(ec) - Math.asin(Math.min(1, 1030 / ec.length())) + 0.003) / 0.035);
    flare.update(camera, sun.position, vis * 1.25, t);
  });
  run.fov(42);
  run.shot((lt) => { camera.position.set(lt * 0.6, lt * 0.25, -lt * 2.2); look.set(90 + lt * 1.2, -30 + lt * 0.5, -1400); camera.lookAt(look); camera.up.set(Math.sin(0.06 + lt * 0.002), 1, 0).normalize(); });
  run.overlay.veil('#ffffff', 0, 3.5);
  await run.wait(6.0);
  await run.say(C1, 'Is that...?', 2.4, false);
  await run.wait(1.0);
  await run.say(C2, 'Home. That is home.', 2.8, false);
  await run.wait(1.5);
  await run.say('HALE', 'Earth. Confirmed. Hailing Control on the old frequency.', 4.0);
  run.sfx('static', { volume: 0.35 }); run.sfx('beep', { volume: 0.5 });
  await run.wait(2.2);
  await run.say('CONTROL', 'Perihelion... this is Control. Your last transmission was forty-one years ago.', 6.0);
  await run.say(C1, 'Forty-one... Control, we have only been gone a few days.', 4.2);
  await run.say('CONTROL', 'It is Amara. I never closed the channel. Welcome home.', 4.6);
  // the clicking
  let kT = 0, nextClick = 0.5;
  run.on((dt) => { kT += dt; nextClick -= dt; if (nextClick < 0) { run.sfx('click', { volume: 0.4 + Math.min(0.5, kT * 0.05), pitch: 0.8 + Math.random() * 0.5 }); nextClick = Math.max(0.05, 0.6 - kT * 0.08) * (0.5 + Math.random()); } });
  run.sfx('static', { volume: 0.6 }); run.glitch(0.25, 0.5);
  await run.wait(2.0);
  run.line('CONTROL', 'Perihelion, what is that noise on your—', 2.6);
  await run.wait(2.2); run.sfx('static', { volume: 0.9 }); run.glitch(0.5, 0.6);
  await run.wait(1.2);
  await run.say('HALE', '...I am detecting an additional life sign aboard.', 4.2, false);
  run.sfx('stinger', { volume: 0.9 });
  run.overlay.veil('#000', 1, 0.05);
  try { ctx.audio?.ambience?.('silence'); } catch (e) { /* ignore */ }
  await run.wait(1.6);
  try { ctx.ui?.chapterCard?.(CONFIG.title || 'STARLESS', 'TO BE CONTINUED'); } catch (e) { /* ignore */ }
  if (!ctx.ui?.chapterCard) run.overlay.text((CONFIG.title || 'STARLESS') + '\n\nTO BE CONTINUED', 'serif');
  await run.wait(7.6);
}

// ============================================================ v2 helpers
function crewColor(ctx, callsign) {
  try { for (const p of ctx.players?.values?.() || []) if (p?.callsign === callsign && p.color != null) return new THREE.Color(p.color).getHex(); } catch (e) { /* ignore */ }
  const i = (CONFIG.callsigns || []).indexOf(callsign);
  return (CONFIG.colors || [])[i] ?? 0x4fd1ff;
}
// on-intervals [[start,end]...] for a morse string ('.', '-', ' ' = letter gap)
function morse(code, unit) {
  const on = []; let t = 0;
  for (const ch of code) { if (ch === ' ') { t += unit * 2; continue; } const d = ch === '-' ? unit * 3 : unit; on.push([t, t + d]); t += d + unit; }
  return { on, total: t };
}
function openCut(run) {
  const { ctx } = run;
  try { ctx.ui?.fade?.(false, 0.01); } catch (e) { /* ignore */ }
  run.overlay.veil('#000', 1, 0.001);
  try { ctx.ui?.letterbox?.(true); } catch (e) { /* ignore */ }
  try { ctx.audio?.ambience?.('cutscene'); } catch (e) { /* ignore */ }
}
function wetSounds(run, secs) { // squelches, drips and a slow wet breath in the dark
  let k = 0, next = 0.2;
  const off = run.on((dt) => { k += dt; next -= dt; if (k > secs) { off(); return; }
    if (next < 0) { const r = Math.random(); run.sfx(r < 0.45 ? 'drip' : r < 0.75 ? 'growl' : 'creak', { volume: 0.25 + Math.random() * 0.35, pitch: 0.35 + Math.random() * 0.4 }); next = 0.35 + Math.random() * 0.9; } });
  return off;
}

// ============================================================ T_HIVE — the Harvester swallows the Ark (after II)
async function tHive(run) {
  const { ctx, root, camera } = run;
  const [C1, C2] = crew(ctx);
  run.space(30000);
  const ext = new THREE.Group(); root.add(ext);
  const stars = makeStars({ patchDir: PATCH, count: 6000, dark: 0 }); stars.mat.uniforms.uOpacity.value = 0.75; ext.add(stars.points);
  ext.add(new THREE.AmbientLight(0x1a2430, 1.3));
  const key = new THREE.DirectionalLight(0xbfe0ff, 1.6); key.position.set(-0.6, 0.5, 0.7); ext.add(key);
  const cyan = new THREE.DirectionalLight(0x58f4ff, 0); cyan.position.set(0, 0.3, -1); ext.add(cyan);
  const ark = makeArk(); ark.group.scale.setScalar(0.14); ext.add(ark.group);
  const harv = makeHarvester(); harv.group.position.set(0, -10, -720); ext.add(harv.group); harv.group.lookAt(0, -10, 0);
  harv.setMaw(0); harv.setVeins(0); harv.setUnfold(0.1);
  const A = ark.group.position, look = new THREE.Vector3(), head = new THREE.Vector3(0, -10, -330);
  let phase = 0, pT = 0, zB0 = 0, arkLight = 0.8, flick = 0.6, veins = 0, mawT = 0, mawGoal = 0, unfold = 0.1;
  run.on((dt, t) => {
    pT += dt; harv.update(dt); stars.update(camera, t);
    if (phase === 0) A.z = -1.2 * pT;
    else if (phase === 1) A.z = zB0 + (-170 - zB0) * smooth(pT / 10);
    else if (phase === 2) A.z = -170 - 260 * smooth(pT / 6.5);
    ark.group.rotation.z = Math.sin(t * 0.3) * 0.05 + (phase > 0 ? Math.sin(t * 7) * 0.012 : 0);
    ark.setLights(arkLight * (Math.random() < flick * 0.25 ? 0.15 : 1));
    mawT += (mawGoal - mawT) * Math.min(1, dt * 0.9); harv.setMaw(mawT);
    harv.setVeins(veins * (0.8 + 0.2 * Math.sin(t * 5))); cyan.intensity = veins * 1.6;
    harv.setUnfold(unfold);
  });
  openCut(run);
  await run.wait(0.8);
  await run.type('WARP EXIT · COORDINATES UNKNOWN', 20);
  await run.wait(1.0);
  run.overlay.hideText(0.8);
  // Shot A — the Ark adrift, lights failing; the hull groans
  run.fov(50);
  run.shot((lt) => { camera.position.set(A.x - 95 + lt * 0.8, A.y + 22, A.z + 64 - lt * 0.5); look.copy(A); look.z -= 12; camera.lookAt(look); });
  run.overlay.veil('#000', 0, 2.0);
  const hum = run.loop('engine_hum', { volume: 0.25 });
  await run.wait(1.4);
  await run.say('HALE', 'Warp drive offline. The Ark is adrift.', 3.2);
  run.sfx('metal_groan', { volume: 1, pitch: 0.7 }); run.shake(0.3, 2.2); flick = 1.6;
  await run.say(C1, 'What was that?', 2.0);
  run.sfx('metal_groan', { volume: 0.9, pitch: 0.55 }); run.shake(0.2, 2);
  await run.say('HALE', 'Hull stress rising. Something has hold of us. From behind.', 4.0);
  // Shot B — reveal: the veins ignite, the maw opens
  zB0 = A.z; phase = 1; pT = 0;
  run.fov(56);
  run.shot((lt) => { camera.position.set(A.x + 70 - lt * 1.5, A.y + 55 - lt * 0.8, A.z + 205 - lt * 3); look.copy(A).lerp(head, 0.72); camera.lookAt(look); });
  await run.wait(0.7);
  veins = 1.2; run.strobe({ duration: 1.0, hz: 8, color: 0x58f4ff, intensity: 0.5 });
  run.sfx('stinger', { volume: 1 }); run.sfx('growl', { volume: 1, pitch: 0.35 }); run.shake(0.5, 1.6); run.glitch(0.4, 0.5);
  hum?.stop?.(0.5); arkLight = 0.35;
  await run.wait(0.8);
  mawGoal = 1; unfold = 0.55; veins = 0.9;
  await run.say(C2, 'It followed us. Through the jump. It followed us!', 3.4);
  run.sfx('metal_groan', { volume: 1, pitch: 0.45 }); run.shake(0.35, 3);
  await run.say('HALE', 'The Harvester. Its mouth is open. We cannot break free.', 3.8);
  // Shot C — wide: the Ark goes in, the petals close behind it
  phase = 2; pT = 0;
  run.fov(46);
  run.shot((lt) => { camera.position.set(-480 + lt * 6, 120 - lt * 2, -150 - lt * 3); look.set(0, -10, -330 - lt * 4); camera.lookAt(look); });
  run.sfx('static', { volume: 0.4 }); run.shake(0.5, 6.5);
  run.line('HALE', 'Contact with the inner wall in five seconds.', 3.2);
  await run.wait(4.0);
  mawGoal = 0; run.sfx('explosion', { volume: 0.5, pitch: 0.5 }); run.sfx('metal_groan', { volume: 1, pitch: 0.4 }); run.shake(0.9, 2.5); veins = 0.5;
  await run.wait(2.2);
  // darkness, wet sounds
  run.overlay.veil('#000', 1, 0.5);
  try { ctx.audio?.ambience?.('silence'); } catch (e) { /* ignore */ }
  await run.wait(0.6);
  ext.visible = false; run.shot(null);
  const breath = run.loop('creature_breath', { volume: 0.4 });
  wetSounds(run, 12);
  await run.wait(1.4);
  run.glitch(0.6, 0.8); run.sfx('static', { volume: 0.4 });
  await run.say('HALE', 'We have been... in— ingested.', 3.4, false);
  // a dim glimpse of the gullet
  const tun = makeFleshTunnel({ radius: 7, base: 0x2e1a13, vein: 0x3cf0ff, fog: 0.035, scale: 0.2 }); root.add(tun.mesh);
  let off = 0;
  run.on((dt, t) => { off -= dt * 3; tun.update(t, off); tun.mat.uniforms.uPulse.value = 0.25 + 0.25 * Math.sin(t * 1.3); });
  run.fov(62);
  run.shot((lt) => { camera.position.set(Math.sin(lt * 0.7) * 0.6, Math.sin(lt * 0.5) * 0.4, 60); camera.lookAt(Math.sin(lt * 0.3) * 2, 0, -100); });
  run.overlay.veil('#000', 0.3, 2.5);
  run.sfx('heartbeat', { volume: 0.6, pitch: 0.6 });
  await run.say(C1, 'Lights. Somebody get a light on.', 2.8, false);
  let ck = 0; const skitter = run.on((dt) => { ck -= dt; if (ck < 0) { run.sfx('click', { volume: 0.5, pitch: 0.8 + Math.random() * 0.6 }); ck = 0.08 + Math.random() * 0.25; } });
  await run.wait(1.6);
  run.overlay.veil('#000', 0.05, 0.15); tun.mat.uniforms.uVein.value.set(0x9ff8ff);
  await run.wait(0.2);
  run.scare('lunge', { style: 'brood' }); run.sfx('screech', { volume: 0.9 }); skitter();
  await run.wait(0.45);
  run.overlay.veil('#000', 1, 0.05); breath?.stop?.(0.2);
  await run.wait(1.6);
}

// ============================================================ T_STATION — expelled, the Maw, TETHYS (after III)
async function tStation(run) {
  const { ctx, root, camera } = run;
  const [C1, C2] = crew(ctx);
  run.space(30000);
  const stars = makeStars({ patchDir: PATCH, count: 7000, dark: 0 }); root.add(stars.points);
  root.add(new THREE.AmbientLight(0x161b24, 0.8));
  const BH = new THREE.Vector3(2750, -140, -880);
  const bhL = new THREE.DirectionalLight(0xffb070, 1.8); bhL.position.copy(BH).normalize(); root.add(bhL);
  const rim = new THREE.DirectionalLight(0x6fd8ff, 0.5); rim.position.set(-1, 0.4, 0.3); root.add(rim);
  const harv = makeHarvester(); root.add(harv.group); harv.setUnfold(0.12);
  const bh = makeBlackHole(260); bh.group.position.copy(BH); bh.tilt.rotation.set(0.1, 0, 0.12); root.add(bh.group);
  const P0 = new THREE.Vector3(106, 4, -40), D = BH.clone().sub(P0).normalize();
  const UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3().crossVectors(D, UP).normalize();
  const station = makeRingStation(); station.group.position.copy(P0).addScaledVector(D, 1150).add(new THREE.Vector3(0, 45, 40)); root.add(station.group);
  station.group.lookAt(P0); station.group.rotateY(0.55); station.group.rotateX(0.2);
  const pod = makeEscapePod(); pod.group.position.copy(P0); root.add(pod.group);
  const SN = 260, sPos = new Float32Array(SN * 3), sVel = new Float32Array(SN * 3), v = new THREE.Vector3();
  const S0 = P0.clone().addScaledVector(D, 24);
  for (let i = 0; i < SN; i++) { sPos[i * 3] = S0.x; sPos[i * 3 + 1] = S0.y; sPos[i * 3 + 2] = S0.z; v.copy(D).add(new THREE.Vector3().randomDirection().multiplyScalar(0.7)).normalize().multiplyScalar(8 + Math.random() * 30); sVel[i * 3] = v.x; sVel[i * 3 + 1] = v.y; sVel[i * 3 + 2] = v.z; }
  const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const spray = new THREE.Points(sGeo, new THREE.PointsMaterial({ map: glowTexture(), size: 2.4, color: 0x6ff0d8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  spray.frustumCulled = false; root.add(spray);
  let podV = 0, sprayT = -1;
  const PP = pod.group.position, look = new THREE.Vector3();
  run.on((dt, t) => {
    harv.update(dt); bh.update(camera, t); station.update(dt); pod.update(dt); stars.update(camera, t);
    harv.setVeins(0.75 + 0.3 * Math.sin(t * 1.7));
    if (podV > 0) { PP.addScaledVector(D, podV * dt); pod.group.rotation.x += dt * 0.9; pod.group.rotation.y += dt * 0.4; pod.group.rotation.z += dt * 0.25; }
    if (sprayT < 0 && podV > 0 && PP.distanceTo(P0) > 22) { sprayT = 0; run.sfx('explosion', { volume: 0.4, pitch: 0.6 }); run.sfx('growl', { volume: 0.8, pitch: 0.4 }); run.shake(0.45, 1.2); }
    if (sprayT >= 0) {
      sprayT += dt;
      for (let i = 0; i < SN * 3; i++) { sPos[i] += sVel[i] * dt; sVel[i] *= 0.995; }
      sGeo.attributes.position.needsUpdate = true; spray.material.opacity = Math.max(0, 0.9 - sprayT * 0.2);
    }
  });
  openCut(run);
  // Shot 1 — the flank of the Harvester; the pod is spat out
  run.fov(52);
  run.shot((lt) => { camera.position.set(P0.x + 46 + lt * 0.9, P0.y + 13 - lt * 0.3, P0.z + 42 - lt * 0.5); look.copy(P0).addScaledVector(D, Math.min(52, Math.max(18, PP.distanceTo(P0) * 0.7))); camera.lookAt(look); });
  run.overlay.veil('#000', 0, 2.0);
  const wet = wetSounds(run, 4);
  await run.wait(0.8);
  await run.say('HALE', 'Pod sealed. Venting through the outer membrane.', 3.4);
  wet();
  podV = 16;
  await run.wait(1.9);
  await run.say(C1, 'We are out! We are out of that thing!', 2.8);
  await run.wait(0.5);
  // Shot 2 — chase the tumbling pod toward the black hole
  run.fov(55);
  run.shot((lt) => { camera.position.copy(PP).addScaledVector(D, -26 - lt * 0.3).addScaledVector(UP, 7).addScaledVector(SIDE, 6); look.copy(PP).addScaledVector(D, 700).addScaledVector(UP, 25 - lt * 1.5); camera.lookAt(look); });
  try { ctx.audio?.ambience?.('silence'); } catch (e) { /* ignore */ }
  const drone = run.loop('wind', { volume: 0.25 });
  await run.wait(1.0);
  await run.say('HALE', 'Massive gravitational lensing ahead. That is a black hole.', 4.0);
  await run.say(C2, 'It is eating the light...', 2.8);
  await run.say('HALE', 'Time dilation is severe this deep in its well. One hour here... seven years outside.', 5.6);
  // Shot 3 — telephoto: TETHYS in the glow
  run.fov(24);
  run.shot((lt) => { camera.position.copy(PP).addScaledVector(UP, 4).addScaledVector(D, -10).addScaledVector(SIDE, 8); look.copy(station.group.position); look.y += Math.sin(lt * 0.6) * 2; camera.lookAt(look); });
  await run.wait(0.6);
  run.sfx('static', { volume: 0.6 }); run.glitch(0.3, 0.4);
  await run.wait(0.6);
  await run.say('KESTREL LOG', 'Tethys Station, Kestrel expedition. Day... I stopped counting. If you board, never take your eyes off them.', 6.8);
  run.sfx('static', { volume: 0.7 }); run.glitch(0.5, 0.3);
  await run.say('HALE', 'That log is dated 2064. It has been repeating ever since.', 4.0);
  station.setEmergency(1); run.sfx('alarm', { volume: 0.7 }); run.strobe({ duration: 1.2, hz: 6, color: 0xff2a1a, intensity: 0.5 });
  await run.wait(1.0);
  await run.say(C1, '...The station just woke up.', 2.6);
  await run.wait(0.4);
  run.scare('lunge', { style: 'husk' });
  await run.wait(0.5);
  run.overlay.veil('#000', 1, 0.05); drone?.stop?.(0.3);
  await run.wait(1.0);
  await run.type('TETHYS STATION · ORBITING THE MAW', 24);
  await run.wait(1.2);
  run.overlay.hideText(0.6);
  await run.wait(0.6);
}

// ============================================================ T_MIRROR — out of the wormhole: the Perihelion, intact (after V)
async function tMirror(run) {
  const { ctx, root, scene, camera } = run;
  const crewList = crew(ctx); const [C1, C2] = crewList;
  run.space(20000);
  const tunnel = makeWarpTunnel(); tunnel.mesh.position.z = -320; tunnel.mat.uniforms.uColor.value.set(0x9a6bff); root.add(tunnel.mesh);
  let wT = 0;
  const wf = run.on((dt) => { wT += dt; tunnel.update(wT); tunnel.mat.uniforms.uSpeed.value = Math.max(1, 5 - wT); camera.up.set(Math.sin(wT * 0.4), Math.cos(wT * 0.4), 0); });
  openCut(run);
  run.fov(80);
  run.shot((lt) => { camera.position.set(Math.sin(lt * 3) * 0.3, Math.cos(lt * 2.3) * 0.3, 0); camera.lookAt(0, 0, -100); });
  run.overlay.veil('#000', 0, 0.5);
  run.sfx('warp', { volume: 1 }); run.shake(0.4, 3.5); run.glitch(0.5, 0.6);
  run.line('HALE', 'Wormhole transit. Brace.', 2.4);
  await run.wait(2.8);
  run.overlay.veil('#ffffff', 1, run.rf ? 1.2 : 0.5);
  await run.wait(run.rf ? 1.3 : 0.6);
  wf(); camera.up.set(0, 1, 0); root.remove(tunnel.mesh); tunnel.mesh.geometry.dispose(); tunnel.mat.dispose();
  try { ctx.audio?.ambience?.('silence'); } catch (e) { /* ignore */ }
  // the void beyond
  scene.background = new THREE.Color(0x05020a);
  const neb = makeNebula({ colorA: 0x2a1048, colorB: 0x100828, colorC: 0x301050, intensity: 0.5, voidDir: new THREE.Vector3(0, -0.01, -1), voidAngle: 0.22 }); root.add(neb.mesh);
  const stars = makeStars({ patchDir: PATCH, count: 4000, dark: 0 }); stars.mat.uniforms.uOpacity.value = 0.45; root.add(stars.points);
  const dust = makeDust({ count: 220, color: 0xa07cff, opacity: 0.4 }); root.add(dust.points);
  root.add(new THREE.AmbientLight(0x1a1428, 0.9));
  const key = new THREE.DirectionalLight(0xd8e4ff, 1.3); key.position.set(1, 0.6, 0.5); root.add(key);
  const rimL = new THREE.DirectionalLight(0xa07cff, 0.9); rimL.position.set(-0.6, 0.2, -1); root.add(rimL);
  const ship = makePerihelion(); ship.group.position.set(0, -6, -320); ship.group.rotation.y = 0.9; root.add(ship.group); ship.setPower(1);
  const astro = makeAstronaut(crewColor(ctx, C1)); astro.group.position.set(3.4, 0.6, -30.5); astro.group.rotation.set(0.1, -Math.PI / 2, 0.15); ship.group.add(astro.group);
  const look = new THREE.Vector3();
  let turn = 0;
  run.on((dt, t) => {
    ship.update(dt); neb.update(camera); stars.update(camera, t); dust.update(camera, t);
    astro.arms[0].rotation.z = -0.2 + Math.sin(t * 0.5) * 0.08; astro.arms[1].rotation.z = 0.2 - Math.sin(t * 0.6) * 0.08;
    // the head turns first, much too far (looking back over its shoulder), then the body comes around under it
    const hT = smooth(Math.min(1, turn / 0.45)), bT = smooth((turn - 0.45) / 0.55);
    astro.group.rotation.y = -Math.PI / 2 + bT * Math.PI;
    astro.head.rotation.y = 2.9 * hT * (1 - bT);
  });
  // Shot B — something ahead, running lights
  run.fov(34);
  run.shot((lt) => { camera.position.set(lt * 0.4, 0, -lt * 5); look.set(0, -6, -320); camera.lookAt(look); });
  run.overlay.veil('#ffffff', 0, 3.0);
  await run.wait(2.6);
  await run.say('HALE', 'We are through. Hull intact. I do not recognise these stars.', 4.0);
  await run.say(C1, 'Hale. Contact, dead ahead. Running lights.', 3.2);
  // Shot C — approach
  run.fov(50);
  run.shot((lt) => { ship.group.localToWorld(camera.position.set(-36 + lt * 0.9, 11 - lt * 0.25, 4 - lt * 1.2)); ship.group.localToWorld(look.set(0, 0, -8 - lt * 1.0)); camera.lookAt(look); });
  const hum = run.loop('engine_hum', { volume: 0.3 });
  await run.wait(1.2);
  await run.say(C1, "That's... our ship.", 2.8, false);
  await run.say(C2, "That's impossible. We watched it break apart.", 3.4);
  await run.say('HALE', `Transponder confirms. ICV Perihelion. Crew aboard: ${crewList.slice(0, 4).join(', ')}.`, 5.0);
  // Shot D — someone on the hull
  run.fov(46);
  const aw = new THREE.Vector3();
  run.shot((lt) => {
    astro.group.getWorldPosition(aw);
    ship.group.localToWorld(camera.position.set(10.5 - lt * 0.25, 2.6, -26 - lt * 0.1));
    look.copy(aw); look.y += 1.2; camera.lookAt(look);
  });
  await run.wait(0.8);
  await run.say(C1, "There's someone out on the hull.", 2.8);
  run.sfx('whisper', { volume: 0.6 });
  await run.say(C2, `${C1}... that suit has your colors.`, 3.2);
  let tT = 0; const turner = run.on((dt) => { tT += dt; turn = Math.min(1, tT / 3.2); });
  run.sfx('creak', { volume: 0.6, pitch: 0.7 });
  await run.wait(3.6);
  turner(); turn = 1;
  await run.wait(0.7);
  // the snap: it is suddenly right at the camera
  const sp = new THREE.Vector3(), dir = new THREE.Vector3();
  camera.getWorldDirection(dir); sp.copy(camera.position).addScaledVector(dir, 1.25); sp.y -= 1.6;
  ship.group.worldToLocal(sp); astro.group.position.copy(sp);
  astro.group.rotation.set(0, Math.PI / 2, 0); astro.head.rotation.set(0, 0, 0); // turn === 1 keeps it facing +X (the camera side)
  run.shot(null);
  run.scare('face'); run.strobe({ duration: 0.5, hz: 10, color: 0xffffff, intensity: 0.6 }); run.sfx('screech', { volume: 1 });
  await run.wait(0.35);
  run.overlay.veil('#000', 1, 0.05); hum?.stop?.(0.1);
  await run.wait(1.2);
  run.glitch(0.6, 1.2); run.sfx('static', { volume: 0.5 });
  await run.say('HALE', 'W e l c o m e   h o m e ,   c r e w .', 3.2, false);
  await run.wait(1.0);
}

// ============================================================ T_HOME — Earth, a town at night, a light blinking HELP (after VI)
async function tHome(run) {
  const { ctx, root, scene, camera } = run;
  const [C1, C2] = crew(ctx);
  run.space(30000);
  // orbit set
  const orbit = new THREE.Group(); root.add(orbit);
  const stars = makeStars({ patchDir: PATCH, count: 6000, dark: 0 }); stars.mat.uniforms.uOpacity.value = 0.7; orbit.add(stars.points);
  const earth = makeEarth(1000); earth.group.position.set(0, -600, -2550); earth.sun.set(0.9, 0.2, -0.4).normalize(); orbit.add(earth.group);
  const cockpit = makeCockpit(); orbit.add(cockpit.group); cockpit.setPower(1);
  orbit.add(new THREE.AmbientLight(0x2a3440, 1.0));
  // town set
  const townSet = new THREE.Group(); townSet.visible = false; root.add(townSet);
  const town = makeTown(); townSet.add(town.group);
  const sky = makeFleshSky(); townSet.add(sky.mesh);
  townSet.add(new THREE.HemisphereLight(0x3a4a66, 0x0a0c08, 0.55));
  const moon = new THREE.DirectionalLight(0x9fb4dc, 0.6); moon.position.set(-0.5, 0.42, -0.6); townSet.add(moon);
  const puff = glowTexture('rgba(255,255,255,0.9)', 'rgba(255,255,255,0.35)');
  for (const [y, c] of [[260, 0x2a3444], [330, 0x313c4c], [400, 0x384456]]) townSet.add(makeCloudLayer({ y, map: puff, color: c, opacity: 0.5, spread: 1700, size: 150 }));
  const hollow = makeHollowFigure(); hollow.group.visible = false; townSet.add(hollow.group);
  const fogC = new THREE.Color(0x0b1018);
  const mt = morse('.... . .-.. .--.', 0.2);
  let mState = 'steady', mT = 0;
  run.on((dt, t) => {
    stars.update(camera, t); earth.update(t); cockpit.update(dt); town.update(dt); sky.update(camera, t, 0);
    mT += dt; let m = 1;
    if (mState === 'flicker') m = Math.random() < 0.35 ? 0.08 : 1;
    else if (mState === 'morse') { m = 0.03; for (const [a, b] of mt.on) if (mT >= a && mT < b) { m = 1; break; } }
    else if (mState === 'off') m = 0;
    town.setMorse(m);
  });
  openCut(run);
  // Shot A — cockpit, Earth in the viewport
  run.fov(62);
  run.shot((lt) => { camera.position.set(Math.sin(lt * 0.4) * 0.03, 0.3, 1.2); camera.lookAt(0.05 * Math.sin(lt * 0.2), 0.08, -10); });
  run.overlay.veil('#000', 0, 2.5);
  const hum = run.loop('engine_hum', { volume: 0.25 });
  await run.wait(1.6);
  await run.say('HALE', 'Earth orbit. Beginning descent.', 2.8);
  await run.say(C1, "Control, this is Perihelion. We're coming home. Do you read?", 4.0);
  run.sfx('static', { volume: 0.35 });
  await run.wait(1.8);
  // Shot B — down through the clouds
  orbit.visible = false; townSet.visible = true; hum?.stop?.(0.5);
  scene.background = fogC.clone(); scene.fog = new THREE.FogExp2(fogC.clone(), 0.0032);
  run.fov(58);
  const c0 = new THREE.Vector3(-420, 560, 420), c1 = new THREE.Vector3(-150, 95, 140), look = new THREE.Vector3();
  run.shot((lt) => { camera.position.copy(c0).lerp(c1, smooth(lt / 9.5)); look.set(40, 0, -20); camera.lookAt(look); });
  run.overlay.veil('#ff6a20', 0.32, 0.05);
  run.sfx('rocket_launch', { volume: 0.45, pitch: 0.6 }); run.shake(0.5, 3);
  const wind = run.loop('wind', { volume: 0.45 });
  await run.wait(0.2);
  run.overlay.veil('#ff6a20', 0, 2.6);
  await run.say('HALE', 'Entry interface. Hull temperature nominal.', 3.0);
  await run.say(C1, "Control, we're through the clouds. Do you read?", 3.2);
  await run.wait(0.8);
  await run.say('HALE', 'No response. No air traffic. No satellites. Nothing.', 3.6);
  // Shot C — gliding over the town
  run.fov(55);
  run.shot((lt) => { camera.position.set(-130 + lt * 16, 70 - lt * 2.6, 44 - lt * 1.2); look.set(camera.position.x + 120, 0, -6); camera.lookAt(look); });
  wind?.setVolume?.(0.25);
  await run.wait(0.8);
  await run.say(C2, 'There. A town... the streetlights are on.', 3.2);
  run.sfx('beep', { volume: 0.12, pitch: 1.4 }); await run.wait(0.35); run.sfx('beep', { volume: 0.12, pitch: 1.4 });
  await run.say(C1, 'So where is everybody?', 2.6);
  run.sfx('beep', { volume: 0.12, pitch: 1.4 }); await run.wait(0.35); run.sfx('beep', { volume: 0.12, pitch: 1.4 });
  await run.wait(1.4);
  // Shot D — street level under the one lamp that blinks
  const mg = town.morseGround;
  run.fov(55);
  run.shot((lt) => { camera.position.set(mg.x - 9 + lt * 0.12, 1.65, mg.z + 11 - lt * 0.15); look.set(mg.x, 3.2, mg.z); camera.lookAt(look); });
  mState = 'flicker'; run.sfx('static', { volume: 0.2 });
  await run.wait(1.4);
  mState = 'morse'; mT = 0;
  run.line(C2, "That streetlight... it's blinking. In a pattern.", 3.4);
  await run.wait(mt.total - 4.2);
  run.line('HALE', 'Morse. H... E... L... P.', 4.0);
  await run.wait(4.4);
  mState = 'off'; run.sfx('whisper', { volume: 0.7 });
  await run.wait(1.6);
  hollow.group.position.set(mg.x + 0.6, 0, mg.z + 1.4);
  hollow.group.rotation.y = Math.atan2(camera.position.x - hollow.group.position.x, camera.position.z - hollow.group.position.z);
  hollow.group.visible = true; mState = 'steady'; run.sfx('static', { volume: 0.3 });
  await run.wait(0.6);
  run.scare('lunge', { style: 'hollow' }); run.strobe({ duration: 0.8, hz: 8, color: 0xffb060, intensity: 0.6 }); run.sfx('screech', { volume: 1 });
  await run.wait(0.4);
  run.overlay.veil('#000', 1, 0.05); wind?.stop?.(0.2);
  try { ctx.audio?.ambience?.('silence'); } catch (e) { /* ignore */ }
  await run.wait(1.6);
}

// ============================================================ T_HEART — the sky tears open; it was never Earth (after VII)
async function tHeart(run) {
  const { ctx, root, scene, camera } = run;
  const [C1, C2] = crew(ctx);
  run.space(30000);
  const townSet = new THREE.Group(); root.add(townSet);
  const town = makeTown(); townSet.add(town.group);
  const sky = makeFleshSky(); townSet.add(sky.mesh);
  townSet.add(new THREE.HemisphereLight(0x3a4a66, 0x0a0c08, 0.55));
  const moonL = new THREE.DirectionalLight(0x9fb4dc, 0.6); moonL.position.set(-0.5, 0.42, -0.6); townSet.add(moonL);
  const redL = new THREE.DirectionalLight(0xff2a18, 0); townSet.add(redL);
  const fogC = new THREE.Color(0x0b1018);
  scene.background = fogC.clone(); scene.fog = new THREE.FogExp2(fogC.clone(), 0.0028);
  const tb = town.towerBase;
  const camA = tb.clone().add(new THREE.Vector3(-60, -4.7, 75)), tearAt = tb.clone().add(new THREE.Vector3(40, 170, -170));
  const C = tearAt.clone().sub(camA).normalize(), Ax = new THREE.Vector3().crossVectors(C, new THREE.Vector3(0, 1, 0)).normalize().add(new THREE.Vector3(0, 0.25, 0));
  sky.aim(C, Ax); redL.position.copy(C);
  let tear = 0, tearGoal = 0, beatOn = false, pulse = 0;
  const heartbeat = { ph: 0, rate: 0.8 };
  const beatShape = (ph) => Math.exp(-Math.pow((ph - 0.04) / 0.05, 2)) + 0.65 * Math.exp(-Math.pow((ph - 0.24) / 0.05, 2));
  run.on((dt, t) => {
    town.update(dt);
    tear += (tearGoal - tear) * Math.min(1, dt * 1.6); sky.setTear(tear);
    if (beatOn) { const prev = heartbeat.ph; heartbeat.ph = (heartbeat.ph + dt * heartbeat.rate) % 1; if (heartbeat.ph < prev) { run.sfx('heartbeat', { volume: 1, pitch: 0.5 }); run.shake(0.18, 0.4); } pulse = beatShape(heartbeat.ph); }
    sky.update(camera, t, pulse); redL.intensity = tear * (0.4 + 1.2 * pulse);
  });
  openCut(run);
  // Shot A — the radio tower on the hill
  run.fov(58);
  const look = new THREE.Vector3(), lookA = tb.clone().add(new THREE.Vector3(0, 50, 0));
  let tilt = 0;
  run.shot((lt) => { camera.position.copy(camA).add(look.set(lt * 0.15, 0, -lt * 0.1)); look.copy(lookA).lerp(tearAt, smooth(tilt)); camera.lookAt(look); });
  const tilter = run.on((dt) => { if (tearGoal > 0) tilt = Math.min(1, tilt + dt * 0.3); });
  run.overlay.veil('#000', 0, 2.0);
  const wind = run.loop('wind', { volume: 0.35 });
  await run.wait(1.4);
  run.sfx('beep', { volume: 0.5 });
  await run.say('HALE', 'Antenna aligned. Transmitting on every band.', 3.4);
  run.sfx('static', { volume: 0.35 });
  await run.say(C1, "Control, this is Perihelion. We're home. Please... anyone.", 4.2);
  await run.wait(1.6);
  run.sfx('thunder', { volume: 0.9, pitch: 0.5 }); run.glitch(0.4, 0.5); run.shake(0.3, 1.5);
  tearGoal = 0.14; run.sfx('growl', { volume: 0.8, pitch: 0.3 });
  await run.say(C2, 'What is that? In the sky—', 2.4);
  tearGoal = 1; beatOn = true;
  run.strobe({ duration: 1.6, hz: 7, color: 0xff2a18, intensity: 0.6 });
  run.sfx('stinger', { volume: 1 }); run.sfx('screech', { volume: 0.9, pitch: 0.5 }); run.shake(0.9, 2.6); run.glitch(0.6, 0.8);
  await run.wait(1.4);
  await run.say(C1, 'The sky is tearing open!', 2.6);
  await run.wait(1.4);
  tilter();
  // Shot B — falling
  run.overlay.veil('#000', 1, 0.12);
  await run.wait(0.15);
  townSet.visible = false; wind?.stop?.(0.2);
  scene.background = new THREE.Color(0x000000); scene.fog = null;
  const tun = makeFleshTunnel({ radius: 10, base: 0x3a0808, vein: 0xff3020, fog: 0.02, scale: 0.14 }); root.add(tun.mesh);
  heartbeat.rate = 1.6;
  let off = 0, roll = 0;
  const fall = run.on((dt, t) => { off -= dt * (40 + roll * 6); roll += dt; tun.update(t, off); tun.mat.uniforms.uPulse.value = pulse; });
  run.fov(78);
  run.shot((lt) => { const a = lt * 1.3; camera.up.set(Math.sin(a), Math.cos(a), 0); camera.position.set(Math.sin(lt * 2.1) * 1.2, Math.cos(lt * 1.7) * 1.2, 40); camera.lookAt(Math.sin(lt) * 3, Math.cos(lt * 0.8) * 3, -100); });
  run.overlay.veil('#000', 0, 0.3);
  run.shake(0.6, 6.5); run.sfx('warp', { volume: 0.5, pitch: 0.5 });
  await run.say(C2, 'We are falling—!', 2.0, false);
  run.glitch(0.7, 0.6);
  await run.say('HALE', 'Altitude— there is no altitude— there is no—', 3.4);
  run.overlay.veil('#000', 1, 0.5);
  await run.wait(0.6);
  fall(); camera.up.set(0, 1, 0); tun.mesh.visible = false;
  // Shot C — the heart
  const cav = makeFleshCavern(1500); root.add(cav.mesh);
  const heart = makeHeart(95); heart.group.position.set(0, -40, 0); heart.group.rotation.set(0.15, 0.4, 0.35); root.add(heart.group);
  const glowS = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,80,50,1)', 'rgba(255,30,20,0.35)'), color: 0xff3020, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.4 }));
  glowS.position.set(0, -20, -160); glowS.scale.setScalar(1100); root.add(glowS);
  const motes = makeDust({ count: 260, color: 0xff6a50, opacity: 0.45, box: 160 }); root.add(motes.points);
  beatOn = false; heart.rate = 0.7;
  run.on((dt, t) => {
    if (heart.update(dt, t)) { run.sfx('heartbeat', { volume: 1, pitch: 0.42 }); run.shake(0.22 + 0.1 * heart.rate, 0.45); }
    cav.update(t, heart.pulse * 0.8); glowS.material.opacity = 0.25 + 0.35 * Math.min(1, heart.pulse); motes.update(camera, t);
  });
  run.fov(50);
  run.shot((lt) => { camera.position.set(60 - lt * 2, 20 + lt * 0.5, 590 - lt * 10); look.set(0, -10 + lt * 0.8, 0); camera.lookAt(look); });
  run.overlay.veil('#000', 0, 3.0);
  await run.wait(3.2);
  await run.say('HALE', 'It was never Earth.', 3.2, false);
  await run.wait(0.8);
  await run.say('HALE', 'We are inside it.', 2.8, false);
  await run.wait(0.6);
  run.sfx('whisper', { volume: 0.7 });
  await run.say('HALE', 'We have always been inside it.', 4.2, false);
  heart.convulse(1.5); heart.rate = 2.2;
  run.strobe({ duration: 1.4, hz: 9, color: 0xff1810, intensity: 0.65 }); run.shake(1.0, 1.6); run.sfx('screech', { volume: 1, pitch: 0.4 }); run.sfx('growl', { volume: 1, pitch: 0.3 });
  await run.wait(1.3);
  run.scare('face');
  await run.wait(0.3);
  run.overlay.veil('#000', 1, 0.05);
  try { ctx.audio?.ambience?.('silence'); } catch (e) { /* ignore */ }
  await run.wait(2.0);
}

const TIMELINES = { intro, l1_end: l1End, l2_end: l2End, ending, t_hive: tHive, t_station: tStation, t_mirror: tMirror, t_home: tHome, t_heart: tHeart };

export function playCutscene(name, ctx) {
  const tl = TIMELINES[name];
  // Never let two runs fight over the scene/camera: end a stale one first.
  if (activeRun) { try { activeRun.finish(); } catch (e) { /* ignore */ } activeRun = null; }
  if (!tl) { console.warn('[cutscene] unknown cutscene', name); ctx.cinematic = false; return { promise: Promise.resolve(), skip() {} }; }
  let run;
  try { run = createRun(ctx, name); } catch (e) {
    console.warn('[cutscene] setup failed', e); ctx.cinematic = false;
    return { promise: Promise.resolve(), skip() {} };
  }
  activeRun = run;
  (async () => {
    try { if (tl) await tl(run); } catch (e) { if (e !== CANCEL) console.warn('[cutscene]', name, e); }
    finally { run.finish(); }
  })();
  return {
    promise: run.promise,
    skip() {
      if (run.done) return;
      try { ctx.ui?.subtitle?.('', '', 0); } catch (e) { /* ignore */ }
      run.finish();
    },
  };
}

// ============================================================ MENU BACKDROP (cheap, runs forever)
export function buildMenuBackdrop(ctx) {
  const scene = ctx.scene, camera = ctx.camera;
  const saved = { bg: scene?.background ?? null, fog: scene?.fog ?? null, near: camera?.near, far: camera?.far };
  const root = new THREE.Group(); root.name = 'menu-backdrop';
  scene?.add(root);
  if (scene) { scene.background = new THREE.Color(0x000000); scene.fog = null; }
  if (camera) { camera.near = 0.5; camera.far = 30000; camera.fov = 60; camera.updateProjectionMatrix(); }
  const HDIR = new THREE.Vector3(0.66, 0.2, -1).normalize(); // Harvester sits off the title, in its own starless void
  const nebula = makeNebula({ voidDir: HDIR, voidAngle: 0.13, intensity: 0.85 }); root.add(nebula.mesh);
  const stars = makeStars({ patchDir: HDIR, patchAngle: 0.2, count: 7000, dark: 1.3 }); root.add(stars.points);
  const planet = makeDarkPlanet(2400); planet.group.position.set(0, -2600, 0); planet.setScatter(1); root.add(planet.group);
  root.add(new THREE.AmbientLight(0x223040, 0.8));
  const rimL = new THREE.DirectionalLight(0x6fd0ff, 1.2); rimL.position.set(-0.5, 0.4, -1); root.add(rimL);
  const sunL = new THREE.DirectionalLight(0xffd2a0, 1.6); root.add(sunL);
  const harv = makeHarvester({ radial: 28, veins: 8, veinR: 5 }); harv.group.position.copy(HDIR).multiplyScalar(3200); harv.group.lookAt(0, 0, 0); harv.group.rotateY(0.9); root.add(harv.group);
  harv.setUnfold(0.55); harv.setVeins(0.12);
  const flare = makeFlare({ color: 0xffe2b8, streak: 0x8cc8ff, size: 0.9 }); root.add(flare.group);
  const dust = makeDust({ count: 220, opacity: 0.45 }); root.add(dust.points);
  const flashTex = glowTexture('rgba(255,255,255,1)', 'rgba(170,220,255,0.4)');
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, color: 0xbfe6ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  flash.scale.setScalar(300); root.add(flash);
  let t = 0, nextPulse = 4, pulse = 0, nextFlash = 9, fl = 0, disposed = false;
  const look = new THREE.Vector3(), tv = new THREE.Vector3(), sunDir = new THREE.Vector3(), sunPos = new THREE.Vector3(), pc = new THREE.Vector3();
  return {
    update(dt) {
      if (disposed) return; // never drive the camera after dispose (a level may own it by then)
      try {
        dt = Math.min(dt || 0.016, 0.1); t += dt;
        const a = t * 0.012;
        if (camera) {
          camera.position.set(Math.sin(a) * 60, 40 + Math.sin(t * 0.05) * 4, Math.cos(a) * 60);
          look.set(250 + Math.sin(t * 0.011) * 200, -70 + Math.sin(t * 0.017) * 18, -1000); camera.lookAt(look);
          camera.rotateZ(Math.sin(t * 0.07) * 0.008);
        }
        // slow sunrise over the limb: forward-scattered rim, warm key on the Harvester, flare once it clears the planet
        const el = THREE.MathUtils.degToRad(-22.5 + 1.3 * smooth(t / 40) + 0.25 * Math.sin(t * 0.05)), az = THREE.MathUtils.degToRad(36);
        sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
        if (camera) {
          sunPos.copy(camera.position).addScaledVector(sunDir, 9000);
          planet.sun.copy(sunPos).sub(planet.group.position).normalize();
          sunL.position.copy(sunDir).multiplyScalar(100);
          pc.copy(planet.group.position).sub(camera.position);
          const vis = smooth((sunDir.angleTo(pc) - Math.asin(Math.min(1, 2412 / pc.length())) + 0.012) / 0.03);
          planet.setScatter(0.75 + 0.5 * vis);
          flare.update(camera, sunPos, vis * (0.9 + 0.1 * Math.sin(t * 0.4)), t);
        }
        nebula.update(camera); dust.update(camera, t);
        stars.update(camera, t); harv.update(dt);
        nextPulse -= dt; if (nextPulse < 0) { pulse = 1; nextPulse = 6 + Math.random() * 7; }
        pulse = Math.max(0, pulse - dt * 0.45); harv.setVeins(0.18 + Math.sin(pulse * Math.PI) * 0.9);
        nextFlash -= dt;
        if (nextFlash < 0) { tv.randomDirection(); tv.y = Math.abs(tv.y) * 0.6 + 0.05; flash.position.copy(camera ? camera.position : tv).addScaledVector(tv.normalize(), 6000); fl = 1; nextFlash = 14 + Math.random() * 18; }
        fl = Math.max(0, fl - dt * 1.8); flash.material.opacity = fl * fl; flash.scale.setScalar(200 + (1 - fl) * 300);
      } catch (e) { /* never break the menu */ }
    },
    dispose() {
      if (disposed) return; // a second call must not stomp a level's background/fog/camera
      disposed = true;
      try { scene?.remove(root); disposeTree(root); } catch (e) { /* ignore */ }
      if (scene) { scene.background = saved.bg; scene.fog = saved.fog; }
      if (camera) { camera.fov = 72; if (saved.near) camera.near = saved.near; if (saved.far) camera.far = saved.far; camera.updateProjectionMatrix(); }
    },
  };
}
