// Cube Count: piles, hidden cubes and points. Shared by the website and the server.
//
// A pile is a grid of tower heights, stored as a string: rows of digits joined
// with '/', e.g. "121/232/121". Towers are always solid (no gaps, no bridges),
// so the number of cubes is simply the sum of the heights, and every cube you
// can't see sits under one you can.

export const LEVELS = ['easy', 'medium', 'hard'];

/** Size, tallest tower and the range of cubes and buried cubes for each level. */
export const LEVEL_RULES = {
  easy: { rows: [3, 3], cols: [3, 4], maxH: 2, total: [5, 12], hidden: [0, 0] },
  medium: { rows: [4, 4], cols: [4, 4], maxH: 3, total: [14, 25], hidden: [1, 5] },
  hard: { rows: [4, 5], cols: [5, 5], maxH: 5, total: [26, 45], hidden: [4, 14] },
};

export const DAILY_LEVEL = 'hard';
export const DAILY_SECONDS = 60;
export const DAILY_GRACE_SECONDS = 10;

export function parsePile(pile) {
  return String(pile)
    .split('/')
    .map((row) => row.split('').map((c) => parseInt(c, 10) || 0));
}

export function pileString(heights) {
  return heights.map((row) => row.join('')).join('/');
}

export function countCubes(pile) {
  return parsePile(pile).reduce((s, row) => s + row.reduce((a, h) => a + h, 0), 0);
}

const heightAt = (h, r, c) => (r < 0 || c < 0 || r >= h.length || c >= h[r].length ? 0 : h[r][c]);

/**
 * Cubes you can't see from any side: there is a cube on top of them and on all
 * four sides. Returns "r,c,z" keys (z = 0 is the bottom layer).
 */
export function hiddenCubes(pile) {
  const h = typeof pile === 'string' ? parsePile(pile) : pile;
  const out = [];
  h.forEach((row, r) =>
    row.forEach((ht, c) => {
      for (let z = 0; z < ht - 1; z++) {
        if (heightAt(h, r - 1, c) > z && heightAt(h, r + 1, c) > z && heightAt(h, r, c - 1) > z && heightAt(h, r, c + 1) > z) out.push(`${r},${c},${z}`);
      }
    }),
  );
  return out;
}

/**
 * Can every tower be seen? Each cell (empty ones too) needs a path out to the
 * edge that never goes up, so there are no pits or enclosed holes whose depth
 * you'd have to guess.
 */
export function isFair(h) {
  const R = h.length;
  const C = h[0].length;
  const open = h.map((row) => row.map(() => false));
  let changed = true;
  while (changed) {
    changed = false;
    for (let r = 0; r < R; r++) {
      for (let c = 0; c < C; c++) {
        if (open[r][c]) continue;
        const edge = r === 0 || c === 0 || r === R - 1 || c === C - 1;
        const viaNeighbor = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].some(
          ([a, b]) => a >= 0 && b >= 0 && a < R && b < C && open[a][b] && h[a][b] <= h[r][c],
        );
        if (edge || viaNeighbor) {
          open[r][c] = true;
          changed = true;
        }
      }
    }
  }
  if (!open.every((row) => row.every(Boolean))) return false;
  // One pile: all towers touch (side by side).
  const cells = [];
  h.forEach((row, r) => row.forEach((v, c) => v > 0 && cells.push([r, c])));
  if (!cells.length) return false;
  const seen = new Set([cells[0].join(',')]);
  const stack = [cells[0]];
  while (stack.length) {
    const [r, c] = stack.pop();
    for (const [a, b] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
      const k = `${a},${b}`;
      if (heightAt(h, a, b) > 0 && !seen.has(k)) {
        seen.add(k);
        stack.push([a, b]);
      }
    }
  }
  return seen.size === cells.length;
}

const pickInt = (rand, lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

/** A random mound: one or two peaks, sloping down with some bumps. */
function mound(level, rand) {
  const L = LEVEL_RULES[level];
  const R = pickInt(rand, L.rows[0], L.rows[1]);
  const C = pickInt(rand, L.cols[0], L.cols[1]);
  const peaks = Array.from({ length: pickInt(rand, 1, level === 'hard' ? 2 : 1) }, () => ({
    r: pickInt(rand, 1, Math.max(1, R - 2)),
    c: pickInt(rand, 1, Math.max(1, C - 2)),
    h: pickInt(rand, Math.max(2, L.maxH - 1), L.maxH),
  }));
  return Array.from({ length: R }, (_, r) =>
    Array.from({ length: C }, (_, c) => {
      const base = Math.max(...peaks.map((p) => p.h - Math.abs(p.r - r) - Math.abs(p.c - c) * (0.6 + rand() * 0.6)));
      const v = Math.round(base + (rand() - 0.5) * 1.4);
      return Math.max(0, Math.min(L.maxH, v));
    }),
  );
}

/** Drops empty rows and columns around the pile. */
function trim(h) {
  let rows = h.filter((row) => row.some((v) => v > 0));
  const keep = rows[0].map((_, c) => rows.some((row) => row[c] > 0));
  rows = rows.map((row) => row.filter((_, c) => keep[c]));
  return rows;
}

const FALLBACK = {
  easy: '120/221/110',
  medium: '1210/2321/1321/0110',
  hard: '12210/23321/13421/02210',
};

/** A fair pile for the level. rand defaults to Math.random (pass a seeded one to repeat). */
export function makePile(level = 'medium', rand = Math.random) {
  const L = LEVEL_RULES[level] || LEVEL_RULES.medium;
  for (let i = 0; i < 2000; i++) {
    const raw = mound(level, rand);
    if (!raw.some((row) => row.some((v) => v > 0))) continue;
    const h = trim(raw);
    const total = h.reduce((s, row) => s + row.reduce((a, v) => a + v, 0), 0);
    if (total < L.total[0] || total > L.total[1]) continue;
    const hid = hiddenCubes(h).length;
    if (hid < L.hidden[0] || hid > L.hidden[1]) continue;
    if (!isFair(h)) continue;
    return pileString(h);
  }
  return FALLBACK[level] || FALLBACK.medium;
}

/** Points for one pile: exact = 10 plus up to 5 for speed, off by 1 = 6, off by 2 = 3. */
export function roundPoints(guess, answer, ms, seconds) {
  if (guess === null || guess === undefined || Number.isNaN(guess)) return 0;
  const off = Math.abs(guess - answer);
  if (off === 0) return 10 + Math.round((5 * Math.max(0, seconds * 1000 - ms)) / (seconds * 1000));
  if (off === 1) return 6;
  if (off === 2) return 3;
  return 0;
}

/** Daily Cubes points for the monthly scoreboard: exact = 5, off by 1 = 4, off by 2 = 3, within 5 = 2, else 1 for playing. */
export function dailyCubesPoints(guess, answer) {
  if (guess === null || guess === undefined) return 1;
  const off = Math.abs(guess - answer);
  if (off === 0) return 5;
  if (off === 1) return 4;
  if (off === 2) return 3;
  if (off <= 5) return 2;
  return 1;
}
