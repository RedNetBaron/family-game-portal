import assert from 'node:assert/strict';
import json from '../../../functions/shared/ladder-words.json';
import { encodeRound, wordLists } from '../../../functions/shared/ladder.js';
import { roundSeconds, scoreWordLadder } from './logic';

const lists = wordLists(json);
const puzzles = [{ start: 'cold', end: 'warm', par: 4 }];
const s = scoreWordLadder(lists, puzzles, 60, [
  { uid: 'a', name: 'A', rounds: [encodeRound(['cord', 'card', 'ward', 'warm'], 30000)] },
  { uid: 'b', name: 'B', rounds: [encodeRound(['cord', 'card'], null)] },
  { uid: 'c', name: 'C', rounds: [encodeRound(['bold', 'bolt', 'boat', 'bout'], null)] },
]);
assert.deepEqual(s.map((x) => [x.uid, x.score, x.solved, x.atPar]), [['a', 13, 1, 1], ['b', 0, 0, 0], ['c', 0, 0, 0]]);
assert.equal(roundSeconds(3, 90), 285);
console.log('word ladder logic ok');
