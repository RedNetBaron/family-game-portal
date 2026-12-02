import { addDoc, collection } from 'firebase/firestore';
import { pickWords } from '../../../functions/shared/wordguess.js';
import { db } from '../../lib/firebase';
import type { Member } from '../../lib/useMember';
import { newGameFields, postGameMessage, TURNS_HOURS, type BaseGame, type Mode } from '../common/api';
import { perRoundLabel, roundSeconds } from './logic';
import { loadGuessLists } from './words';

export type WordGuessGame = BaseGame & {
  type: 'wordGuess';
  perRound: number;
  /** One secret word per round. */
  words: string[];
};

export async function createWordGuessGame(member: Member, mode: Mode, opts: { rounds: number; perRound: number }): Promise<string> {
  const lists = await loadGuessLists();
  const words = pickWords(lists.answers, opts.rounds);
  const ref = await addDoc(collection(db, 'games'), {
    ...newGameFields(member, mode, roundSeconds(words.length, opts.perRound)),
    type: 'wordGuess',
    perRound: opts.perRound,
    words,
  });
  const what = `Word Guess game (${words.length} ${words.length === 1 ? 'word' : 'words'}, ${perRoundLabel(opts.perRound)} each)`;
  if (mode !== 'solo') await postGameMessage(
    member,
    ref.id,
    mode === 'live' ? `started a live ${what}. Join now!` : `started a ${what}. Play your turn in the next ${TURNS_HOURS} hours.`,
  );
  return ref.id;
}
