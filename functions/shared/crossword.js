// Mini Crossword: 5x5 grids filled from a list of clued words (crossword-clues.json).
// Shared by the website (anytime games) and the server (Daily Crossword).

export const SIZE = 5;
export const DAILY_SECONDS = 360;
export const DAILY_GRACE_SECONDS = 20;

/** Black-square layouts ('#'). Every across and down run is 3+ letters or a single checked square. */
export const PATTERNS = [
  ['##...', '#....', '.....', '....#', '...##'],
  ['...##', '....#', '.....', '#....', '##...'],
  ['#....', '#....', '.....', '....#', '....#'],
  ['....#', '....#', '.....', '#....', '#....'],
  ['#...#', '.....', '.....', '.....', '#...#'],
  ['.....', '.#.#.', '.....', '.#.#.', '.....'],
];

/**
 * The numbered entries of a grid (answer rows or a '.'/'#' pattern), in reading order:
 * across first, then down, each with its clue number, start square and length.
 */
export function layout(rows) {
  const open = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE && rows[r][c] !== '#';
  const numbers = rows.map(() => Array(SIZE).fill(0));
  const across = [];
  const down = [];
  let n = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (!open(r, c)) continue;
      let len = 0;
      const a = !open(r, c - 1) && open(r, c + 1);
      const d = !open(r - 1, c) && open(r + 1, c);
      if (!a && !d) continue;
      numbers[r][c] = ++n;
      if (a) {
        while (open(r, c + len)) len++;
        across.push({ dir: 'a', num: n, row: r, col: c, len });
      }
      if (d) {
        len = 0;
        while (open(r + len, c)) len++;
        down.push({ dir: 'd', num: n, row: r, col: c, len });
      }
    }
  }
  return { numbers, entries: [...across, ...down] };
}

/** The squares of one entry. */
export function cellsOf(e) {
  return Array.from({ length: e.len }, (_, i) => (e.dir === 'a' ? [e.row, e.col + i] : [e.row + i, e.col]));
}

/** The word an entry spells in a grid of rows. */
export function wordAt(rows, e) {
  return cellsOf(e).map(([r, c]) => rows[r][c]).join('');
}

/**
 * Lists of clued words by length, built once from the clue file ({ word: clue or [clues] }).
 * index.clues maps each word to its list of clues.
 */
export function wordIndex(file) {
  const clues = {};
  for (const [w, c] of Object.entries(file)) clues[w] = Array.isArray(c) ? c : [c];
  const byLen = {};
  for (const w of Object.keys(clues)) {
    if (!/^[a-z]{3,5}$/.test(w)) continue;
    (byLen[w.length] ??= []).push(w);
  }
  // pos[len][i][letter] = indexes of words with that letter at i
  const pos = {};
  for (const [len, list] of Object.entries(byLen)) {
    pos[len] = Array.from({ length: Number(len) }, () => ({}));
    list.forEach((w, k) => {
      for (let i = 0; i < w.length; i++) (pos[len][i][w[i]] ??= []).push(k);
    });
  }
  return { clues, byLen, pos };
}

function candidates(index, pattern) {
  const list = index.byLen[pattern.length] || [];
  let best = null;
  for (let i = 0; i < pattern.length; i++) {
    if (!pattern[i]) continue;
    const hits = index.pos[pattern.length][i][pattern[i]] || [];
    if (!best || hits.length < best.length) best = hits;
  }
  const pool = best ? best.map((k) => list[k]) : list;
  return pool.filter((w) => pattern.every((ch, i) => !ch || w[i] === ch));
}

