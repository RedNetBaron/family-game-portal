import { useState } from 'react';
import type { Member } from '../../lib/useMember';
import type { Mode } from '../common/api';
import { ModeButtons, RecentGames } from '../common/Phases';
import { HowToLink } from '../../components/HowToPlay';
import { DailyLink } from '../../components/DailyLink';
import { createMiniCrosswordGame, type MiniCrosswordGame } from './api';
import { MAX_PER_ROUND, MIN_PER_ROUND, PER_ROUND_PRESETS, perRoundLabel, ROUND_COUNTS } from './logic';

export function MiniCrosswordSetup({ member }: { member: Member }) {
  const [busy, setBusy] = useState<Mode | null>(null);
  const [error, setError] = useState('');
  const [rounds, setRounds] = useState(1);
  const [preset, setPreset] = useState<number | 'custom'>(180);
  const [custom, setCustom] = useState('240');

  const perRound = preset === 'custom' ? parseInt(custom, 10) || 0 : preset;
  const timeOk = perRound >= MIN_PER_ROUND && perRound <= MAX_PER_ROUND;

  async function start(mode: Mode) {
    if (!timeOk) return;
    setBusy(mode);
    setError('');
    try {
      const id = await createMiniCrosswordGame(member, mode, { rounds, perRound });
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
        <h2 className="with-icon"><img src="/icons/mini-crossword.png" alt="" width="40" height="40" /><span className="clip">Mini Crossword</span></h2>
        <HowToLink game="mini-crossword" />
      </header>

      <DailyLink game="dailyCrossword" />

      <article className="card game">
        <h3>New game</h3>
        <p>
          A little 5-by-5 crossword. Everyone gets the same puzzle. Solve it = 10 points plus up to 5 for speed. Run out of
          time and you get 1 point for each word you got right (up to 5).
        </p>

        <fieldset className="choice">
          <legend>Puzzles</legend>
          <div className="chips">
            {ROUND_COUNTS.map((n) => (
              <button key={n} type="button" className={rounds === n ? 'chip on' : 'chip'} aria-pressed={rounds === n} onClick={() => setRounds(n)}>
                {n}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="choice">
          <legend>Time per puzzle</legend>
          <div className="chips">
            {PER_ROUND_PRESETS.map((t) => (
              <button key={t} type="button" className={preset === t ? 'chip on' : 'chip'} aria-pressed={preset === t} onClick={() => setPreset(t)}>
                {perRoundLabel(t)}
              </button>
            ))}
            <button type="button" className={preset === 'custom' ? 'chip on' : 'chip'} aria-pressed={preset === 'custom'} onClick={() => setPreset('custom')}>
              Custom
            </button>
          </div>
          {preset === 'custom' && (
            <div className="custom-time">
              <label>
                <input inputMode="numeric" value={custom} maxLength={3} onChange={(e) => setCustom(e.target.value.replace(/\D/g, ''))} aria-label="Seconds per puzzle" />
                sec
              </label>
              {!timeOk && <span className="error">Pick between {MIN_PER_ROUND} and {MAX_PER_ROUND} seconds.</span>}
            </div>
          )}
        </fieldset>

        <ModeButtons disabled={!timeOk} busy={busy} onStart={start} />
        <p className="hint">
          <strong>Live:</strong> everyone solves the same puzzle at the same time. <strong>Take turns:</strong> everyone gets
          the same puzzle whenever they like over the next 24 hours.
        </p>
        {error && <p className="error">{error}</p>}
      </article>
      <RecentGames<MiniCrosswordGame>
        type="miniCrossword"
        member={member}
        describe={(g) => `Mini Crossword (${g.puzzles.length} × ${perRoundLabel(g.perRound)})`}
      />
    </section>
  );
}
