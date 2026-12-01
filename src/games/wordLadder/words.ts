import { useEffect, useState } from 'react';
import { wordLists, type WordLists } from '../../../functions/shared/ladder.js';

let loading: Promise<WordLists> | null = null;

/** The ladder word lists (about 60 KB), loaded once on first use. */
export function loadLadderLists(): Promise<WordLists> {
  loading ??= import('../../../functions/shared/ladder-words.json').then((m) => wordLists(m.default));
  return loading;
}

export function useLadderLists(): WordLists | null {
  const [lists, setLists] = useState<WordLists | null>(null);
  useEffect(() => {
    let live = true;
    loadLadderLists().then((l) => live && setLists(l));
    return () => {
      live = false;
    };
  }, []);
  return lists;
}
