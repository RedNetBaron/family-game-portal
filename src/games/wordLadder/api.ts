import { addDoc, collection } from 'firebase/firestore';
import { makeLadder, type Ladder } from '../../../functions/shared/ladder.js';
import { db } from '../../lib/firebase';
import type { Member } from '../../lib/useMember';
import { newGameFields, postGameMessage, TURNS_HOURS, type BaseGame, type Mode } from '../common/api';
import { roundSeconds } from './logic';
import { loadLadderLists } from './words';

export type WordLadderGame = BaseGame & {
  type: 'wordLadder';
  length: number;
  perRound: number;
  puzzles: Ladder[];
};

export async function createWordLadderGame(member: Member, mode: Mode, opts: { rounds: number; perRound: number; length: number }): Promise<string> {
  const lists = await loadLadderLists();
  const puzzles: Ladder[] = [];
  while (puzzles.length < opts.rounds) {
    const p = makeLadder(lists, opts.length);
    if (!puzzles.some((q) => q.start === p.start || q.end === p.end)) puzzles.push(p);
  }
  const ref = await addDoc(collection(db, 'games'), {
    ...newGameFields(member, mode, roundSeconds(puzzles.length, opts.perRound)),
    type: 'wordLadder',
    length: opts.length,
    perRound: opts.perRound,
    puzzles,
  });
  const what = `Word Ladder game (${opts.length} letters, ${puzzles.length} ${puzzles.length === 1 ? 'round' : 'rounds'}, ${opts.perRound}s each)`;
  if (mode !== 'solo') await postGameMessage(
    member,
    ref.id,
    mode === 'live' ? `started a live ${what}. Join now!` : `started a ${what}. Play your turn in the next ${TURNS_HOURS} hours.`,
  );
  return ref.id;
}
