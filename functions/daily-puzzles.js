// Server side of the Dailies added in Dec 2026 (Crossword, Trivia, Sprint, Poker, Dash, Letter Grid).
// One callable, dailyPuzzle, with { game, action }. Each Daily's puzzle is picked the first
// time anyone starts it that day and kept in dailySecrets (never readable by the app).

import { HttpsError } from 'firebase-functions/v2/https';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { blankGrid, cleanFill, dailyCrosswordPoints, isSolved, layout, makeCrossword, rightWords, wordIndex } from './shared/crossword.js';
import { DASH_COUNT, GRID_SIZE, GRID_WORDS, NEW_DAILIES, SPRINT_LEVEL, TRIVIA_COUNT, dailyDashPoints, dailyLetterGridPoints, dailyPokerResult, dailySprintPoints, dailyTriviaPoints, dashMarks, letterGridResult } from './shared/dailies.js';
import { pickCategories, pickLetter } from './shared/dash-categories.js';
import { makeGrid, wordsOnGrid } from './shared/letter-grid.js';
import { deal } from './shared/poker.js';
import { isDailyOn, nextDailyDay } from './shared/schedule.js';
import { familyDay, previousDay } from './shared/scoring.js';
import { answerOf, makeProblems, problemCount } from './shared/sprint.js';
import { gridWords, questionKey, restingWords, stamp } from './shared/history.js';
import { pickQuestions } from './shared/trivia.js';
import { CATEGORIES } from './shared/trivia-questions.js';

const require = createRequire(import.meta.url);
let clueIndex = null;
const CLUES = () => (clueIndex ??= wordIndex(require('./shared/crossword-clues.json')));
// The same word list the website uses (public/words.txt); only read when a Letter Grid board is made.
const WORDS = () => readFileSync(new URL('./shared/words.txt', import.meta.url), 'utf8').split('\n').filter(Boolean);

/** A Daily Letter Grid board with a fair number of words in it. */
export function makeLetterGrid() {
  const list = WORDS();
  for (;;) {
    const grid = makeGrid(GRID_SIZE);
    const possible = wordsOnGrid(grid, list);
    if (possible.length >= GRID_WORDS[0] && possible.length <= GRID_WORDS[1]) return { grid, possible };
  }
}

/**
 * Each Daily: make() picks the day's puzzle; view() is what the player gets when they start
 * (copied into their dailyPlays doc); finish() scores a play.
 */
const GAMES = {
  dailyCrossword: {
    history: 'crossword',
    make: (used) => makeCrossword(CLUES(), Math.random, restingWords(used)),
    keys: (p) => gridWords(p.grid),
    view: (p) => ({ pattern: blankGrid(p.grid), clues: p.clues }),
    finish: (p, input, late) => {
      const fill = cleanFill(input?.fill);
      const solved = !late && isSolved(p.grid, fill);
      return { play: { fill, solved, answer: p.grid }, score: { solved, words: rightWords(p.grid, fill), total: layout(p.grid).entries.length }, solved };
    },
    points: (r, seconds) => dailyCrosswordPoints(r.solved, seconds),
  },
  dailyTrivia: {
    history: 'trivia',
    make: (used) => ({ questions: pickQuestions(CATEGORIES, TRIVIA_COUNT, Math.random, used) }),
    keys: (p) => p.questions.map((q) => questionKey(q.question)),
    view: (p) => ({ questions: p.questions.map(({ category, question, choices }) => ({ category, question, choices })) }),
    finish: (p, input, late, play) => {
      const picks = (play.picks || []).slice(0, TRIVIA_COUNT);
      const right = picks.filter((c, i) => c === p.questions[i].answer).length;
      return { play: { picks, right, answers: p.questions.map((q) => q.answer) }, score: { right, solved: right === TRIVIA_COUNT }, solved: right === TRIVIA_COUNT };
    },
    points: (r) => dailyTriviaPoints(r.score.right),
  },
  dailySprint: {
    make: () => ({ problems: makeProblems(SPRINT_LEVEL, problemCount(60)) }),
    view: (p) => ({ problems: p.problems }),
    finish: (p, input, late) => {
      const answers = late ? [] : (Array.isArray(input?.answers) ? input.answers : []).slice(0, p.problems.length).map((a) => String(a).slice(0, 6));
      let right = 0;
      let skipped = 0;
      answers.forEach((a, i) => (a === '-' ? skipped++ : Number(a) === answerOf(p.problems[i]) && right++));
      return { play: { answers, right, skipped }, score: { right, skipped }, solved: false };
    },
    points: (r) => dailySprintPoints(r.score.right),
  },
  dailyPoker: {
    make: () => deal(),
    view: (p) => ({ cards: p.cards, community: p.community }),
    finish: (p, input, late) => {
      const r = dailyPokerResult(p.cards, p.community, late ? [] : input?.picks);
      return { play: r, score: { hand: r.hand, best: r.best, category: r.category }, solved: r.points === 5, points: r.points };
    },
    points: (r) => r.points,
  },
  dailyDash: {
    make: () => ({ letter: pickLetter(), categories: pickCategories(DASH_COUNT) }),
    view: (p) => ({ letter: p.letter, categories: p.categories }),
    finish: (p, input, late) => {
      const answers = Array.from({ length: DASH_COUNT }, (_, i) => (late ? '' : String(input?.answers?.[i] ?? '').trim().slice(0, 40)));
      const marks = dashMarks(p.letter, answers);
      // Everyone's answers show on Today's scores, so they go on the score too.
      return { play: { answers, marks }, score: { letter: p.letter, categories: p.categories, answers, marks }, solved: marks.every(Boolean) };
    },
    points: (r) => dailyDashPoints(r.score.marks),
  },
  dailyLetterGrid: {
    make: makeLetterGrid,
    view: (p) => ({ grid: p.grid }),
    finish: (p, input, late, play) => {
      // Too late (the phone was locked or closed)? The words saved while the clock ran still count.
      const { words, total } = letterGridResult(p.possible, late ? play.words : input?.words);
      return { play: { words, total, possible: p.possible }, score: { words: words.length, total }, solved: dailyLetterGridPoints(total) === 5 };
    },
    points: (r) => dailyLetterGridPoints(r.score.total),
  },
};

