// Word Guess: the Daily Word game as a family game you can start anytime (no Firebase imports).
import { markGuess, MAX_GUESSES, WORD_LENGTH } from './dailyword.js';

export { markGuess, MAX_GUESSES, WORD_LENGTH };

export const ROUND_COUNTS = [1, 3, 5];
export const PER_ROUND_PRESETS = [120, 180, 300];
export const MIN_PER_ROUND = 60;
export const MAX_PER_ROUND = 300;
/** Pause after each round to show the word. */
export const REVEAL_SECONDS = 5;

/** Picks `count` different secret words from the answer list. */
export function pickWords(answers, count, rand = Math.random) {
  const out = [];
  while (out.length < count && out.length < answers.length) {
    const w = answers[Math.floor(rand() * answers.length)];
    if (!out.includes(w)) out.push(w);
  }
  return out;
}

/** A round is stored as the guesses joined with ',', then '|ms' when solved. */
export function encodeRound(guesses, solvedMs) {
  return guesses.join(',') + (solvedMs != null ? `|${Math.max(0, Math.round(solvedMs))}` : '');
}
export function decodeRound(s) {
  if (!s) return { guesses: [], ms: null };
  const [g, t] = s.split('|');
  return { guesses: g ? g.split(',').filter(Boolean) : [], ms: t !== undefined && t !== '' ? Number(t) : null };
}

/**
 * Replays a round against the secret word. Only real words count, up to six guesses,
 * and it stops at the right word.
 */
export function replayRound(valid, answer, guesses) {
  const kept = [];
  for (const raw of guesses || []) {
    const g = String(raw).toLowerCase();
    if (g.length !== WORD_LENGTH || !(valid.has(g) || g === answer)) continue;
    kept.push(g);
    if (g === answer || kept.length >= MAX_GUESSES) break;
  }
  const solved = kept[kept.length - 1] === answer;
  return { guesses: kept, marks: kept.map((g) => markGuess(g, answer)), solved };
}

/** Base points by guesses used: 1–2 = 10, 3 = 8, 4 = 6, 5 = 4, 6 = 2. */
export function guessPoints(n) {
  return n <= 2 ? 10 : n === 3 ? 8 : n === 4 ? 6 : n === 5 ? 4 : 2;
}

/** Points for one round. Not solved = 0. Solved = guessPoints plus up to 5 for speed. */
export function roundPoints(solved, guesses, ms, perRound) {
  if (!solved) return 0;
  const left = Math.max(0, 1 - (ms ?? perRound * 1000) / (perRound * 1000));
  return guessPoints(guesses) + Math.round(5 * left);
}
