import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dailyWinnerText, pickDailyWinners } from './daily-winner.js';

const s = (uid, points, game) => ({ uid, name: uid.toUpperCase(), points, ...(game ? { game } : {}) });

test('daily winner: highest total across the three Dailies', () => {
  // b has the best single scores, a the best total.
  const r = pickDailyWinners([s('b', 5, 'dailyLadder'), s('b', 5), s('a', 4, 'dailyDash'), s('a', 3), s('a', 4, 'dailyLadder'), s('c', 1)]);
  assert.equal(r.points, 11);
  assert.deepEqual(r.winners.map((w) => w.uid), ['a']);
  assert.equal(
    dailyWinnerText('2026-12-25', r),
    "🌟 Friday's Daily Winner: A with 11 points! (Daily Word 3, Daily Ladder 4, Daily Dash 4) New Dailies are up. Good luck!",
  );
});

test('daily winner: ties share the win', () => {
  const two = pickDailyWinners([s('b', 5), s('a', 5), s('c', 4)]);
  assert.deepEqual(two.winners.map((w) => w.uid), ['a', 'b']);
  assert.match(dailyWinnerText('2026-12-27', two), /^🌟 Sunday's Daily Winners: A and B, tied with 5 points each!/);
  const three = pickDailyWinners([s('b', 1), s('a', 1), s('c', 1)]);
  assert.match(dailyWinnerText('2026-12-28', three), /A, B and C, tied with 1 point each!/);
});

test('daily winner: nobody played', () => {
  assert.equal(pickDailyWinners([]), null);
});
