import { familyDay } from '../../functions/shared/scoring.js';
import { isDailyOn, nextDailyDay } from '../../functions/shared/schedule.js';
import { DAILIES } from '../lib/dailies';
import { useNow } from '../lib/useNow';

/** A game page's link to its Daily: open today, or when it's back on the weekly schedule. */
export function DailyLink({ game }: { game: string }) {
  const today = familyDay(useNow(60_000));
  const d = DAILIES[game];
  if (!d) return null;
  if (isDailyOn(game, today)) {
    return (
      <a className="card menu-item" href={d.href}>
        <img className="menu-icon" src={d.icon} alt="" width="44" height="44" />
        <span>
          <strong>{d.name} is on today</strong>
          <small>{d.blurb} Counts toward the monthly scoreboard.</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </a>
    );
  }
  return (
    <div className="card menu-item soon">
      <img className="menu-icon" src={d.icon} alt="" width="44" height="44" />
      <span>
        <strong>{d.name}</strong>
        <small>Not on today's Dailies. It's back {nextDailyDay(game, today)}.</small>
      </span>
    </div>
  );
}
