// Memory Poker: everyone memorizes the same 16 cards, then picks 2 of them (face down)
// to go with 3 community cards. Best 5-card poker hand wins.
//
// A card is rank + suit: 'AS' (ace of spades), 'TD' (ten of diamonds), '9H', '2C'.

export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
export const SUITS = ['S', 'H', 'D', 'C'];
export const GRID_SIZE = 16;
export const COMMUNITY_SIZE = 3;
export const PICKS = 2;

/** Time to memorize (seconds). */
export const LOOK_PRESETS = [20, 30, 45];
/** Time to pick (seconds). "No limit" is stored as NO_LIMIT. */
export const PICK_PRESETS = [15, 30];
export const NO_LIMIT = 600;

export const SUIT_SYMBOL: Record<string, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const rankOf = (c: string) => c.slice(0, -1);
export const suitOf = (c: string) => c.slice(-1);
export const isRed = (c: string) => suitOf(c) === 'H' || suitOf(c) === 'D';
/** 'TD' -> '10' for display. */
export const rankLabel = (c: string) => (rankOf(c) === 'T' ? '10' : rankOf(c));
export const cardLabel = (c: string) => rankLabel(c) + SUIT_SYMBOL[suitOf(c)];

const value = (c: string) => RANKS.indexOf(rankOf(c)) + 2;

/** A fresh deal: 16 cards for the grid and 3 different community cards. */
export function deal(rand = Math.random): { cards: string[]; community: string[] } {
  const deck = RANKS.flatMap((r) => SUITS.map((s) => r + s));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return { cards: deck.slice(0, GRID_SIZE), community: deck.slice(GRID_SIZE, GRID_SIZE + COMMUNITY_SIZE) };
}

const NAMES: Record<number, [string, string]> = {
  2: ['two', 'twos'], 3: ['three', 'threes'], 4: ['four', 'fours'], 5: ['five', 'fives'], 6: ['six', 'sixes'],
  7: ['seven', 'sevens'], 8: ['eight', 'eights'], 9: ['nine', 'nines'], 10: ['ten', 'tens'], 11: ['jack', 'jacks'],
  12: ['queen', 'queens'], 13: ['king', 'kings'], 14: ['ace', 'aces'],
};
const one = (v: number) => NAMES[v][0];
const many = (v: number) => NAMES[v][1];

export type Hand = {
  /** 1 high card … 9 straight flush. */
  category: number;
  /** Higher is better; equal scores are a tie. 0 = no hand. */
  score: number;
  name: string;
};

export const NO_HAND: Hand = { category: 0, score: 0, name: "No hand (didn't pick 2 cards)" };

/** Rates exactly 5 cards. */
export function evaluate(cards: string[]): Hand {
  if (cards.length !== 5) return NO_HAND;
  const vals = cards.map(value);
  const counts = new Map<number, number>();
  vals.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  // Ranks ordered by how many of each, then by rank: [K,K,K,9,9] -> [13, 9].
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const order = groups.map(([v]) => v);
  const shape = groups.map(([, n]) => n).join('');
  const flush = cards.every((c) => suitOf(c) === suitOf(cards[0]));
  const desc = [...vals].sort((a, b) => b - a);
  let straightHigh = 0;
  if (counts.size === 5) {
    if (desc[0] - desc[4] === 4) straightHigh = desc[0];
    else if (desc.join() === '14,5,4,3,2') straightHigh = 5; // A-2-3-4-5
  }

  let category: number;
  let tie: number[];
  let name: string;
  if (straightHigh && flush) {
    category = 9; tie = [straightHigh];
    name = straightHigh === 14 ? 'Royal flush' : `Straight flush, ${one(straightHigh)} high`;
  } else if (shape === '41') {
    category = 8; tie = order; name = `Four ${many(order[0])}`;
  } else if (shape === '32') {
    category = 7; tie = order; name = `Full house, ${many(order[0])} over ${many(order[1])}`;
  } else if (flush) {
    category = 6; tie = desc; name = `Flush, ${one(desc[0])} high`;
  } else if (straightHigh) {
    category = 5; tie = [straightHigh]; name = `Straight, ${one(straightHigh)} high`;
  } else if (shape === '311') {
    category = 4; tie = order; name = `Three ${many(order[0])}`;
  } else if (shape === '221') {
    category = 3; tie = order; name = `Two pair, ${many(order[0])} and ${many(order[1])}`;
  } else if (shape === '2111') {
    category = 2; tie = order; name = `Pair of ${many(order[0])}`;
  } else {
    category = 1; tie = desc; name = `High card, ${one(desc[0])}`;
  }
  const score = [category, ...tie, 0, 0, 0, 0, 0].slice(0, 6).reduce((s, v) => s * 15 + v, 0);
  return { category, score, name };
}

/** A play's picks are card positions (0-15) saved as strings. Keeps the first 2 valid, different ones. */
export function picksOf(words: string[]): number[] {
  const out: number[] = [];
  for (const w of words) {
    const i = Number(w);
    if (Number.isInteger(i) && i >= 0 && i < GRID_SIZE && !out.includes(i)) out.push(i);
    if (out.length === PICKS) break;
  }
  return out;
}

export function handFor(cards: string[], community: string[], words: string[]): { picks: number[]; five: string[]; hand: Hand } {
  const picks = picksOf(words);
  const five = [...picks.map((i) => cards[i]), ...community];
  return { picks, five, hand: picks.length === PICKS ? evaluate(five) : NO_HAND };
}

export type Standing = { uid: string; name: string; picks: number[]; five: string[]; hand: Hand; place: number };

/** Best hand first. Tied hands share a place and the next place is skipped (1, 1, 3). */
export function rankHands(cards: string[], community: string[], plays: { uid: string; name: string; words: string[] }[]): Standing[] {
  const rows = plays
    .map((p) => ({ uid: p.uid, name: p.name, ...handFor(cards, community, p.words), place: 0 }))
    .sort((a, b) => b.hand.score - a.hand.score || a.name.localeCompare(b.name));
  rows.forEach((r, i) => (r.place = i > 0 && rows[i - 1].hand.score === r.hand.score ? rows[i - 1].place : i + 1));
  return rows;
}

export const timeLabel = (s: number) => (s >= NO_LIMIT ? 'no limit' : `${s} sec`);

/** Hand names by category, for the practice target. */
export const CATEGORY_NAMES = ['No hand', 'High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];

/** The best hand any 2 of the 16 cards can make with the community cards (the practice target). */
export function bestHand(cards: string[], community: string[]): { picks: number[]; five: string[]; hand: Hand } {
  let best = { picks: [] as number[], five: [] as string[], hand: NO_HAND };
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      const five = [cards[i], cards[j], ...community];
      const hand = evaluate(five);
      if (hand.score > best.hand.score) best = { picks: [i, j], five, hand };
    }
  }
  return best;
}
