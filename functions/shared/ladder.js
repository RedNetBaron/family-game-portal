// Word Ladder: puzzles, checking a ladder and scoring. Shared by the website and the server.
// Plain JS with a .d.ts next to it. No Firebase, no React.
//
// Words come from ladder-words.json (loaded by the caller and passed in as a WordLists):
//   all:    every 3-5 letter word in the game dictionary (SCOWL size 60, same as public/words.txt).
//           Any of these is a legal step.
//   common: everyday words (SCOWL size 10-20) minus a short blocklist. Start and end words,
//           and the "one way" ladder shown after a round, use only these.

export const LENGTHS = [3, 4, 5];
/** Par range (fewest possible steps) for each word length. */
export const PAR_RANGE = { 3: [3, 4], 4: [4, 6], 5: [4, 6] };
export const ROUND_COUNTS = [1, 3, 5];
export const PER_ROUND_PRESETS = [60, 90, 120];
export const MIN_PER_ROUND = 30;
export const MAX_PER_ROUND = 300;
/** Pause after each round to show how you did and one way to solve it. */
export const REVEAL_SECONDS = 5;
/** Longest ladder we keep (stops silly-long entries). */
export const MAX_STEPS = 40;

export const DAILY_LENGTH = 4;
export const DAILY_SECONDS = 180;
export const DAILY_GRACE_SECONDS = 20;

/** Turns the JSON file ({ all: { 3: 'cat cot ...' }, common: {...} }) into sets by length. */
export function wordLists(json) {
  const sets = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new Set(v.split(' '))]));
  return { all: sets(json.all), common: sets(json.common) };
}

/** True when a and b are the same length and differ in exactly one letter. */
export function oneApart(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++diff > 1) return false;
  return diff === 1;
}

const graphs = new WeakMap();
/** Neighbor lists for a word set (cached). */
export function graphOf(set) {
  let g = graphs.get(set);
  if (g) return g;
  const buckets = new Map();
  for (const w of set) {
    for (let i = 0; i < w.length; i++) {
      const k = `${w.slice(0, i)}_${w.slice(i + 1)}`;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(w);
    }
  }
  g = new Map();
  for (const w of set) {
    const out = [];
    for (let i = 0; i < w.length; i++) for (const x of buckets.get(`${w.slice(0, i)}_${w.slice(i + 1)}`)) if (x !== w) out.push(x);
    g.set(w, out);
  }
  graphs.set(set, g);
  return g;
}

/** Breadth-first search from start. Returns Map word -> { d, prev }. */
function bfs(graph, start, stopAt) {
  const seen = new Map([[start, { d: 0, prev: null }]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const w = queue[i];
    if (w === stopAt) break;
    for (const n of graph.get(w) || []) {
      if (seen.has(n)) continue;
      seen.set(n, { d: seen.get(w).d + 1, prev: w });
      queue.push(n);
    }
  }
  return seen;
}

/** Fewest steps from start to end using any dictionary word (null if impossible). */
export function parOf(lists, start, end) {
  const set = lists.all[start.length];
  if (!set) return null;
  return bfs(graphOf(set), start, end).get(end)?.d ?? null;
}

/** One shortest ladder, preferring everyday words: [start, ..., end]. */
export function shortestLadder(lists, start, end) {
  const len = start.length;
  for (const set of [lists.common[len], lists.all[len]]) {
    if (!set || !set.has(start) || !set.has(end)) continue;
    const seen = bfs(graphOf(set), start, end);
    if (!seen.has(end)) continue;
    const path = [end];
    while (path[0] !== start) path.unshift(seen.get(path[0]).prev);
    return path;
  }
  // Fall back to the full dictionary even if start/end aren't "common".
  const seen = bfs(graphOf(lists.all[len] ?? new Set()), start, end);
  if (!seen.has(end)) return null;
  const path = [end];
  while (path[0] !== start) path.unshift(seen.get(path[0]).prev);
  return path;
}

/**
 * A new puzzle: start and end are everyday words with no letter in the same spot,
 * the fewest steps (par) is in PAR_RANGE, and par can be reached with everyday words.
 */
export function makeLadder(lists, length = 4, rand = Math.random) {
  const common = lists.common[length];
  const all = lists.all[length];
  // Plurals and "-ed" words make dull start and end words.
  const plain = (w) => !(w.length > 3 && ((w.endsWith('s') && !w.endsWith('ss')) || w.endsWith('ed')));
  const words = [...common].filter(plain);
  const [lo, hi] = PAR_RANGE[length];
  const gc = graphOf(common);
  const ga = graphOf(all);
  for (let tries = 0; tries < 400; tries++) {
    const start = words[Math.floor(rand() * words.length)];
    const fromCommon = bfs(gc, start);
    const fromAll = bfs(ga, start);
    const ends = [];
    for (const [w, { d }] of fromCommon) {
      if (d < lo || d > hi) continue;
      if (fromAll.get(w)?.d !== d || !plain(w)) continue;
      let shared = false;
      for (let i = 0; i < length; i++) if (w[i] === start[i]) shared = true;
      if (!shared) ends.push(w);
    }
    if (!ends.length) continue;
    const end = ends[Math.floor(rand() * ends.length)];
    return { start, end, par: fromAll.get(end).d };
  }
  throw new Error('Could not make a word ladder');
}

/** A round is stored as the words after the start joined with ',', then '|ms' when solved. */
export function encodeRound(words, solvedMs) {
  return words.join(',') + (solvedMs != null ? `|${Math.max(0, Math.round(solvedMs))}` : '');
}
export function decodeRound(s) {
  if (!s) return { words: [], ms: null };
  const [w, t] = s.split('|');
  return { words: w ? w.split(',').filter(Boolean) : [], ms: t !== undefined && t !== '' ? Number(t) : null };
}

/**
 * Checks a ladder step by step. Stops at the first word that isn't a real word one letter away,
 * and at the end word. Returns the good words, whether it reached the end, and the step count.
 */
export function replayLadder(lists, start, end, words) {
  const set = lists.all[start.length] ?? new Set();
  const kept = [];
  let cur = start;
  for (const raw of (words || []).slice(0, MAX_STEPS)) {
    const w = String(raw).toLowerCase();
    if (!set.has(w) || !oneApart(cur, w)) break;
    kept.push(w);
    cur = w;
    if (w === end) break;
  }
  const solved = cur === end;
  return { words: kept, solved, steps: kept.length };
}

/**
 * Points for one round of a family game. Not solved = 0.
 * Solved in par = 10, par + 1 = 7, par + 2 = 5, longer = 3, plus up to 5 for speed.
 */
export function roundPoints(solved, steps, par, ms, perRound) {
  if (!solved) return 0;
  const over = steps - par;
  const base = over <= 0 ? 10 : over === 1 ? 7 : over === 2 ? 5 : 3;
  const left = Math.max(0, 1 - (ms ?? perRound * 1000) / (perRound * 1000));
  return base + Math.round(5 * left);
}

/** Daily Ladder points: par = 5, par + 1 = 4, par + 2 = 3, longer = 2, not solved = 1 for playing. */
export function dailyLadderPoints(solved, steps, par) {
  if (!solved) return 1;
  const over = steps - par;
  return over <= 0 ? 5 : over === 1 ? 4 : over === 2 ? 3 : 2;
}