async function puzzleFor(db, FieldValue, game, day) {
  const { prefix } = NEW_DAILIES[game];
  const g = GAMES[game];
  const ref = db.collection('dailySecrets').doc(`${prefix}_${day}`);
  // Trivia and Crossword skip what the family played recently (contentHistory).
  const historyRef = g.history ? db.collection('contentHistory').doc(g.history) : null;
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) return snap.get('puzzle');
    const used = historyRef ? ((await tx.get(historyRef)).get('used') ?? {}) : {};
    const puzzle = g.make(used);
    tx.set(ref, { puzzle, createdAt: FieldValue.serverTimestamp() });
    if (historyRef) tx.set(historyRef, { used: stamp(g.keys(puzzle)) }, { merge: true });
    return puzzle;
  });
}

/** Handles one dailyPuzzle call for a signed-in family member. */
export async function dailyPuzzle(db, { FieldValue, Timestamp }, uid, name, data) {
  const game = data?.game;
  const g = GAMES[game];
  if (!g) throw new HttpsError('invalid-argument', 'Unknown Daily.');
  const { prefix, seconds: limit, grace } = NEW_DAILIES[game];
  const now = Date.now();
  const today = familyDay(now);
  const action = data?.action;

  if (action === 'start') {
    const playRef = db.collection('dailyPlays').doc(`${prefix}_${today}_${uid}`);
    const existing = await playRef.get();
    if (existing.exists) return { day: today, serverNow: now, done: !!existing.get('done') };
    if (!isDailyOn(game, today)) throw new HttpsError('failed-precondition', `Not today. It's back ${nextDailyDay(game, today)}.`);
    const puzzle = await puzzleFor(db, FieldValue, game, today);
    return db.runTransaction(async (tx) => {
      const play = await tx.get(playRef);
      if (play.exists) return { day: today, serverNow: now, done: !!play.get('done') };
      tx.set(playRef, { uid, name, day: today, game, ...g.view(puzzle), startedAt: Timestamp.fromMillis(now), done: false });
      return { day: today, serverNow: now, done: false };
    });
  }

  // A puzzle started just before midnight can finish just after it.
  const day = data?.day === previousDay(today) ? previousDay(today) : today;
  const playRef = db.collection('dailyPlays').doc(`${prefix}_${day}_${uid}`);
  const scoreRef = db.collection('dailyScores').doc(`${prefix}_${day}_${uid}`);
  const secret = await db.collection('dailySecrets').doc(`${prefix}_${day}`).get();
  const puzzle = secret.get('puzzle');

  return db.runTransaction(async (tx) => {
    const play = await tx.get(playRef);
    if (!play.exists || !puzzle) throw new HttpsError('failed-precondition', 'Start the puzzle first.');
    if (play.get('done')) throw new HttpsError('failed-precondition', 'You already finished today.');
    const startedAt = play.get('startedAt').toMillis();
    const late = now > startedAt + (limit + grace) * 1000;
    const seconds = Math.max(1, Math.min(limit, Math.round((now - startedAt) / 1000)));

    // Daily Trivia: one answer at a time, so you see right or wrong after each question.
    if (game === 'dailyTrivia' && action === 'answer') {
      const picks = play.get('picks') || [];
      const i = Number(data?.i);
      const choice = Number(data?.choice);
      if (i !== picks.length || i >= TRIVIA_COUNT) return { picks, right: null };
      picks.push(!late && Number.isInteger(choice) && choice >= 0 && choice < 4 ? choice : -1);
      tx.update(playRef, { picks });
      if (picks.length < TRIVIA_COUNT) return { picks, right: puzzle.questions[i].answer };
      return { ...finish(tx, { ...play.data(), picks }), right: puzzle.questions[i].answer };
    }

    // Daily Crossword: a full grid is checked; only a solved one finishes your puzzle.
    if (game === 'dailyCrossword' && action === 'check') {
      if (late || !isSolved(puzzle.grid, cleanFill(data?.fill))) return { solved: false };
      return finish(tx, play.data());
    }

    // Daily Letter Grid: words are saved as they're found.
    if (game === 'dailyLetterGrid' && action === 'save') {
      if (!late) tx.update(playRef, { words: letterGridResult(puzzle.possible, data?.words).words });
      return { saved: !late };
    }

    if (action === 'submit') return finish(tx, play.data());
    throw new HttpsError('invalid-argument', 'Unknown action.');

    function finish(tx, playData) {
      const r = g.finish(puzzle, data, late, playData);
      const points = g.points(r, seconds);
      tx.set(playRef, { ...r.play, points, seconds, late, done: true, finishedAt: FieldValue.serverTimestamp() }, { merge: true });
      tx.set(scoreRef, { uid, name, day, month: day.slice(0, 7), game, ...r.score, solved: !!r.solved, points, seconds, finishedAt: FieldValue.serverTimestamp() });
      return { done: true, points, seconds, ...r.play };
    }
  });
}
