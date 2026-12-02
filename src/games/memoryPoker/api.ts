import { addDoc, collection } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { Member } from '../../lib/useMember';
import { newGameFields, postGameMessage, TURNS_HOURS, type BaseGame, type Mode } from '../common/api';
import { deal } from './logic';

export type MemoryPokerGame = BaseGame & {
  type: 'memoryPoker';
  /** Seconds to memorize the face-up cards. */
  look: number;
  /** Seconds to pick 2 cards (NO_LIMIT = no limit). seconds = look + pick. */
  pick: number;
  /** The 16 cards, row by row. */
  cards: string[];
  community: string[];
};

export async function createMemoryPokerGame(member: Member, mode: Mode, opts: { look: number; pick: number }): Promise<string> {
  const ref = await addDoc(collection(db, 'games'), {
    ...newGameFields(member, mode, opts.look + opts.pick),
    type: 'memoryPoker',
    look: opts.look,
    pick: opts.pick,
    ...deal(),
  });
  if (mode !== 'solo') await postGameMessage(
    member,
    ref.id,
    mode === 'live' ? 'started a live Memory Poker. Join now!' : `started a Memory Poker. Play your turn in the next ${TURNS_HOURS} hours.`,
  );
  return ref.id;
}
