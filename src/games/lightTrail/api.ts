import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { Member } from '../../lib/useMember';
import { newGameFields, postGameMessage, TURNS_HOURS, type BaseGame, type Mode } from '../common/api';
import { makeTrail, totalSeconds, type Speed } from './logic';

export type LightTrailGame = BaseGame & {
  type: 'lightTrail';
  speed: Speed;
  /** Button numbers (0-3). Round n uses the first n. */
  trail: number[];
};

export async function createLightTrailGame(member: Member, mode: Mode, speed: Speed): Promise<string> {
  const ref = await addDoc(collection(db, 'games'), {
    ...newGameFields(member, mode, totalSeconds(speed)),
    type: 'lightTrail',
    speed,
    trail: makeTrail(),
  });
  if (mode !== 'solo') await postGameMessage(
    member,
    ref.id,
    mode === 'live' ? 'started a live Light Trail. Join now!' : `started a Light Trail. Play your turn in the next ${TURNS_HOURS} hours.`,
  );
  return ref.id;
}

/**
 * Live: ends the game as soon as everyone is out. Any player's phone may do it, since
 * the host may be out and gone. Only the first one counts (see firestore.rules).
 */
export function finishLive(gameId: string) {
  return updateDoc(doc(db, 'games', gameId), { status: 'done', endsAt: serverTimestamp() });
}
