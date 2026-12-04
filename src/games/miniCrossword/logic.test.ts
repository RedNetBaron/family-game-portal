import assert from 'node:assert/strict';
import { makeCrossword, wordIndex } from '../../../functions/shared/crossword.js';
import clues from '../../../functions/shared/crossword-clues.json';
import { decodeRound, encodeRound, roundResult, scoreMiniCrossword } from './logic';

const index = wordIndex(clues as Record<string, string>);
const p = makeCrossword(index);
const solved = p.grid.map((r) => r.replace(/#/g, ' '));

// Round entries survive a round trip.
const e = encodeRound(solved, 42_000);
assert.deepEqual(decodeRound(e), { fill: solved, ms: 42_000 });
assert.deepEqual(decodeRound(encodeRound(['ab'], null)).ms, null);

// Solved fast scores 10 + speed; unsolved scores 1 per right word (max 5); nothing = 0.
const fast = roundResult(p, encodeRound(solved, 1000), 180);
assert.equal(fast.solved, true);
assert.ok(fast.points >= 14 && fast.points <= 15);
const slow = roundResult(p, encodeRound(solved, 179_000), 180);
assert.equal(slow.points, 10);
const blank = roundResult(p, encodeRound([], null), 180);
assert.equal(blank.points, 0);
assert.equal(roundResult(p, undefined, 180).points, 0);
// A full grid that was never marked solved (time ran out) still gets word credit, not the solve bonus.
assert.equal(roundResult(p, encodeRound(solved, null), 180).points, 5);

const standings = scoreMiniCrossword([p], 180, [
  { uid: 'a', name: 'A', rounds: [encodeRound(solved, 30_000)] },
  { uid: 'b', name: 'B', rounds: [encodeRound([], null)] },
]);
assert.equal(standings[0].uid, 'a');
assert.equal(standings[0].solved, 1);
console.log('mini crossword logic ok');
