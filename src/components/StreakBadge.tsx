import { useMyStreak } from '../lib/streak';

/** "🔥 5-day streak" for the Dailies, or a nudge to keep it going today. */
export function StreakBadge({ uid, nudge = false }: { uid: string; nudge?: boolean }) {
  const s = useMyStreak(uid);
  if (!s || s.days < 2) {
    if (nudge && s && s.days === 1 && !s.today) return <p className="streak-badge soft">🔥 Play a Daily today to start a streak.</p>;
    return null;
  }
  return (
    <p className={s.today ? 'streak-badge' : 'streak-badge soft'} role="status">
      <span className="streak-flame" aria-hidden="true">🔥</span>
      <span>
        <strong>{s.days}-day Dailies streak</strong>
        <small>{s.today ? 'You played today. See you tomorrow!' : 'Play any Daily today to keep it going.'}</small>
      </span>
    </p>
  );
}
