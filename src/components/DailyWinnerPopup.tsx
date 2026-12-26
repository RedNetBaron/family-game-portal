import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import { familyDay, GAME_LABELS, previousDay } from '../../functions/shared/scoring.js';
import { weekday, WEEKDAYS } from '../../functions/shared/schedule.js';
import { Confetti, listNames } from '../games/common/Celebrate';
import { cue } from '../lib/feedback';
import { db } from '../lib/firebase';
import { markSeen, seen } from '../lib/prefs';
import { useNow } from '../lib/useNow';

export type DailyWin = {
  day: string;
  points: number;
  uids: string[];
  winners: { uid: string; name: string; games: { game: string; points: number }[] }[];
};

/** A win still pops up if the winner opens the app within this many days. */
const DAYS_BACK = 6;

const seenKey = (day: string, uid: string) => `daily-winner-${day}-${uid}`;

/**
 * This member's newest Daily Winner win they haven't seen on this phone, if any.
 * `ready` turns true once we know, so other pop-ups can wait their turn.
 */
export function useMyDailyWin(uid: string): { win: DailyWin | null; ready: boolean; dismiss: () => void } {
  const today = familyDay(useNow(60_000));
  const [wins, setWins] = useState<DailyWin[] | null>(null);
  const [, setDismissed] = useState(0);

  useEffect(() => {
    let from = today;
    for (let i = 0; i < DAYS_BACK; i++) from = previousDay(from);
    return onSnapshot(
      query(collection(db, 'dailyWinners'), where('day', '>=', from)),
      // An empty answer from this phone's own cache doesn't mean there's no win.
      { includeMetadataChanges: true },
      (s) => {
        if (s.empty && s.metadata.fromCache) return;
        setWins(
          s.docs
            .map((d) => d.data() as DailyWin)
            .filter((w) => w.uids.includes(uid))
            .sort((a, b) => b.day.localeCompare(a.day)),
        );
      },
      () => setWins([]),
    );
  }, [uid, today]);

  const newest = wins?.[0] ?? null;
  const win = newest && !seen(seenKey(newest.day, uid)) ? newest : null;
  const dismiss = useCallback(() => {
    if (newest) markSeen(seenKey(newest.day, uid));
    setDismissed((n) => n + 1);
  }, [newest, uid]);
  return { win, ready: wins !== null, dismiss };
}

/** "You're yesterday's Daily Winner", with confetti. Only the winner sees it, once on each phone. */
export function DailyWinnerPopup({ win, uid, name, onClose }: { win: DailyWin; uid: string; name: string; onClose: () => void }) {
  const [confetti, setConfetti] = useState(true);
  useEffect(() => {
    cue('win');
    const t = setTimeout(() => setConfetti(false), 4500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const mine = win.winners.find((w) => w.uid === uid);
  const others = win.winners.filter((w) => w.uid !== uid).map((w) => w.name);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet card daily-winner" role="dialog" aria-modal="true" aria-labelledby="daily-winner-title" onClick={(e) => e.stopPropagation()}>
        <div className="daily-winner-trophy" aria-hidden="true">🏆</div>
        <p className="daily-winner-kicker">{WEEKDAYS[weekday(win.day)]}'s Daily Winner</p>
        <h3 id="daily-winner-title">Congratulations, {name}!</h3>
        <p>
          {others.length ? `You tied with ${listNames(others)} for the top score` : 'You had the top score'} on the Dailies with{' '}
          <strong>
            {win.points} {win.points === 1 ? 'point' : 'points'}
          </strong>
          .
        </p>
        <ul className="daily-winner-games">
          {mine?.games.map((g) => (
            <li key={g.game}>
              <span>{GAME_LABELS[g.game]}</span>
              <strong>{g.points}</strong>
            </li>
          ))}
        </ul>
        <button className="primary wide" onClick={onClose}>
          Woo-hoo!
        </button>
      </div>
      {confetti && <Confetti />}
    </div>
  );
}
