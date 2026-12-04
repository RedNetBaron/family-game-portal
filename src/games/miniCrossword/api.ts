import { addDoc, collection } from 'firebase/firestore';
import { makeCrossword, wordIndex, type Crossword } from '../../../functions/shared/crossword.js';
import clues from '../../../functions/shared/crossword-clues.json';
import { db } from '../../lib/firebase';
import type { Member } from '../../lib/useMember';
import { newGameFields, postGameMessage, TURNS_HOURS, type BaseGame, type Mode } from '../common/api';
import { perRoundLabel, roundSeconds } from './logic';

export type MiniCrosswordGame = BaseGame & {
  type: 'miniCrossword';
  perRound: number;
  puzzles: Crossword[];
};

let index: ReturnType<typeof wordIndex> | null = null;

export function newPuzzles(count: number): Crossword[] {
  index ??= wordIndex(clues as Record<string, string>);
  const out: Crossword[] = [];
  while (out.length < count) {
    const p = makeCrossword(index);
    if (!out.some((o) => o.grid.join() === p.grid.join())) out.push(p);
  }
  return out;
}

export async function createMiniCrosswordGame(member: Member, mode: Mode, opts: { rounds: number; perRound: number }): Promise<string> {
  const puzzles = newPuzzles(opts.rounds);
  const ref = await addDoc(collection(db, 'games'), {
    ...newGameFields(member, mode, roundSeconds(puzzles.length, opts.perRound)),
    type: 'miniCrossword',
    perRound: opts.perRound,
    puzzles,
  });
  const what = `Mini Crossword game (${puzzles.length} ${puzzles.length === 1 ? 'puzzle' : 'puzzles'}, ${perRoundLabel(opts.perRound)} each)`;
  if (mode !== 'solo') await postGameMessage(
    member,
    ref.id,
    mode === 'live' ? `started a live ${what}. Join now!` : `started a ${what}. Play your turn in the next ${TURNS_HOURS} hours.`,
  );
  return ref.id;
}
