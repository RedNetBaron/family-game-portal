import { addDoc, collection } from 'firebase/firestore';
import { makePile } from '../../../functions/shared/cubes.js';
import { db } from '../../lib/firebase';
import type { Member } from '../../lib/useMember';
import { newGameFields, postGameMessage, TURNS_HOURS, type BaseGame, type Mode } from '../common/api';
import { LEVEL_INFO, perRoundLabel, roundSeconds, type CubeLevel } from './logic';

export type CubeCountGame = BaseGame & {
  type: 'cubeCount';
  level: CubeLevel;
  perRound: number;
  /** One pile per round, as tower heights ("121/232/121"). */
  piles: string[];
};

export async function createCubeCountGame(member: Member, mode: Mode, opts: { level: CubeLevel; rounds: number; perRound: number }): Promise<string> {
  const piles: string[] = [];
  while (piles.length < opts.rounds) {
    const p = makePile(opts.level);
    if (!piles.includes(p)) piles.push(p);
  }
  const ref = await addDoc(collection(db, 'games'), {
    ...newGameFields(member, mode, roundSeconds(piles.length, opts.perRound)),
    type: 'cubeCount',
    level: opts.level,
    perRound: opts.perRound,
    piles,
  });
  const label = LEVEL_INFO.find((l) => l.id === opts.level)!.label;
  const what = `Cube Count game (${label}, ${piles.length} ${piles.length === 1 ? 'pile' : 'piles'}, ${perRoundLabel(opts.perRound)} each)`;
  if (mode !== 'solo') await postGameMessage(
    member,
    ref.id,
    mode === 'live' ? `started a live ${what}. Join now!` : `started a ${what}. Play your turn in the next ${TURNS_HOURS} hours.`,
  );
  return ref.id;
}
