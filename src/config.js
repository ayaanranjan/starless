// Global config. TITLE is a working title — change it here and in index.html <title>.
export const CONFIG = {
  title: 'STARLESS',
  tagline: 'They took us past the edge of the stars.',
  version: '0.1.0',
  peerPrefix: 'starless-v1-',
  maxPlayers: 4,
  callsigns: ['VEGA', 'ORION', 'LYRA', 'ATLAS'],
  colors: [0x4fd1ff, 0xffb347, 0xb48cff, 0x7dff9a],
  colorsCss: ['#4fd1ff', '#ffb347', '#b48cff', '#7dff9a'],
  // v2: the single source of truth for chapter order. Position = "CHAPTER I..VIII"; id 'lN' = src/levels/levelN.js;
  // cutAfter = cutscene played after finishing that chapter.
  chapters: [
    { id: 'l1', name: 'THE DROWNING WORLD', cutAfter: 'l1_end' },
    { id: 'l2', name: 'THE HOLLOW ARK', cutAfter: 't_hive' },
    { id: 'l4', name: 'THE HIVE', cutAfter: 't_station' },
    { id: 'l5', name: 'THE LONG NIGHT', cutAfter: 'l2_end' },
    { id: 'l3', name: 'THE DARK BETWEEN', cutAfter: 't_mirror' },
    { id: 'l6', name: 'MIRROR', cutAfter: 't_home' },
    { id: 'l7', name: 'HOMECOMING', cutAfter: 't_heart' },
    { id: 'l8', name: 'THE HEART', cutAfter: 'ending' },
  ],
  levels: null,        // derived below: ['l1','l2','l4',...]
  cutsceneAfter: null, // derived below: { position: cutAfter } (legacy shape)
  netRates: { player: 15, level: 10 },
  credits: [
    ['A co-op horror game', 'STARLESS (working title)'],
    ['Engine', 'Three.js r170 · WebRTC via PeerJS'],
    ['Sound', 'Synthesized live in your browser'],
    ['Built with', 'Claude Code'],
  ],
};
CONFIG.levels = CONFIG.chapters.map((c) => c.id);
CONFIG.cutsceneAfter = Object.fromEntries(CONFIG.chapters.map((c, i) => [i, c.cutAfter]));

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
/** Roman numeral for a 1-based chapter position. */
export function roman(n) { n = Math.floor(+n || 0); return ROMAN[n - 1] || String(n); }
/** Chapter metadata by 0-based position: { id, name, cutAfter, index, number: 'IV', title: 'CHAPTER IV' }. */
export function chapterAt(i) {
  const c = CONFIG.chapters[i];
  if (!c) return null;
  return { ...c, index: i, number: roman(i + 1), title: 'CHAPTER ' + roman(i + 1) };
}
/** 0-based position of a chapter id, or -1. */
export function chapterIndexOf(id) { return CONFIG.chapters.findIndex((c) => c.id === id); }
