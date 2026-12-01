import { useEffect, useState } from 'react';

export type GuessLists = { answers: string[]; valid: Set<string> };

let loading: Promise<GuessLists> | null = null;

/** The Daily Word answer and guess lists (about 60 KB), loaded once on first use. */
export function loadGuessLists(): Promise<GuessLists> {
  loading ??= Promise.all([
    import('../../../functions/shared/dailyword-answers.json'),
    import('../../../functions/shared/dailyword-valid.json'),
  ]).then(([a, v]) => ({ answers: a.default as string[], valid: new Set([...(v.default as string[]), ...(a.default as string[])]) }));
  return loading;
}

export function useGuessLists(): GuessLists | null {
  const [lists, setLists] = useState<GuessLists | null>(null);
  useEffect(() => {
    let live = true;
    loadGuessLists().then((l) => live && setLists(l));
    return () => {
      live = false;
    };
  }, []);
  return lists;
}
