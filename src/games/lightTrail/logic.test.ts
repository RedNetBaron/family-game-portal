import assert from 'node:assert/strict';
import {
  answerMs, decodeScore, DROP_MS, encodeScore, isLastStanding, livePlayers, makeTrail, MAX_TRAIL,
  roundAt, roundOffset, SPEEDS, stepMs, totalSeconds, watchMs,
} from './logic';

// Trails: right length, only the four buttons, never three in a row, and all four show up.
for (let i = 0; i < 500; i++) {
  const t = makeTrail();
  assert.equal(t.length, MAX_TRAIL);
  assert.ok(t.every((p) => p >= 0 && p <= 3 && Number.isInteger(p)));
  assert.ok(!t.some((p, k) => k >= 2 && t[k - 1] === p && t[k - 2] === p));
}
assert.equal(new Set(Array.from({ length: 20 }, () => makeTrail()).flat()).size, 4);

for (const s of SPEEDS) {
  // Speeds up, but never past 3 flashes a second.
  for (let n = 1; n <= MAX_TRAIL; n++) {
    assert.ok(stepMs(s, n) >= 334);
    assert.ok(n === 1 || stepMs(s, n) <= stepMs(s, n - 1));
    // The round on screen matches its start and its last moment.
    assert.equal(roundAt(s, roundOffset(s, n)), n);
    assert.equal(roundAt(s, roundOffset(s, n + 1) - 1), n);
  }
  // The security rules allow games of 30 to 1800 seconds.
  assert.ok(totalSeconds(s) >= 30 && totalSeconds(s) <= 1800, `${s} ${totalSeconds(s)}`);
}
assert.ok(stepMs('relaxed', 5) > stepMs('normal', 5) && stepMs('normal', 5) > stepMs('fast', 5));

assert.equal(decodeScore(encodeScore(7)), 7);
assert.equal(decodeScore([]), 0);
assert.equal(decodeScore(undefined), 0);
assert.equal(decodeScore(['x']), 0);
assert.equal(decodeScore(['999']), 0);

// Live: who's in, who's out, and the last one standing.
const players = { a: 'A', b: 'B', c: 'C' };
const play = (uid: string, score: number, done = false) => ({ uid, words: encodeScore(score), submittedAt: done ? 1 : null });
const during5 = roundOffset('normal', 5) + 1000;
let rows = livePlayers(players, [play('a', 4), play('b', 3, true), play('c', 4)], 'normal', during5);
assert.deepEqual(rows.map((r) => r.out), [false, true, false]);
assert.equal(isLastStanding(rows, 'a'), false);
// C misses round 5, A hasn't finished it yet: A must finish it to win.
rows = livePlayers(players, [play('a', 4), play('b', 3, true), play('c', 4, true)], 'normal', during5);
assert.equal(isLastStanding(rows, 'a'), false);
rows = livePlayers(players, [play('a', 5), play('b', 3, true), play('c', 4, true)], 'normal', during5);
assert.equal(isLastStanding(rows, 'a'), true);
assert.equal(isLastStanding(rows, 'c'), false);
// Nobody counts as gone until their round has closed and the grace time has passed.
const closes1 = watchMs('normal', 1) + answerMs(1);
assert.equal(livePlayers({ a: 'A' }, [], 'normal', closes1 + DROP_MS - 1)[0].out, false);
assert.equal(livePlayers({ a: 'A' }, [], 'normal', closes1 + DROP_MS + 1)[0].out, true);
// Playing alone never ends early.
assert.equal(isLastStanding(livePlayers({ a: 'A' }, [play('a', 3)], 'normal', 0), 'a'), false);

console.log('lightTrail logic ok');
