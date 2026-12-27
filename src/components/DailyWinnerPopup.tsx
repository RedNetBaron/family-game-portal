import { doc, onSnapshot } from 'firebase/firestore';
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

const seenKey = (day: string, uid: string) => `daily-winner-${day}-${uid}`;

/**
 * Yesterday's Daily Winner, if this member hasn't seen the pop-up on this phone.
 * Only ever yesterday's, so someone who has been away gets one pop-up, not a pile.
 * `ready` turns true once we know, so other pop-ups can wait their turn.
 */
export function useDailyWinner(uid: string): { win: DailyWin | null; ready: boolean; dismiss: () => void } {
  const yesterday = previousDay(familyDay(useNow(60_000)));
  const [found, setFound] = useState<{ day: string; win: DailyWin | null } | null>(null);
  const [, setDismissed] = useState(0);

  useEffect(
    () =>
      onSnapshot(
        doc(db, 'dailyWinners', yesterday),
        // "Not in this phone's own cache" doesn't mean there's no winner.
        { includeMetadataChanges: true },
        (s) => {
          if (!s.exists() && s.metadata.fromCache) return;
          setFound({ day: yesterday, win: s.exists() ? (s.data() as DailyWin) : null });
        },
        () => setFound({ day: yesterday, win: null }),
      ),
    [yesterday],
  );

  // Past midnight, the old day's winner no longer counts.
  const current = found?.day === yesterday ? found.win : null;
  const win = current && !seen(seenKey(current.day, uid)) ? current : null;
  const dismiss = useCallback(() => {
    markSeen(seenKey(yesterday, uid));
    setDismissed((n) => n + 1);
  }, [yesterday, uid]);
  return { win, ready: found !== null, dismiss };
}

/**
 * Tells everyone who won yesterday's Dailies, once on each phone and only on the day after.
 * The winner gets their own version, with confetti.
 */
export function DailyWinnerPopup({ win, uid, name, onClose }: { win: DailyWin; uid: string; name: string; onClose: () => void }) {
  const mine = win.winners.find((w) => w.uid === uid);
  const iWon = !!mine;
  const [confetti, setConfetti] = useState(iWon);
  useEffect(() => {
    if (!iWon) return;
    cue('win');
    const t = setTimeout(() => setConfetti(false), 4500);
    return () => clearTimeout(t);
  }, [iWon]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const others = win.winners.filter((w) => w.uid !== uid).map((w) => w.name);
  const tied = win.winners.length > 1;
  const points = (
    <strong>
      {win.points} {win.points === 1 ? 'point' : 'points'}
    </strong>
  );
  // Scores on each Daily: your own if you won, or the winner's when there is just one.
  const games = mine?.games ?? (tied ? [] : win.winners[0].games);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className={iWon ? 'sheet card daily-winner mine' : 'sheet card daily-winner'} role="dialog" aria-modal="true" aria-labelledby="daily-winner-title" onClick={(e) => e.stopPropagation()}>
        <div className="daily-winner-trophy" aria-hidden="true">🏆</div>
        <p className="daily-winner-kicker">
          {WEEKDAYS[weekday(win.day)]}'s Daily {tied && !iWon ? 'Winners' : 'Winner'}
        </p>
        <h3 id="daily-winner-title">{iWon ? `Congratulations, ${name}!` : listNames(others)}</h3>
        {iWon ? (
          <p>
            {others.length ? `You tied with ${listNames(others)} for the top score` : 'You had the top score'} on the Dailies with {points}.
          </p>
        ) : (
          <p>
            {tied ? 'Tied for the top score' : 'Top score'} on the Dailies with {points}
            {tied ? ' each' : ''}.
          </p>
        )}
        {games.length > 0 && (
          <ul className="daily-winner-games">
            {games.map((g) => (
              <li key={g.game}>
                <span>{GAME_LABELS[g.game]}</span>
                <strong>{g.points}</strong>
              </li>
            ))}
          </ul>
        )}
        <button className="primary wide" onClick={onClose}>
          {iWon ? 'Woo-hoo!' : 'Nice!'}
        </button>
      </div>
      {confetti && <Confetti />}
    </div>
  );
}
