// STARLESS — save.js (GAME). localStorage persistence.
// Save object (v2): { v: 2, levelId, levelIndex, levelSave, unlocked, t }
// The chapter is identified by levelId ('l1', 'l4', ...); levelIndex (position in CONFIG.chapters) is derived on load,
// so reordering chapters never sends a save to the wrong level. Old (v1) saves only had levelIndex in the old
// 3-chapter order ['l1','l2','l3'] and are migrated on read.
// `unlocked` = highest chapter POSITION reached (1..N). Mirrored under its own key so clients (who never write a
// checkpoint) and clear() keep their unlocked chapters.
import { CONFIG } from '../config.js';

const KEY = 'starless.save';
const UKEY_OLD = 'starless.unlocked';   // v1: count in the old 3-chapter order
const UKEY = 'starless.unlocked2';      // v2: count in CONFIG.chapters order
const OLD_ORDER = ['l1', 'l2', 'l3'];

const chapters = () => (CONFIG && Array.isArray(CONFIG.chapters) ? CONFIG.chapters : []);
const idxOf = (id) => chapters().findIndex((c) => c.id === id);
const idAt = (i) => (chapters()[i] ? chapters()[i].id : null);

function readRaw() {
  try {
    const s = localStorage.getItem(KEY);
    if (!s) return null;
    const d = JSON.parse(s);
    return d && typeof d === 'object' ? d : null;
  } catch (e) {
    return null;
  }
}

function readInt(key) {
  try {
    const n = parseInt(localStorage.getItem(key), 10);
    return Number.isFinite(n) ? n : null;
  } catch (e) {
    return null;
  }
}

// old unlocked count (old order) -> new position count
function migrateUnlockedCount(n) {
  n = Math.floor(+n || 0);
  if (n <= 0) return 0;
  const id = OLD_ORDER[Math.min(OLD_ORDER.length, n) - 1];
  const i = idxOf(id);
  return i >= 0 ? i + 1 : 1;
}

/** Resolves a raw save (v1 or v2) to { levelId, levelIndex } in the current order, or null. */
function resolve(d) {
  if (!d) return null;
  let id = typeof d.levelId === 'string' ? d.levelId : null;
  if (!id) {
    // v1: index into the old 3-chapter order
    const oi = Math.floor(+d.levelIndex);
    if (!Number.isFinite(oi) || oi < 0) return null;
    id = OLD_ORDER[oi] || null;
    if (!id) return null;
  }
  const i = idxOf(id);
  if (i < 0) return null;
  return { levelId: id, levelIndex: i };
}

function readUnlockedKey() {
  const v2 = readInt(UKEY);
  if (v2 != null) return v2;
  // one-time migration from the v1 key / v1 save
  const old = readInt(UKEY_OLD);
  const d = readRaw();
  const oldSaveUnlocked = d && !d.levelId && d.v !== 2 ? +d.unlocked || 0 : 0;
  const n = Math.max(migrateUnlockedCount(old || 0), migrateUnlockedCount(oldSaveUnlocked), d && d.v === 2 ? +d.unlocked || 0 : 0);
  try { localStorage.setItem(UKEY, String(Math.max(1, n))); } catch (e) { /* ignore */ }
  return Math.max(1, n);
}

/** Returns the checkpoint save { levelId, levelIndex, levelSave, unlocked, t } or null. */
export function load() {
  const d = readRaw();
  const r = resolve(d);
  if (!r) return null;
  return {
    levelId: r.levelId,
    levelIndex: r.levelIndex,
    levelSave: d.levelSave === undefined ? null : d.levelSave,
    unlocked: Math.max(1, readUnlockedKey(), r.levelIndex + 1),
    t: +d.t || 0,
  };
}

/** Stores a checkpoint. data = { levelId?, levelIndex, levelSave, unlocked? }. Returns true on success. */
export function save(data) {
  if (!data) return false;
  let levelId = typeof data.levelId === 'string' && idxOf(data.levelId) >= 0 ? data.levelId : null;
  if (!levelId) {
    if (!Number.isFinite(+data.levelIndex)) return false;
    levelId = idAt(Math.max(0, Math.floor(+data.levelIndex)));
    if (!levelId) return false;
  }
  const levelIndex = idxOf(levelId);
  const unlocked = Math.max(getUnlocked(), +data.unlocked || 0, levelIndex + 1);
  const out = {
    v: 2,
    levelId,
    levelIndex,
    levelSave: data.levelSave === undefined ? null : data.levelSave,
    unlocked,
    t: Date.now(),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(out));
    localStorage.setItem(UKEY, String(unlocked));
    return true;
  } catch (e) {
    console.warn('[save] could not write save', e);
    return false;
  }
}

/** Removes the checkpoint (keeps unlocked chapters). */
export function clear() {
  try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
}

/** Highest chapter position reached (>= 1). */
export function getUnlocked() {
  return Math.max(1, Math.min(chapters().length || 1, readUnlockedKey()));
}

/** Raises the unlocked chapter count (never lowers it). */
export function setUnlocked(n) {
  n = Math.min(chapters().length || 1, Math.floor(+n || 0));
  const cur = getUnlocked();
  if (n <= cur) return cur;
  try {
    localStorage.setItem(UKEY, String(n));
    const d = readRaw();
    if (d && d.v === 2) { d.unlocked = n; localStorage.setItem(KEY, JSON.stringify(d)); }
  } catch (e) { /* ignore */ }
  return n;
}

export const saveStore = { load, save, clear, getUnlocked, setUnlocked };
export default saveStore;
