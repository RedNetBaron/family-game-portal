import assert from 'node:assert/strict';
import answers from '../../../functions/shared/dailyword-answers.json';
import valid from '../../../functions/shared/dailyword-valid.json';
import { decodeRound, encodeRound, guessPoints, markGuess, pickWords, replayRound } from '../../../functions/shared/wordguess.js';
import { roundSeconds, scoreWordGuess } from './logic';

const set = new Set<string>(valid);
assert.equal(markGuess('crane', 'cream'), 'ccpap');
assert.deepEqual(decodeRound(encodeRound(['crane', 'cream'], 12345)), { guesses: ['crane', 'cream'], ms: 12345 });
assert.deepEqual(decodeRound(encodeRound(['crane'], null)), { guesses: ['crane'], ms: null });
assert.equal(guessPoints(1), 10);
assert.equal(guessPoints(6), 2);

// Junk guesses are ignored, and play stops at the right word.
const r = replayRound(set, 'cream', ['zzzzz', 'crane', 'cream', 'crane']);
assert.deepEqual(r.guesses, ['crane', 'cream']);
assert.equal(r.solved, true);

const words = ['cream'];
const s = scoreWordGuess(set, words, 120, [
  { uid: 'a', name: 'A', rounds: [encodeRound(['crane', 'cream'], 60000)] },
  { uid: 'b', name: 'B', rounds: [encodeRound(['crane', 'creed', 'cream'], 0)] },
  { uid: 'c', name: 'C', rounds: [encodeRound(['house', 'mouse', 'louse', 'rouse', 'douse', 'souse'], null)] },
]);
// A: 2 guesses = 10 + half the time left = 3 (rounded) → 13. B: 3 guesses = 8 + 5 → 13. C: not solved → 0.
assert.deepEqual(s.map((x) => [x.uid, x.score, x.solved]), [['a', 13, 1], ['b', 13, 1], ['c', 0, 0]]);

const picked = pickWords(answers as string[], 5);
assert.equal(new Set(picked).size, 5);
assert.ok(picked.every((w) => set.has(w)));
assert.equal(roundSeconds(3, 180), 555);
console.log('word guess logic ok');
