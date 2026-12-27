// The Dailies added in Dec 2026 (Daily Crossword, Trivia, Sprint, Poker, Dash, Letter Grid): timings and points.
// Every Daily scores 1 to 5 points, with 1 just for playing. Shared by the website and the server.

import { bestHand, handFor } from './poker.js';
import { MIN_WORD, wordPoints } from './letter-grid.js';
import { normalize, startsWithLetter } from './dash.js';

export const TRIVIA_COUNT = 5;
export const TRIVIA_PER_QUESTION = 20;
export const TRIVIA_REVEAL = 2;
export const SPRINT_SECONDS = 60;
export const SPRINT_LEVEL = 'medium';
export const POKER_LOOK = 30;
export const POKER_PICK = 30;
export const DASH_COUNT = 5;
export const DASH_SECONDS = 120;
export const GRID_SIZE = 5;
export const GRID_SECONDS = 180;

/** Per Daily: id prefix for dailyPlays/dailyScores docs, time limit and grace, all in seconds. */
export const NEW_DAILIES = {
  dailyCrossword: { prefix: 'xw', seconds: 360, grace: 20, name: 'Daily Crossword', href: '#/games/daily-crossword' },
  dailyTrivia: { prefix: 'tq', seconds: TRIVIA_COUNT * (TRIVIA_PER_QUESTION + TRIVIA_REVEAL), grace: 20, name: 'Daily Trivia', href: '#/games/daily-trivia' },
  dailySprint: { prefix: 'ms', seconds: SPRINT_SECONDS, grace: 10, name: 'Daily Sprint', href: '#/games/daily-sprint' },
  dailyPoker: { prefix: 'mp', seconds: POKER_LOOK + POKER_PICK, grace: 15, name: 'Daily Poker', href: '#/games/daily-poker' },
  dailyDash: { prefix: 'cd', seconds: DASH_SECONDS, grace: 15, name: 'Daily Dash', href: '#/games/daily-dash' },
  dailyLetterGrid: { prefix: 'lg', seconds: GRID_SECONDS, grace: 15, name: 'Daily Letter Grid', href: '#/games/daily-letter-grid' },
};

/** Daily Trivia: 1 point per right answer, at least 1 for playing. */
export function dailyTriviaPoints(right) {
  return Math.max(1, Math.min(5, right));
}

/** Daily Sprint: 20+ right = 5, 15+ = 4, 10+ = 3, 5+ = 2, else 1. */
export function dailySprintPoints(right) {
  return right >= 20 ? 5 : right >= 15 ? 4 : right >= 10 ? 3 : right >= 5 ? 2 : 1;
}

/**
 * Daily Poker, against the best hand any 2 of the 16 cards could make:
 * that exact hand = 5, same kind of hand = 4, one kind below = 3, a pair or better = 2, else 1.
 */
export function dailyPokerResult(cards, community, picks) {
  const mine = handFor(cards, community, (picks || []).map(String));
  const best = bestHand(cards, community);
  const c = mine.hand.category;
  const b = best.hand.category;
  const points =
    mine.picks.length < 2 ? 1
      : mine.hand.score === best.hand.score ? 5
        : c === b ? 4
          : c === b - 1 ? 3
            : c >= 2 ? 2
              : 1;
  return { picks: mine.picks, hand: mine.hand.name, category: c, best: best.hand.name, bestPicks: best.picks, points };
}

/** Daily Dash: which answers count (start with the letter, not blank, not a repeat of your own). */
export function dashMarks(letter, answers) {
  const seen = new Set();
  return Array.from({ length: DASH_COUNT }, (_, i) => {
    const a = String(answers?.[i] ?? '').trim();
    const n = normalize(a);
    const ok = !!n && startsWithLetter(a, letter) && !seen.has(n);
    if (n) seen.add(n);
    return ok;
  });
}

export function dailyDashPoints(marks) {
  return Math.max(1, marks.filter(Boolean).length);
}

/** Daily Letter Grid boards all have about this many words in them, so no day is much harder than another. */
export const GRID_WORDS = [110, 220];

/** Daily Letter Grid: the words that count (on the board and in the word list, each once) and what they add up to. */
export function letterGridResult(possible, words) {
  const real = new Set(possible);
  const found = [...new Set((Array.isArray(words) ? words : []).map((w) => String(w).toLowerCase()))].filter((w) => w.length >= MIN_WORD && real.has(w));
  return { words: found, total: found.reduce((s, w) => s + wordPoints(w), 0) };
}

/** Daily Letter Grid: words worth 40+ = 5, 25+ = 4, 15+ = 3, 5+ = 2, else 1. */
export function dailyLetterGridPoints(total) {
  return total >= 40 ? 5 : total >= 25 ? 4 : total >= 15 ? 3 : total >= 5 ? 2 : 1;
}
