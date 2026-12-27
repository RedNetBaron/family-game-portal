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

test('word ladder: puzzles, checking and points', async () => {
  const { createRequire } = await import('node:module');
  const L = await import('./shared/ladder.js');
  const lists = L.wordLists(createRequire(import.meta.url)('./shared/ladder-words.json'));
  assert.equal(L.oneApart('cold', 'cord'), true);
  assert.equal(L.oneApart('cold', 'cold'), false);
  assert.equal(L.oneApart('cold', 'card'), false);
  for (const len of L.LENGTHS) {
    let seed = len * 7 + 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 5; i++) {
      const p = L.makeLadder(lists, len, rand);
      const [lo, hi] = L.PAR_RANGE[len];
      assert.ok(p.par >= lo && p.par <= hi, `${p.start}->${p.end} par ${p.par}`);
      assert.equal(L.parOf(lists, p.start, p.end), p.par);
      const path = L.shortestLadder(lists, p.start, p.end);
      assert.equal(path.length - 1, p.par);
      path.slice(1).forEach((w, j) => assert.ok(lists.common[len].has(w) && L.oneApart(path[j], w)));
      const r = L.replayLadder(lists, p.start, p.end, path.slice(1));
      assert.deepEqual([r.solved, r.steps], [true, p.par]);
    }
  }
  // cold > cord > card > ward > warm
  const r = L.replayLadder(lists, 'cold', 'warm', ['cord', 'card', 'ward', 'warm', 'worm']);
  assert.deepEqual(r, { words: ['cord', 'card', 'ward', 'warm'], solved: true, steps: 4 });
  const bad = L.replayLadder(lists, 'cold', 'warm', ['cord', 'xqrd', 'ward']);
  assert.deepEqual([bad.solved, bad.steps], [false, 1]);
  assert.equal(L.replayLadder(lists, 'cold', 'warm', ['card']).steps, 0);
  assert.deepEqual(L.decodeRound(L.encodeRound(['cord', 'card'], 12345.6)), { words: ['cord', 'card'], ms: 12346 });
  assert.deepEqual(L.decodeRound(L.encodeRound([], null)), { words: [], ms: null });
  assert.equal(L.roundPoints(true, 4, 4, 0, 60), 15);
  assert.equal(L.roundPoints(true, 5, 4, 60000, 60), 7);
  assert.equal(L.roundPoints(true, 9, 4, 30000, 60), 6);
  assert.equal(L.roundPoints(false, 2, 4, null, 60), 0);
  assert.deepEqual([4, 5, 6, 9].map((s) => L.dailyLadderPoints(true, s, 4)), [5, 4, 3, 2]);
  assert.equal(L.dailyLadderPoints(false, 3, 4), 1);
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

test('weekly schedule: 3 Dailies and 6 games a day, Sunday as Brian set it', async () => {
  const S = await import('./shared/schedule.js');
  const { NEW_DAILIES } = await import('./shared/dailies.js');
  const { DAILY_GAMES } = await import('./shared/scoring.js');
  assert.deepEqual(S.dailiesFor('2026-12-06'), ['dailyWord', 'dailyLadder', 'dailyCrossword']); // a Sunday
  assert.equal(S.weekday('2026-12-07'), 1);
  const matching = { dailyWord: 'wordGuess', dailyLadder: 'wordLadder', dailyCrossword: 'miniCrossword', dailyTrivia: 'trivia', dailyDash: 'categoryDash', dailySprint: 'mathSprint', dailyPoker: 'memoryPoker', dailyCubes: 'cubeCount', dailyTarget: 'numberTarget', dailyLetterGrid: 'letterGrid' };
  const counts = {};
  S.DAILY_WEEK.forEach((dailies, w) => {
    assert.equal(new Set(dailies).size, 3);
    const games = S.GAMES_WEEK[w];
    assert.equal(new Set(games).size, 6);
    games.forEach((g) => assert.ok(S.ANYTIME_GAMES.includes(g), g));
    dailies.forEach((d) => {
      assert.ok(DAILY_GAMES.includes(d) || NEW_DAILIES[d], d);
      assert.ok(!games.includes(matching[d]), `${d} and its game on day ${w}`);
      counts[d] = (counts[d] || 0) + 1;
    });
  });
  assert.equal(Object.keys(counts).length, 10);
  assert.deepEqual(S.dailiesFor('2026-12-29'), ['dailyLetterGrid', 'dailyCrossword', 'dailySprint']); // a Tuesday
  assert.deepEqual(S.dailiesFor('2027-01-01'), ['dailyWord', 'dailyLetterGrid', 'dailyDash']); // a Friday
  // Every anytime game is on the Games tab at least 3 days a week.
  S.ANYTIME_GAMES.forEach((g) => assert.ok(S.GAMES_WEEK.filter((d) => d.includes(g)).length >= 3, g));
  Object.values(counts).forEach((n) => assert.ok(n === 2 || n === 3));
  assert.equal(S.nextDailyDay('dailyCubes', '2026-12-06'), 'Thursday');
  assert.equal(S.nextDailyDay('dailyTarget', '2026-12-06'), 'tomorrow');
});

test('mini crossword: grids are real words, all different, with a clue each', async () => {
  const { createRequire } = await import('node:module');
  const X = await import('./shared/crossword.js');
  const index = X.wordIndex(createRequire(import.meta.url)('./shared/crossword-clues.json'));
  for (let n = 0; n < 30; n++) {
    const p = X.makeCrossword(index);
    const { entries } = X.layout(p.grid);
    assert.equal(p.clues.length, entries.length);
    const words = entries.map((e) => X.wordAt(p.grid, e));
    assert.equal(new Set(words).size, words.length);
    words.forEach((w, i) => assert.ok(index.clues[w].includes(p.clues[i])));
    assert.ok(X.isSolved(p.grid, p.grid.map((r) => r.replace(/#/g, ' '))));
    assert.equal(X.isSolved(p.grid, X.blankGrid(p.grid)), false);
    assert.equal(X.layout(X.blankGrid(p.grid)).entries.length, entries.length);
  }
  assert.deepEqual(X.cleanFill(['AB', null, 'xyz12']), ['ab   ', '     ', 'xyz  ', '     ', '     ']);
  assert.equal(X.dailyCrosswordPoints(true, 45), 5);
  assert.equal(X.dailyCrosswordPoints(true, 300), 2);
  assert.equal(X.dailyCrosswordPoints(false, 30), 1);
});

test('history: crossword skips resting words, trivia plays unseen questions first', async () => {
  const { createRequire } = await import('node:module');
  const X = await import('./shared/crossword.js');
  const H = await import('./shared/history.js');
  const T = await import('./shared/trivia.js');
  const { BANK } = await import('./shared/trivia-questions.js');
  const index = X.wordIndex(createRequire(import.meta.url)('./shared/crossword-clues.json'));
  const now = Date.parse('2027-01-10');
  const used = { ten: now - 3 * 864e5, yes: now - 10 * 864e5, red: now - 30 * 864e5 };
  const [three, one, two] = H.restingWords(used, now);
  assert.deepEqual([...three].sort(), ['ten', 'yes']);
  assert.deepEqual([...one], ['ten']);
  assert.equal(two.size, 0);
  const avoid = new Set(['ten', 'yes', 'red', 'men', 'area', 'ears', 'earn', 'treat']);
  for (let n = 0; n < 20; n++) {
    const p = X.makeCrossword(index, Math.random, [avoid]);
    assert.ok(H.gridWords(p.grid).every((w) => !avoid.has(w)));
  }
  assert.deepEqual(H.gridWords(['ab#cd', 'efghi', 'jklmn', 'opqrs', 'tuvwx']).slice(0, 4), ['efghi', 'jklmn', 'opqrs', 'tuvwx']);
  assert.equal(H.questionKey('What is 2+2?'), H.questionKey('What is 2+2?'));
  // Everything in Geography but 3 questions has been played: those 3 come first.
  const geo = BANK.Geography.map((q) => q[0]);
  const seen = Object.fromEntries(geo.slice(3).map((q) => [H.questionKey(q), now]));
  const picked = T.pickQuestions(['Geography'], 3, Math.random, seen).map((q) => q.question).sort();
  assert.deepEqual(picked, geo.slice(0, 3).sort());
  // Then the ones played longest ago.
  seen[H.questionKey(geo[0])] = 1; seen[H.questionKey(geo[1])] = now; seen[H.questionKey(geo[2])] = now;
  assert.equal(T.pickQuestions(['Geography'], 1, Math.random, seen)[0].question, geo[0]);
});

test('new Dailies: points stay between 1 and 5', async () => {
  const D = await import('./shared/dailies.js');
  assert.equal(D.dailyTriviaPoints(0), 1);
  assert.equal(D.dailyTriviaPoints(5), 5);
  assert.equal(D.dailySprintPoints(22), 5);
  assert.equal(D.dailySprintPoints(12), 3);
  assert.equal(D.dailySprintPoints(0), 1);
  assert.deepEqual(D.dashMarks('b', ['Banana', 'apple', 'the Bahamas', 'banana', '']), [true, false, true, false, false]);
  assert.equal(D.dailyDashPoints([false, false, false, false, false]), 1);
  const cards = ['AS', 'AH', '2C', '7D', '9S', 'KD', '3H', '4C', '5S', '6H', '8D', 'TC', 'JH', 'QS', '2D', '3C'];
  const community = ['AD', 'KS', '9H'];
  const best = D.dailyPokerResult(cards, community, [0, 1]);
  assert.equal(best.points, 5);
  assert.equal(D.dailyPokerResult(cards, community, [0]).points, 1);
  assert.ok(D.dailyPokerResult(cards, community, [2, 3]).points <= 2);
});

test('daily letter grid: fair boards, and only real words on the board count', async () => {
  const D = await import('./shared/dailies.js');
  const { findPath } = await import('./shared/letter-grid.js');
  const { makeLetterGrid } = await import('./daily-puzzles.js');
  const { grid, possible } = makeLetterGrid();
  assert.equal(grid.length, 25);
  assert.ok(possible.length >= D.GRID_WORDS[0] && possible.length <= D.GRID_WORDS[1]);
  possible.forEach((w) => assert.ok(findPath(grid, w), w));
  // Repeats, made-up words and junk score nothing.
  assert.deepEqual(D.letterGridResult(['crates', 'cat'], ['cat', 'CAT', 'zzz', 'crates', 7]), { words: ['cat', 'crates'], total: 4 });
  assert.deepEqual(D.letterGridResult(['cat'], undefined), { words: [], total: 0 });
  assert.deepEqual([0, 4, 5, 15, 25, 39, 40].map(D.dailyLetterGridPoints), [1, 1, 2, 3, 4, 4, 5]);
});

test('the server and the website use the same Letter Grid word list', async () => {
  const { readFileSync } = await import('node:fs');
  assert.ok(readFileSync(new URL('./shared/words.txt', import.meta.url)).equals(readFileSync(new URL('../public/words.txt', import.meta.url))));
});
