import { addDoc, collection } from 'firebase/firestore';
import { makeCrossword, wordIndex, type Crossword } from '../../../functions/shared/crossword.js';
import clues from '../../../functions/shared/crossword-clues.json';
import { db } from '../../lib/firebase';
import { gridWords, restingWords } from '../../../functions/shared/history.js';
import { addToHistory, loadHistory } from '../../lib/history';
import type { Member } from '../../lib/useMember';
import { newGameFields, postGameMessage, TURNS_HOURS, type BaseGame, type Mode } from '../common/api';
import { perRoundLabel, roundSeconds } from './logic';

export type MiniCrosswordGame = BaseGame & {
  type: 'miniCrossword';
  perRound: number;
  puzzles: Crossword[];
};

let index: ReturnType<typeof wordIndex> | null = null;

/** New puzzles that skip recently played words (avoid, strictest first) and try not to share words. */
export function newPuzzles(count: number, avoid: Set<string>[] = []): Crossword[] {
  index ??= wordIndex(clues as Record<string, string | string[]>);
  const out: Crossword[] = [];
  // Each tier also skips the words already in this game's earlier puzzles.
  const skip = [...avoid, new Set<string>()].map((t) => new Set(t));
  while (out.length < count) {
    const p = makeCrossword(index, Math.random, skip);
    if (out.some((o) => o.grid.join() === p.grid.join())) continue;
    out.push(p);
    gridWords(p.grid).forEach((w) => skip.forEach((t) => t.add(w)));
  }
  return out;
}

export async function createMiniCrosswordGame(member: Member, mode: Mode, opts: { rounds: number; perRound: number }): Promise<string> {
  const puzzles = newPuzzles(opts.rounds, restingWords(await loadHistory('crossword')));
  const ref = await addDoc(collection(db, 'games'), {
    ...newGameFields(member, mode, roundSeconds(puzzles.length, opts.perRound)),
    type: 'miniCrossword',
    perRound: opts.perRound,
    puzzles,
  });
  await addToHistory('crossword', puzzles.flatMap((p) => gridWords(p.grid)));
  const what = `Mini Crossword game (${puzzles.length} ${puzzles.length === 1 ? 'puzzle' : 'puzzles'}, ${perRoundLabel(opts.perRound)} each)`;
  if (mode !== 'solo') await postGameMessage(
    member,
    ref.id,
    mode === 'live' ? `started a live ${what}. Join now!` : `started a ${what}. Play your turn in the next ${TURNS_HOURS} hours.`,
  );
  return ref.id;
}
