import { HowToLink } from '../../components/HowToPlay';
import { useState } from 'react';
import type { Member } from '../../lib/useMember';
import type { Mode } from '../common/api';
import { ModeButtons, RecentGames } from '../common/Phases';
import { createMemoryPokerGame, type MemoryPokerGame } from './api';
import { LOOK_PRESETS, NO_LIMIT, PICK_PRESETS } from './logic';
import { DailyLink } from '../../components/DailyLink';

export function MemoryPokerSetup({ member }: { member: Member }) {
  const [busy, setBusy] = useState<Mode | null>(null);
  const [error, setError] = useState('');
  const [look, setLook] = useState(30);
  const [pick, setPick] = useState(30);

  async function start(mode: Mode) {
    setBusy(mode);
    setError('');
    try {
      const id = await createMemoryPokerGame(member, mode, { look, pick });
      location.hash = `#/game/${id}`;
    } catch {
      setError("Couldn't start a game. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="games">
      <header className="lg-head">
        <a href="#/games" className="link">‹ Games</a>
        <h2 className="with-icon"><img src="/icons/memory-poker.png" alt="" width="40" height="40" />Memory Poker</h2>
        <HowToLink game="memory-poker" />
      </header>

      <DailyLink game="dailyPoker" />
      <article className="card game">
        <h3>New game</h3>
        <p>
          16 playing cards are shown face up. Memorize them before they flip face down. Then 3 community cards appear.
          Tap the 2 face-down cards you think make the best poker hand with them, and tap Done. Best 5-card hand wins.
        </p>
        <p className="hint">
          Everyone gets the same 16 cards and the same 3 community cards. Two players can pick the same cards. Tied hands
          share the place.
        </p>

        <fieldset className="choice">
          <legend>Time to memorize</legend>
          <div className="chips">
            {LOOK_PRESETS.map((t) => (
              <button key={t} type="button" className={look === t ? 'chip on' : 'chip'} aria-pressed={look === t} onClick={() => setLook(t)}>
                {t} sec
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="choice">
          <legend>Time to pick</legend>
          <div className="chips">
            {[...PICK_PRESETS, NO_LIMIT].map((t) => (
              <button key={t} type="button" className={pick === t ? 'chip on' : 'chip'} aria-pressed={pick === t} onClick={() => setPick(t)}>
                {t === NO_LIMIT ? 'No limit' : `${t} sec`}
              </button>
            ))}
          </div>
          {pick === NO_LIMIT && <p className="hint">Take as long as you need (up to 10 minutes).</p>}
        </fieldset>

        <ModeButtons disabled={false} busy={busy} onStart={start} />
        <p className="hint">
          <strong>Live:</strong> everyone memorizes and picks at the same time.<br />
          <strong>Take turns:</strong> everyone gets the same cards whenever they like over the next 24 hours. Hands are
          shown when everyone has played.
        </p>
        <p className="hint">
          Live needs 2 or more players. <strong>Practice:</strong> play alone and try to make the best hand your cards allow.
        </p>
        {error && <p className="error">{error}</p>}
      </article>
      <RecentGames<MemoryPokerGame> type="memoryPoker" member={member} describe={() => 'Memory Poker'} />
    </section>
  );
}
