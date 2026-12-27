// Letter Grid: pure game logic (no Firebase, no React). Shared by the website and the server (Daily Letter Grid).

export const MIN_WORD = 3;
export const SIZES = [5, 6, 7];
export const DEFAULT_SIZE = 5;
export const TIMER_PRESETS = [60, 180, 300];
export const MIN_SECONDS = 30;
export const MAX_SECONDS = 15 * 60;

export function sizeOf(grid) {
  return Math.round(Math.sqrt(grid.length));
}

export function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (!s) return `${m} ${m === 1 ? 'minute' : 'minutes'}`;
  if (!m) return `${s} seconds`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// Letter weights roughly follow English frequency. "Qu" is one tile.
const WEIGHTS = {
  E: 12, A: 9, I: 8, O: 8, T: 8, N: 7, S: 7, R: 7, H: 4, L: 5, D: 4, C: 3, U: 4,
  M: 3, F: 2, P: 2, G: 2, W: 2, Y: 2, B: 2, V: 1, K: 1, X: 0.5, J: 0.4, QU: 0.5, Z: 0.4,
};
const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

function pick(rand) {
  const entries = Object.entries(WEIGHTS);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [letter, w] of entries) {
    r -= w;
    if (r <= 0) return letter;
  }
  return 'E';
}

export function makeGrid(size = DEFAULT_SIZE, rand = Math.random) {
  const n = size * size;
  for (;;) {
    const grid = Array.from({ length: n }, () => pick(rand));
    const vowels = grid.filter((l) => VOWELS.has(l)).length;
    const rare = grid.filter((l) => 'QU X J Z K V'.split(' ').includes(l)).length;
    if (vowels >= Math.round(n * 0.27) && vowels <= Math.round(n * 0.45) && rare <= Math.ceil(n / 8)) {
      return grid;
    }
  }
}

export function neighbors(i, size = 4) {
  const r = Math.floor(i / size);
  const c = i % size;
  const out = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size) out.push(nr * size + nc);
    }
  }
  return out;
}

export function isAdjacent(a, b, size = 4) {
  return neighbors(a, size).includes(b);
}

export function pathToWord(grid, path) {
  return path.map((i) => grid[i]).join('').toLowerCase();
}

/** Returns a path of tiles spelling the word, or null if it can't be made. */
export function findPath(grid, word) {
  const w = word.toUpperCase();
  const size = sizeOf(grid);
  const dfs = (pos, at, used) => {
    const tile = grid[at];
    if (!w.startsWith(tile, pos)) return null;
    const next = pos + tile.length;
    const path = [...used, at];
    if (next === w.length) return path;
    for (const n of neighbors(at, size)) {
      if (!path.includes(n)) {
        const found = dfs(next, n, path);
        if (found) return found;
      }
    }
    return null;
  };
  for (let i = 0; i < grid.length; i++) {
    const found = dfs(0, i, []);
    if (found) return found;
  }
  return null;
}

export function wordPoints(word) {
  const n = word.length;
  if (n < MIN_WORD) return 0;
  if (n <= 4) return 1;
  if (n === 5) return 2;
  if (n === 6) return 3;
  if (n === 7) return 5;
  return 11;
}

/** Words found by more than one player score nothing. */
export function scoreRound(plays) {
  const counts = new Map();
  for (const p of plays) for (const w of new Set(p.words)) counts.set(w, (counts.get(w) ?? 0) + 1);
  return plays
    .map((p) => {
      const words = [...new Set(p.words)]
        .sort((a, b) => b.length - a.length || a.localeCompare(b))
        .map((word) => {
          const shared = (counts.get(word) ?? 0) > 1;
          return { word, shared, points: shared ? 0 : wordPoints(word) };
        });
      return { uid: p.uid, name: p.name, words, score: words.reduce((s, w) => s + w.points, 0) };
    })
    .sort((a, b) => b.score - a.score);
}

/** Every dictionary word that can be made on the grid. */
export function solve(grid, dict, prefixes) {
  const found = new Set();
  const size = sizeOf(grid);
  const dfs = (at, sofar, used) => {
    const s = sofar + grid[at].toLowerCase();
    if (!prefixes.has(s) && !dict.has(s)) return;
    if (s.length >= MIN_WORD && dict.has(s)) found.add(s);
    used.add(at);
    for (const n of neighbors(at, size)) if (!used.has(n)) dfs(n, s, used);
    used.delete(at);
  };
  for (let i = 0; i < grid.length; i++) dfs(i, '', new Set());
  return [...found].sort((a, b) => b.length - a.length || a.localeCompare(b));
}

/** Can these tiles spell the word at all, ignoring where they sit? A quick check before findPath. */
function hasLetters(counts, word) {
  const need = {};
  for (const ch of word) {
    need[ch] = (need[ch] || 0) + 1;
    if (need[ch] > (counts[ch] || 0)) return false;
  }
  return true;
}

/**
 * Every word from a plain list that can be made on the grid, longest first. Same answer as solve(),
 * without building the big prefix set, so it fits in the server's memory.
 */
export function wordsOnGrid(grid, list) {
  const counts = {};
  for (const ch of grid.join('').toLowerCase()) counts[ch] = (counts[ch] || 0) + 1;
  return list
    .filter((w) => w.length >= MIN_WORD && hasLetters(counts, w) && findPath(grid, w))
    .sort((a, b) => b.length - a.length || a.localeCompare(b));
}
