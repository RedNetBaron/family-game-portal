import assert from 'node:assert/strict';
import { placements } from '../../../functions/shared/scoring.js';
import { bestHand, CATEGORY_NAMES, deal, evaluate, picksOf, rankHands } from './logic';

const h = (s: string) => evaluate(s.split(' '));
const names = [
  ['AS KS QS JS TS', 'Royal flush', 9],
  ['5H 4H 3H 2H AH', 'Straight flush, five high', 9],
  ['KD KS KC KH 9C', 'Four kings', 8],
  ['KD KS KC 9H 9C', 'Full house, kings over nines', 7],
  ['AH 4H 9H KH 2H', 'Flush, ace high', 6],
  ['AC KH QS JH TD', 'Straight, ace high', 5],
  ['AC 2H 3S 4H 5D', 'Straight, five high', 5],
  ['QD QC QS JH TD', 'Three queens', 4],
  ['KD KC 9S 9H 2D', 'Two pair, kings and nines', 3],
  ['QC 5D QS JH TD', 'Pair of queens', 2],
  ['AC 7D QS JH TD', 'High card, ace', 1],
] as const;
for (const [cards, name, cat] of names) {
  assert.equal(h(cards).name, name, cards);
  assert.equal(h(cards).category, cat, cards);
}
// Each category beats the one below it.
for (let i = 1; i < names.length; i++) {
  if (names[i][2] < names[i - 1][2]) assert.ok(h(names[i - 1][0]).score > h(names[i][0]).score, names[i][0]);
}
// Kickers and ties.
assert.ok(h('AC KH QS JH TD').score > h('KC 9S QS JH TD').score, 'ace-high straight beats king-high');
assert.ok(h('AC 2H 3S 4H 5D').score < h('6C 2H 3S 4H 5D').score, 'wheel is the lowest straight');
assert.ok(h('QC AD QS JH TD').score > h('QC 5D QS JH TD').score, 'pair kicker');
assert.ok(h('KD KC 9S 9H AD').score > h('KD KC 9S 9H 2D').score, 'two pair kicker');
assert.equal(h('AC KH QS JH TD').score, h('AD KC QS JH TD').score, 'same hand, different suits ties');

// Picks.
assert.deepEqual(picksOf(['3', '3', '20', 'x', '7', '9']), [3, 7]);
assert.deepEqual(picksOf(['4']), [4]);

// Ranking with a tie: 1, 1, 3, 4, and the scoreboard's placements agree.
const cards = ['AC', '7S', 'QD', '3H', '9S', 'KH', '5D', 'JC', '2S', 'QC', 'AD', '8C', '6H', '4D', 'KC', '9H'];
const community = ['QS', 'JH', 'TD'];
const plays = [
  { uid: 'gm', name: 'GameMaster', words: ['0', '5'] },
  { uid: 'so', name: 'Sonjon', words: ['5', '0'] },
  { uid: 'kt', name: 'KT', words: ['14', '4'] },
  { uid: 'bb', name: 'BB', words: ['9', '6'] },
  { uid: 'nn', name: 'Nat', words: ['9'] },
];
const ranked = rankHands(cards, community, plays);
assert.deepEqual(ranked.map((r) => [r.uid, r.place, r.hand.name]), [
  ['gm', 1, 'Straight, ace high'],
  ['so', 1, 'Straight, ace high'],
  ['kt', 3, 'Straight, king high'],
  ['bb', 4, 'Pair of queens'],
  ['nn', 5, "No hand (didn't pick 2 cards)"],
]);
const pl = placements(ranked.map((r) => ({ uid: r.uid, name: r.name, score: r.hand.score })));
assert.deepEqual(['gm', 'so', 'kt', 'bb', 'nn'].map((u) => [pl[u].place, pl[u].points]), [[1, 5], [1, 5], [3, 2], [4, 1], [5, 1]]);

// Deals: 19 different cards.
for (let i = 0; i < 200; i++) {
  const d = deal();
  assert.equal(new Set([...d.cards, ...d.community]).size, 19);
}
// Practice target: the best 2 of the 16 with the community cards.
{
  const cards = ['2C', '7D', 'KH', 'KS', '9C', '3D', '4S', '5H', 'JD', 'QC', '8S', '6D', 'TC', '2H', '3S', 'AD'];
  const best = bestHand(cards, ['KD', '9S', '2S']);
  assert.equal(CATEGORY_NAMES[best.hand.category], 'Three of a kind');
  assert.deepEqual(best.picks, [2, 3]);
  for (let i = 0; i < 50; i++) {
    const d = deal();
    const b = bestHand(d.cards, d.community);
    assert.ok(b.hand.category >= 2, 'with 16 cards a pair is always possible');
  }
}
console.log('memory poker logic ok');
