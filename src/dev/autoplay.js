// STARLESS — dev/autoplay.js. Loaded by main.js only with ?autoplay (use with ?level=N&nocut&test&god).
// Every ~1.2 s of game time: teleport the local (host) player 1.5 m from the nearest enabled interactable it has
// used least, and trigger it through the host path. Logs "[autoplay] <prompt>" per trigger and
// "[autoplay] LEVEL COMPLETE <id>" when ctx.completeLevel fires (then stops, unless ?autoplay=all).
// The local player cannot take damage or run out of oxygen while autoplaying.
import * as THREE from 'three';
import { CONFIG } from '../config.js';

const STEP = 1.2;

export function startAutoplay(ctx, opts) {
  opts = opts || {};
  const all = !!opts.all;
  const used = new Map();       // interactable id -> times triggered (this level)
  const _p = new THREE.Vector3();
  let t = 0, stopped = false, lastLevel = null, idle = 0, wrappedPlayer = null;
  const log = (s) => console.log('[autoplay] ' + s);
  const levelId = () => { const c = CONFIG.chapters && CONFIG.chapters[ctx.levelIndex]; return c ? c.id : 'l?'; };

  // ---- LEVEL COMPLETE hook
  const origComplete = ctx.completeLevel;
  ctx.completeLevel = function () {
    const ok = ctx.isHost && ctx.gameState === 'playing' && !!ctx.level;
    if (ok) {
      log('LEVEL COMPLETE ' + levelId());
      if (!all) { stopped = true; log('stopped (use ?autoplay=all to keep going)'); }
    }
    return origComplete.apply(this, arguments);
  };

  // ---- god mode: the host routes all damage through ctx.damagePlayer
  const origDamage = ctx.damagePlayer;
  ctx.damagePlayer = function (id, amount, src) {
    if (String(id) === String(ctx.localId)) return;
    return origDamage.apply(this, arguments);
  };

  function protect() {
    const lp = ctx.localPlayer, st = ctx.getLocalPlayer && ctx.getLocalPlayer();
    if (lp && wrappedPlayer !== lp && typeof lp.applyDamage === 'function') {
      wrappedPlayer = lp;
      lp.applyDamage = function () { /* autoplay: invulnerable */ };
    }
    if (st) {
      if (st.downed && lp && lp.revive) { try { lp.revive(); } catch (e) { /* ignore */ } }
      st.downed = false; st.health = 100; st.oxygen = 100; st.stamina = 100; st.battery = Math.max(st.battery, 60);
    }
  }

  function teleportNear(pos) {
    const lp = ctx.localPlayer;
    if (!lp || !lp.position) return;
    const from = lp.position;
    let dx = from.x - pos.x, dz = from.z - pos.z;
    let d = Math.hypot(dx, dz);
    if (d < 0.01) { dx = 1; dz = 0; d = 1; }
    // try the approach side first, then around the object, for a spot with floor near the object's height
    const base = Math.atan2(dz, dx);
    let best = null;
    for (let k = 0; k < 8; k++) {
      const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 4);
      const x = pos.x + Math.cos(a) * 1.5, z = pos.z + Math.sin(a) * 1.5;
      let gy = null;
      try { gy = ctx.world.groundHeight(x, z, pos.y + 1.6); } catch (e) { gy = null; }
      if (Number.isFinite(gy) && gy > pos.y - 3.5) { best = { x, y: gy, z }; break; }
    }
    if (!best) best = { x: pos.x + (dx / d) * 1.5, y: pos.y - 0.5, z: pos.z + (dz / d) * 1.5 };
    lp.position.set(best.x, best.y + 0.02, best.z);
    if (lp.velocity) lp.velocity.set(0, 0, 0);
    // face it (yaw 0 looks down -Z)
    try { lp.yaw = Math.atan2(-(pos.x - best.x), -(pos.z - best.z)); } catch (e) { /* ignore */ }
  }

  function step() {
    const items = ctx.interact && typeof ctx.interact.list === 'function' ? ctx.interact.list() : [];
    const me = ctx.getLocalPlayer && ctx.getLocalPlayer();
    const here = me && me.position ? me.position : _p.set(0, 0, 0);
    let best = null, bestScore = Infinity;
    for (const it of items) {
      if (!it || !it.enabled || !it.onInteract) continue;
      if (String(it.id).indexOf('revive:') === 0) continue;
      if (!ctx.interact.positionOf(it.id, _p)) continue;
      const score = (used.get(it.id) || 0) * 10000 + _p.distanceTo(here);
      if (score < bestScore) { bestScore = score; best = it; }
    }
    if (!best) {
      // Optional level hook for position-based goals (e.g. "run into the wormhole"): level.autoplayTarget() -> {x,y,z}|null
      let tgt = null;
      try { tgt = ctx.level && typeof ctx.level.autoplayTarget === 'function' ? ctx.level.autoplayTarget() : null; } catch (e) { tgt = null; }
      const lp = ctx.localPlayer;
      if (tgt && lp && lp.position && Number.isFinite(+tgt.x) && Number.isFinite(+tgt.z)) {
        lp.position.set(+tgt.x, Number.isFinite(+tgt.y) ? +tgt.y : lp.position.y, +tgt.z);
        if (lp.velocity) lp.velocity.set(0, 0, 0);
        if (idle === 0) log('goto level.autoplayTarget() ' + [tgt.x, tgt.y, tgt.z].map((v) => (+v || 0).toFixed(1)).join(','));
        idle += STEP;
        return;
      }
      idle += STEP;
      if (idle >= 30 && Math.abs(idle % 30) < STEP) log('waiting… no enabled interactables (' + Math.round(idle) + 's)');
      return;
    }
    idle = 0;
    ctx.interact.positionOf(best.id, _p);
    teleportNear(_p.clone());
    used.set(best.id, (used.get(best.id) || 0) + 1);
    log((best.prompt || best.id) + '  [' + best.id + ']');
    try { ctx.interact.trigger(best.id, ctx.localId); } catch (e) { console.error('[autoplay] trigger failed', e); }
  }

  log('armed' + (all ? ' (all chapters)' : ''));
  return {
    update(dt) {
      if (ctx.level !== lastLevel) {
        lastLevel = ctx.level; used.clear(); t = 0; idle = 0;
        if (ctx.level) log('chapter ' + levelId() + ' (position ' + (ctx.levelIndex + 1) + ')');
      }
      protect();
      if (stopped || !ctx.isHost || ctx.gameState !== 'playing' || ctx.cinematic) return;
      t += dt;
      if (t < STEP) return;
      t = 0;
      step();
    },
    stop() { stopped = true; },
  };
}

export default startAutoplay;
