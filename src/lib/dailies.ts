import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from './firebase';

// Every Daily in one place: names, links, icons, and the id prefix of its dailyScores docs.
// Which Dailies are on which day is in functions/shared/schedule.js.

export type DailyInfo = { name: string; prefix: string; href: string; icon: string; blurb: string };

export const DAILIES: Record<string, DailyInfo> = {
  dailyWord: { name: 'Daily Word', prefix: '', href: '#/games/daily-word', icon: '/icons/daily-word.png', blurb: 'One mystery word for the whole family. Six guesses.' },
  dailyLadder: { name: 'Daily Ladder', prefix: 'wl', href: '#/games/daily-ladder', icon: '/icons/daily-ladder.png', blurb: 'One word ladder for the whole family. Three minutes.' },
  dailyCrossword: { name: 'Daily Crossword', prefix: 'xw', href: '#/games/daily-crossword', icon: '/icons/daily-crossword.png', blurb: 'One mini crossword for the whole family. Six minutes.' },
  dailyTarget: { name: 'Daily Target', prefix: 'dt', href: '#/games/daily-target', icon: '/icons/daily-target.png', blurb: 'One number puzzle for the whole family. Two minutes.' },
  dailyTrivia: { name: 'Daily Trivia', prefix: 'tq', href: '#/games/daily-trivia', icon: '/icons/daily-trivia.png', blurb: 'Five trivia questions for the whole family. 20 seconds each.' },
  dailyDash: { name: 'Daily Dash', prefix: 'cd', href: '#/games/daily-dash', icon: '/icons/daily-dash.png', blurb: 'One letter, five categories. Two minutes.' },
  dailyLetterGrid: { name: 'Daily Letter Grid', prefix: 'lg', href: '#/games/daily-letter-grid', icon: '/icons/daily-letter-grid.png', blurb: 'One board of letters for the whole family. Three minutes.' },
  dailySprint: { name: 'Daily Sprint', prefix: 'ms', href: '#/games/daily-sprint', icon: '/icons/daily-sprint.png', blurb: 'One minute of math, same problems for everyone.' },
  dailyPoker: { name: 'Daily Poker', prefix: 'mp', href: '#/games/daily-poker', icon: '/icons/daily-poker.png', blurb: 'Same 16 cards for everyone. Find the best hand.' },
  dailyCubes: { name: 'Daily Cubes', prefix: 'cc', href: '#/games/daily-cubes', icon: '/icons/daily-cubes.png', blurb: 'One pile of cubes for the whole family. One guess, 60 seconds.' },
};

/** The dailyScores (and dailyPlays) doc id for one person's Daily on one day. */
export function dailyDocId(game: string, day: string, uid: string): string {
  const p = DAILIES[game]?.prefix;
  return p ? `${p}_${day}_${uid}` : `${day}_${uid}`;
}

/** Which of these Dailies this person has finished on a day (missing until known). */
export function useDailyDone(uid: string, day: string, games: string[]): Record<string, boolean> {
  const [done, setDone] = useState<Record<string, boolean>>({});
  const key = games.join();
  useEffect(() => {
    setDone({});
    const stops = games.map((g) =>
      onSnapshot(doc(db, 'dailyScores', dailyDocId(g, day, uid)), (s) => setDone((d) => ({ ...d, [g]: s.exists() })), () => undefined),
    );
    return () => stops.forEach((s) => s());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, day, key]);
  return done;
}
