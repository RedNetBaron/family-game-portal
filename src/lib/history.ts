// The family's "already played" history for Trivia and Mini Crossword (see functions/shared/history.js).
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { stamp, type HistoryKind, type Used } from '../../functions/shared/history.js';
import { db } from './firebase';

export async function loadHistory(kind: HistoryKind): Promise<Used> {
  try {
    const snap = await getDoc(doc(db, 'contentHistory', kind));
    return (snap.get('used') as Used | undefined) ?? {};
  } catch {
    return {}; // Offline or not readable: just pick at random.
  }
}

export async function addToHistory(kind: HistoryKind, keys: string[]): Promise<void> {
  if (!keys.length) return;
  try {
    await setDoc(doc(db, 'contentHistory', kind), { used: stamp(keys) }, { merge: true });
  } catch {
    // Not worth failing a game over.
  }
}
