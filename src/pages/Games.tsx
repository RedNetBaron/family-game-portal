import { useEffect, useState } from 'react';
import { notifyState } from '../lib/notify';
import { openSettings } from './SettingsSheet';
import type { Waiting } from '../lib/useWaiting';
import { GAME_NAMES } from '../lib/useWaiting';
import { useMenuView } from '../lib/useMenuView';
import { useUpdateAvailable } from '../lib/useUpdateAvailable';
import { StreakBadge } from '../components/StreakBadge';
import { DAILIES, useDailyDone } from '../lib/dailies';
import { useNow } from '../lib/useNow';
import { familyDay } from '../../functions/shared/scoring.js';
import { ANYTIME_GAMES, dailiesFor, gamesFor, weekday, WEEKDAYS } from '../../functions/shared/schedule.js';

/** Games you can start anytime. Which 6 show each day is in functions/shared/schedule.js. */
const GAMES: Record<string, { name: string; blurb: string; href: string; icon: string }> = {
  wordGuess: { name: 'Word Guess', blurb: 'Daily Word, anytime. A fresh mystery word every round. Six guesses.', href: '#/games/word-guess', icon: '/icons/word-guess.png' },
  miniCrossword: { name: 'Mini Crossword', blurb: 'A little 5-by-5 crossword. Race the family to solve it.', href: '#/games/mini-crossword', icon: '/icons/mini-crossword.png' },
  letterGrid: { name: 'Letter Grid', blurb: 'Find words in a grid of letters before time runs out.', href: '#/games/letter-grid', icon: '/icons/letter-grid.png' },
  categoryDash: { name: 'Category Dash', blurb: 'One letter, a list of categories. Fill them in fast.', href: '#/games/category-dash', icon: '/icons/category-dash.png' },
  wordLadder: { name: 'Word Ladder', blurb: 'Change one letter at a time to climb from one word to another.', href: '#/games/word-ladder', icon: '/icons/word-ladder.png' },
  trivia: { name: 'Family Trivia', blurb: 'Multiple-choice questions with a family scoreboard.', href: '#/games/trivia', icon: '/icons/trivia.png' },
  mathSprint: { name: 'Math Sprint', blurb: 'Solve as many quick math problems as you can before time runs out.', href: '#/games/math-sprint', icon: '/icons/math-sprint.png' },
  numberTarget: { name: 'Number Target', blurb: 'Six numbers, one target. Use + − × ÷ to get as close as you can.', href: '#/games/number-target', icon: '/icons/number-target.png' },
  memoryPoker: { name: 'Memory Poker', blurb: 'Memorize 16 cards, then pick 2 face down to make the best poker hand.', href: '#/games/memory-poker', icon: '/icons/memory-poker.png' },
  cubeCount: { name: 'Cube Count', blurb: 'Spin a pile of cubes and guess how many are in it, buried ones too.', href: '#/games/cube-count', icon: '/icons/cube-count.png' },
  lightTrail: { name: 'Light Trail', blurb: 'Watch the lights, then tap the same trail back. It grows every round.', href: '#/games/light-trail', icon: '/icons/light-trail.png' },
};

function MenuItem({ name, blurb, href, icon, badge }: { name: string; blurb: string; href: string; icon: string; badge?: string }) {
  return (
    <li>
      <a className="card menu-item" href={href}>
        <img className="menu-icon" src={icon} alt="" width="56" height="56" />
        <span>
          <strong>{name}</strong>
          <small>{blurb}</small>
        </span>
        {badge ? <span className="badge done">{badge}</span> : <span className="chev" aria-hidden="true">›</span>}
      </a>
    </li>
  );
}

export function Games({ waiting, uid }: { waiting: Waiting[]; uid: string }) {
  const [view] = useMenuView();
  const updateReady = useUpdateAvailable();
  const today = familyDay(useNow(60_000));
  const [more, setMore] = useState(false);
  const done = useDailyDone(uid, today, dailiesFor(today));
  // Today's Dailies have their own list below, so the waiting card shows games only.
  const turns = waiting.filter((w) => w.kind !== 'daily');
  return (
    <section className="games">
      {updateReady && (
        <div className="card update-notice" role="status">
          <strong>Update available</strong>
          <p>A newer version of Family Games is out. Pull down on the page to refresh.</p>
          <button type="button" className="link-btn" onClick={() => window.location.reload()}>
            Or tap here to refresh
          </button>
        </div>
      )}
      {turns.length > 0 && (
        <div className="card your-turn">
          <h3>Waiting on you</h3>
          <ul className="game-list">
            {turns.map(({ game, kind, hoursLeft }) => (
              <li key={game.id}>
                <a href={kind === 'daily' ? DAILIES[game.type]?.href ?? '#/games' : `#/game/${game.id}`}>
                  <span>
                    {GAME_NAMES[game.type] ?? 'Game'}
                    <small>{kind === 'daily' ? ' · today' : ` by ${game.createdByName}`}</small>
                  </span>
                  <span className="badge hot">{kind === 'lobby' ? 'Live now · join' : kind === 'daily' ? 'Not played yet' : `Your turn · ${hoursLeft}h left`}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <StreakBadge uid={uid} nudge />
      <NotifyNudge />
      <h2 className="menu-title">{WEEKDAYS[weekday(today)]}'s Dailies</h2>
      <ul className={`game-menu ${view}`}>
        {dailiesFor(today).map((id) => (
          <MenuItem key={id} {...DAILIES[id]} badge={done[id] ? '✓ Done' : undefined} />
        ))}
      </ul>
      <h2 className="menu-title">Today's games</h2>
      <ul className={`game-menu ${view}`}>
        {gamesFor(today).map((id) => <MenuItem key={id} {...GAMES[id]} />)}
      </ul>
      <button type="button" className="more-games" onClick={() => setMore((m) => !m)} aria-expanded={more}>
        {more ? 'Hide more games' : `More games (${ANYTIME_GAMES.length - gamesFor(today).length})`}
      </button>
      {more && (
        <ul className={`game-menu ${view}`}>
          {ANYTIME_GAMES.filter((id) => !gamesFor(today).includes(id)).map((id) => <MenuItem key={id} {...GAMES[id]} />)}
        </ul>
      )}
      <p className="hint center-text">Dailies and games change at midnight Central.</p>
    </section>
  );
}

/** One-line reminder while notifications are off; the switch itself is in Settings. */
function NotifyNudge() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    notifyState().then((s) => setShow(s === 'off' || s === 'ios-install'));
  }, []);
  if (!show) return null;
  return (
    <button className="nudge" onClick={openSettings}>
      🔔 Want a ping when it's your turn? <span>Turn on in Settings</span>
    </button>
  );
}
