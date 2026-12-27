import { useState } from 'react';
import { HowToLink } from '../../components/HowToPlay';
import type { Member } from '../../lib/useMember';
import type { Mode } from '../common/api';
import { ModeButtons, RecentGames } from '../common/Phases';
import { createLightTrailGame, type LightTrailGame } from './api';
import { SPEED_LABELS, SPEEDS, type Speed } from './logic';

export function LightTrailSetup({ member }: { member: Member }) {
  const [busy, setBusy] = useState<Mode | null>(null);
  const [error, setError] = useState('');
  const [speed, setSpeed] = useState<Speed>('normal');

  async function start(mode: Mode) {
    setBusy(mode);
    setError('');
    try {
      const id = await createLightTrailGame(member, mode, speed);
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
        <h2 className="with-icon"><img src="/icons/light-trail.png" alt="" width="40" height="40" />Light Trail</h2>
        <HowToLink game="light-trail" />
      </header>
      <article className="card game">
        <h3>New game</h3>
        <p>
          Watch the lights, then tap the same trail back. It grows by one light every round. One miss and you're out.
          The longest trail wins.
        </p>
        <fieldset className="choice">
          <legend>Speed</legend>
          <div className="chips">
            {SPEEDS.map((s) => (
              <button key={s} type="button" className={speed === s ? 'chip on' : 'chip'} aria-pressed={speed === s} onClick={() => setSpeed(s)}>
                {SPEED_LABELS[s]}
              </button>
            ))}
          </div>
        </fieldset>
        <ModeButtons disabled={false} busy={busy} onStart={start} />
        <p className="hint">
          <strong>Live:</strong> everyone follows the same trail together, and the last one still in wins.<br />
          <strong>Take turns:</strong> everyone gets the same trail and one try, whenever they like over the next 24 hours.
        </p>
        {error && <p className="error">{error}</p>}
      </article>
      <RecentGames<LightTrailGame> type="lightTrail" member={member} describe={(g) => `Light Trail, ${SPEED_LABELS[g.speed]}`} />
    </section>
  );
}
