import assert from 'node:assert/strict';
import { countCubes, dailyCubesPoints, hiddenCubes, isFair, LEVEL_RULES, LEVELS, makePile, parsePile, roundPoints } from '../../../functions/shared/cubes.js';
import { decodeRound, encodeRound, roundSeconds, scoreCubeCount } from './logic';

// Hidden cubes: only ones with a cube on top and on all four sides.
assert.equal(countCubes('121/232/121'), 15);
assert.deepEqual(hiddenCubes('121/232/121'), ['1,1,0', '1,1,1']);
assert.equal(hiddenCubes('22/22').length, 0);

// Fair piles: no pits, no enclosed holes, all one piece.
assert.equal(isFair(parsePile('333/313/333')), false);
assert.equal(isFair(parsePile('333/303/333')), false);
assert.equal(isFair(parsePile('10/01')), false);
assert.equal(isFair(parsePile('121/232/121')), true);

// Every generated pile meets its level's rules.
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (const level of LEVELS) {
  const L = LEVEL_RULES[level];
  for (let i = 0; i < 300; i++) {
    const p = makePile(level, rand);
    const h = parsePile(p);
    const n = countCubes(p);
    const hid = hiddenCubes(p).length;
    assert.ok(n >= L.total[0] && n <= L.total[1], `${level} ${p} has ${n}`);
    assert.ok(hid >= L.hidden[0] && hid <= L.hidden[1], `${level} ${p} hides ${hid}`);
    assert.ok(Math.max(...h.flat()) <= L.maxH, `${level} ${p} too tall`);
    assert.ok(isFair(h), `${level} ${p} not fair`);
  }
}

// Points.
assert.equal(roundPoints(21, 21, 0, 30), 15);
assert.equal(roundPoints(21, 21, 30_000, 30), 10);
assert.equal(roundPoints(20, 21, 1000, 30), 6);
assert.equal(roundPoints(23, 21, 1000, 30), 3);
assert.equal(roundPoints(24, 21, 1000, 30), 0);
assert.equal(roundPoints(null, 21, 0, 30), 0);
assert.deepEqual([0, 1, 2, 5, 6].map((d) => dailyCubesPoints(30 + d, 30)), [5, 4, 3, 2, 1]);
assert.equal(dailyCubesPoints(null, 30), 1);

assert.equal(encodeRound(null, 500), '');
assert.deepEqual(decodeRound(encodeRound(19, 7123.4)), { guess: 19, ms: 7123 });
assert.equal(roundSeconds(1, 20), 30);
assert.equal(roundSeconds(3, 30), 108);

const s = scoreCubeCount(['121/232/121', '22/22'], 30, [
  { uid: 'a', name: 'A', rounds: ['15:0', '7:0'] },
  { uid: 'b', name: 'B', rounds: ['14:0', ''] },
  { uid: 'c', name: 'C', rounds: ['15:30000'] },
]);
assert.deepEqual(s.map((x) => [x.uid, x.score, x.exact]), [['a', 21, 1], ['c', 10, 1], ['b', 6, 0]]);
console.log('cube count logic ok');
