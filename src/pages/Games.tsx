import { useEffect, useState } from 'react';
import { notifyState } from '../lib/notify';
import { openSettings } from './SettingsSheet';
import type { Waiting } from '../lib/useWaiting';
import { GAME_NAMES } from '../lib/useWaiting';
import { useMenuView } from '../lib/useMenuView';
import { useUpdateAvailable } from '../lib/useUpdateAvailable';
import { StreakBadge } from '../components/StreakBadge';

const games: { name: string; blurb: string; href: string | null; icon: string }[] = [
  {
    name: 'Daily Word',
    blurb: 'One mystery word a day for the whole family. Six guesses.',
    href: '#/games/daily-word',
    icon: '/icons/daily-word.png',
  },
  {
    name: 'Daily Target',
    blurb: 'One number puzzle a day for the whole family. Two minutes.',
    href: '#/games/daily-target',
    icon: '/icons/daily-target.png',
  },
  {
    name: 'Daily Ladder',
    blurb: 'One word ladder a day for the whole family. Three minutes.',
    href: '#/games/daily-ladder',
    icon: '/icons/daily-ladder.png',
  },
  {
    name: 'Daily Cubes',
    blurb: 'One pile of cubes a day for the whole family. One guess, 60 seconds.',
    href: '#/games/daily-cubes',
    icon: '/icons/daily-cubes.png',
  },
  {
    name: 'Word Guess',
    blurb: 'Daily Word, anytime. A fresh mystery word every round. Six guesses.',
    href: '#/games/word-guess',
    icon: '/icons/word-guess.png',
  },
  {
    name: 'Letter Grid',
    blurb: 'Find words in a grid of letters before time runs out.',
    href: '#/games/letter-grid',
    icon: '/icons/letter-grid.png',
  },
  {
    name: 'Category Dash',
    blurb: 'One letter, a list of categories. Fill them in fast.',
    href: '#/games/category-dash',
    icon: '/icons/category-dash.png',
  },
  {
    name: 'Word Ladder',
    blurb: 'Change one letter at a time to climb from one word to another.',
    href: '#/games/word-ladder',
    icon: '/icons/word-ladder.png',
  },
  {
    name: 'Family Trivia',
    blurb: 'Multiple-choice questions with a family scoreboard.',
    href: '#/games/trivia',
    icon: '/icons/trivia.png',
  },
  {
    name: 'Math Sprint',
    blurb: 'Solve as many quick math problems as you can before time runs out.',
    href: '#/games/math-sprint',
    icon: '/icons/math-sprint.png',
  },
  {
    name: 'Memory Poker',
    blurb: 'Memorize 16 cards, then pick 2 face down to make the best poker hand.',
    href: '#/games/memory-poker',
    icon: '/icons/memory-poker.png',
  },
  {
    name: 'Cube Count',
    blurb: 'Spin a pile of cubes and guess how many are in it, buried ones too.',
    href: '#/games/cube-count',
    icon: '/icons/cube-count.png',
  },
];

const DAILY_LINKS: Record<string, string> = {
  dailyWord: '#/games/daily-word',
  dailyTarget: '#/games/daily-target',
  dailyLadder: '#/games/daily-ladder',
  dailyCubes: '#/games/daily-cubes',
};

export function Games({ waiting, uid }: { waiting: Waiting[]; uid: string }) {
  const [view] = useMenuView();
  const updateReady = useUpdateAvailable();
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
      {waiting.length > 0 && (
        <div className="card your-turn">
          <h3>Waiting on you</h3>
          <ul className="game-list">
            {waiting.map(({ game, kind, hoursLeft }) => (
              <li key={game.id}>
                <a href={kind === 'daily' ? DAILY_LINKS[game.type] ?? '#/games/daily-word' : `#/game/${game.id}`}>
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
      <h2 className="menu-title">Pick a game</h2>
      <ul className={`game-menu ${view}`}>
        {games.map((g) => (
          <li key={g.name}>
            {g.href ? (
              <a className="card menu-item" href={g.href}>
                <img className="menu-icon" src={g.icon} alt="" width="56" height="56" />
                <span>
                  <strong>{g.name}</strong>
                  <small>{g.blurb}</small>
                </span>
                <span className="chev" aria-hidden="true">›</span>
              </a>
            ) : (
              <div className="card menu-item soon" aria-disabled="true">
                <img className="menu-icon" src={g.icon} alt="" width="56" height="56" />
                <span>
                  <strong>{g.name}</strong>
                  <small>{g.blurb}</small>
                </span>
                <span className="badge">Coming soon</span>
              </div>
            )}
          </li>
        ))}
      </ul>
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