function tryFill(index, pattern, rand, budget, avoid) {
  const g = pattern.map((r) => r.split('').map((ch) => (ch === '#' ? '#' : '')));
  const slots = layout(pattern).entries.filter((e) => e.len >= 3).map((e) => ({ e, cells: cellsOf(e) }));
  const used = new Set();
  let nodes = 0;
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  function rec() {
    if (++nodes > budget) return false;
    let best = null;
    let bestC = null;
    for (const s of slots) {
      const pat = s.cells.map(([r, c]) => g[r][c]);
      if (pat.every(Boolean)) {
        const w = pat.join('');
        if (!index.clues[w] || avoid.has(w)) return false;
        continue;
      }
      const c = candidates(index, pat).filter((w) => !used.has(w) && !avoid.has(w));
      if (!c.length) return false;
      if (!best || c.length < bestC.length) {
        best = s;
        bestC = c;
      }
    }
    if (!best) {
      // Every word must be different.
      const words = slots.map((s) => s.cells.map(([r, c]) => g[r][c]).join(''));
      return new Set(words).size === words.length;
    }
    for (const w of shuffle(bestC).slice(0, 25)) {
      const prev = best.cells.map(([r, c]) => g[r][c]);
      best.cells.forEach(([r, c], i) => (g[r][c] = w[i]));
      used.add(w);
      if (rec()) return true;
      used.delete(w);
      best.cells.forEach(([r, c], i) => (g[r][c] = prev[i]));
    }
    return false;
  }
  return rec() ? g.map((r) => r.join('')) : null;
}

/**
 * A new puzzle: { grid: answer rows with '#' for black squares, clues: one per entry in layout order }.
 * avoid holds recently played words: one Set, or a list of Sets from strictest to loosest
 * (e.g. words from the last 3 weeks, then the last week). If a grid can't be filled while
 * leaving those out, it moves on to the next looser set, and finally leaves out nothing.
 */
export function makeCrossword(index, rand = Math.random, avoid = []) {
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const tiers = [...(avoid instanceof Set ? [avoid] : avoid).filter((t) => t.size), new Set()];
  // A few tries per strict tier keeps this quick on a phone; the last (no limits) gets the rest.
  for (let attempt = 0; attempt < 400; attempt++) {
    const skip = tiers[Math.min(tiers.length - 1, Math.floor(attempt / 25))];
    const pattern = PATTERNS[Math.floor(rand() * PATTERNS.length)];
    const grid = tryFill(index, pattern, rand, 3000, skip);
    if (grid) {
      const clues = layout(grid).entries.map((e) => pick(index.clues[wordAt(grid, e)]));
      return { grid, clues };
    }
  }
  throw new Error('No crossword found');
}

/** What a player sees before solving: black squares only, plus the clues. */
export function blankGrid(grid) {
  return grid.map((r) => r.replace(/[a-z]/g, '.'));
}

/** A player's fill: rows of letters, with ' ' for empty squares. */
export function cleanFill(fill) {
  const rows = Array.isArray(fill) ? fill : [];
  return Array.from({ length: SIZE }, (_, r) => {
    const row = String(rows[r] ?? '').toLowerCase();
    return Array.from({ length: SIZE }, (_, c) => (/[a-z]/.test(row[c] ?? '') ? row[c] : ' ')).join('');
  });
}

export function isSolved(grid, fill) {
  const f = cleanFill(fill);
  return grid.every((row, r) => [...row].every((ch, c) => ch === '#' || f[r][c] === ch));
}

/** How many entries are fully right. */
export function rightWords(grid, fill) {
  const f = cleanFill(fill);
  return layout(grid).entries.filter((e) => wordAt(grid, e) === wordAt(f, e)).length;
}

/** Daily Crossword points: solved in 1 min = 5, 2 min = 4, 4 min = 3, later = 2, not solved = 1. */
export function dailyCrosswordPoints(solved, seconds) {
  if (!solved) return 1;
  return seconds <= 60 ? 5 : seconds <= 120 ? 4 : seconds <= 240 ? 3 : 2;
}

/** Anytime game round points: solved = 10 + up to 5 for speed; not solved = 1 per right word, at most 5. */
export function roundPoints(grid, fill, ms, seconds) {
  if (isSolved(grid, fill)) {
    const left = Math.max(0, seconds * 1000 - ms) / (seconds * 1000);
    return 10 + Math.round(left * 5);
  }
  return Math.min(5, rightWords(grid, fill));
}
