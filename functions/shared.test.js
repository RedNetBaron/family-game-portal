import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markGuess } from './shared/dailyword.js';
import { dailyWordPoints, familyDay, familyStandings, placements, previousDay, previousMonth, standings } from './shared/scoring.js';

test('markGuess basics and repeated letters', () => {
  assert.equal(markGuess('crane', 'crane'), 'ccccc');
  assert.equal(markGuess('nacre', 'crane'), 'ppppc');
  assert.equal(markGuess('speed', 'abide'), 'aapap');
  assert.equal(markGuess('lolly', 'hello'), 'apcca');
  assert.equal(markGuess('allee', 'apple'), 'cpaac');
});

test('placements with ties and solo games', () => {
  const p = placements([{ uid: 'a', name: 'A', score: 10 }, { uid: 'b', name: 'B', score: 10 }, { uid: 'c', name: 'C', score: 3 }, { uid: 'd', name: 'D', score: 1 }]);
  assert.deepEqual([p.a.place, p.b.place, p.c.place, p.d.place], [1, 1, 3, 4]);
  assert.deepEqual([p.a.points, p.b.points, p.c.points, p.d.points], [5, 5, 2, 1]);
  assert.equal(placements([{ uid: 'a', name: 'A', score: 99 }]).a.points, 1);
});

test('daily word points', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((n) => dailyWordPoints(true, n)), [5, 5, 4, 3, 2, 2]);
  assert.equal(dailyWordPoints(false, 6), 1);
});

test('dates in family time zone', () => {
  assert.equal(familyDay(Date.UTC(2026, 10, 25, 4, 0)), '2026-11-24'); // 10 PM Central
  assert.equal(previousDay('2026-03-01'), '2026-02-28');
  assert.equal(previousMonth('2026-01'), '2025-12');
});

test('standings cap best 3 games per day and add daily word', () => {
  const g = (day, pts) => ({ type: 'trivia', day, placements: { a: { name: 'Anna', place: 1, score: 1, points: pts } } });
  const results = [g('d1', 5), g('d1', 5), g('d1', 5), g('d1', 5), g('d2', 3)];
  const daily = [{ uid: 'a', name: 'Anna', day: 'd1', points: 4, solved: true }, { uid: 'b', name: 'Ben', day: 'd1', points: 5, solved: true }];
  const all = standings(results, daily);
  assert.equal(all[0].uid, 'a');
  assert.equal(all[0].points, 15 + 3 + 4);
  assert.equal(all[1].points, 5);
  assert.equal(standings(results, daily, 'dailyWord')[0].uid, 'b');
  assert.equal(standings(results, daily, 'letterGrid').length, 0);
});

test('standings split daily boards', async () => {
  const daily = [
    { uid: 'a', name: 'A', day: '2026-11-25', points: 5, solved: true },
    { uid: 'a', name: 'A', day: '2026-11-25', points: 4, solved: false, game: 'dailyTarget' },
    { uid: 'b', name: 'B', day: '2026-11-25', points: 5, solved: true, game: 'dailyTarget' },
  ];
  assert.deepEqual(standings([], daily, 'overall').map((r) => [r.uid, r.points]), [['a', 9], ['b', 5]]);
  assert.deepEqual(standings([], daily, 'dailyWord').map((r) => [r.uid, r.points]), [['a', 5]]);
  assert.deepEqual(standings([], daily, 'dailyTarget').map((r) => [r.uid, r.points, r.wins]), [['b', 5, 1], ['a', 4, 0]]);
});

test('family standings average only members who played', () => {
  const rows = [
    { uid: 'a', name: 'A', points: 40, games: 8 },
    { uid: 'b', name: 'B', points: 20, games: 4 },
    { uid: 'c', name: 'C', points: 6, games: 2 },
    { uid: 'x', name: 'X', points: 25, games: 5 },
    { uid: 'y', name: 'Y', points: 10, games: 2 },
  ];
  const fams = familyStandings(rows, [
    { name: 'Big', uids: ['a', 'b', 'c', 'd'] }, // d never played: left out
    { name: 'Small', uids: ['x', 'y'] },
    { name: 'Empty', uids: ['z'] },
  ]);
  assert.deepEqual(fams.map((f) => [f.name, f.avg, f.players, f.size, f.total, f.place]), [
    ['Big', 22, 3, 4, 66, 1],
    ['Small', 17.5, 2, 2, 35, 2],
    ['Empty', 0, 0, 1, 0, 3],
  ]);
  assert.deepEqual(fams[0].members.map((m) => m.uid), ['a', 'b', 'c']);
  const tie = familyStandings([{ uid: 'a', name: 'A', points: 10, games: 1 }, { uid: 'b', name: 'B', points: 10, games: 1 }], [{ name: 'P', uids: ['a'] }, { name: 'Q', uids: ['b'] }]);
  assert.deepEqual(tie.map((f) => f.place), [1, 1]);
  assert.deepEqual(familyStandings(rows, undefined), []);
});
