import { useState } from 'react';
import type { Member } from '../../lib/useMember';
import type { Mode } from '../common/api';
import { ModeButtons, RecentGames } from '../common/Phases';
import { HowToLink } from '../../components/HowToPlay';
import { createCubeCountGame, type CubeCountGame } from './api';
import { LEVEL_INFO, MAX_PER_ROUND, MIN_PER_ROUND, PER_ROUND_PRESETS, perRoundLabel, ROUND_COUNTS, type CubeLevel } from './logic';

export function CubeCountSetup({ member }: { member: Member }) {
  const [busy, setBusy] = useState<Mode | null>(null);
  const [error, setError] = useState('');
  const [level, setLevel] = useState<CubeLevel>('medium');
  const [rounds, setRounds] = useState(3);
  const [preset, setPreset] = useState<number | 'custom'>(30);
  const [custom, setCustom] = useState('45');

  const perRound = preset === 'custom' ? parseInt(custom, 10) || 0 : preset;
  const timeOk = perRound >= MIN_PER_ROUND && perRound <= MAX_PER_ROUND;

  async function start(mode: Mode) {
    if (!timeOk) return;
    setBusy(mode);
    setError('');
    try {
      const id = await createCubeCountGame(member, mode, { level, rounds, perRound });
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
        <h2 className="with-icon"><img src="/icons/cube-count.png" alt="" width="40" height="40" />Cube Count</h2>
        <HowToLink game="cube-count" />
      </header>

      <a className="card menu-item" href="#/games/daily-cubes">
        <span>
          <strong>🧊 Daily Cubes</strong>
          <small>One pile a day for the whole family, one guess, 60 seconds. Counts toward the monthly scoreboard.</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </a>

      <article className="card game">
        <h3>New game</h3>
        <p>
          Everyone sees the same pile of cubes. Drag to spin it, then guess how many cubes are in it. Towers are always
          solid with no gaps, so a cube you can't see is always under one you can. Look at each tower's height to count
          them. Exact = 10 plus up to 5 for speed. Off by 1 = 6, off by 2 = 3.
        </p>

        <fieldset className="choice">
          <legend>Level</legend>
          <div className="chips">
            {LEVEL_INFO.map((l) => (
              <button key={l.id} type="button" className={level === l.id ? 'chip on' : 'chip'} aria-pressed={level === l.id} onClick={() => setLevel(l.id)}>
                {l.label}
              </button>
            ))}
          </div>
          <p className="hint">{LEVEL_INFO.find((l) => l.id === level)!.blurb}.</p>
        </fieldset>

        <fieldset className="choice">
          <legend>Rounds</legend>
          <div className="chips">
            {ROUND_COUNTS.map((n) => (
              <button key={n} type="button" className={rounds === n ? 'chip on' : 'chip'} aria-pressed={rounds === n} onClick={() => setRounds(n)}>
                {n}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="choice">
          <legend>Time per round</legend>
          <div className="chips">
            {PER_ROUND_PRESETS.map((t) => (
              <button key={t} type="button" className={preset === t ? 'chip on' : 'chip'} aria-pressed={preset === t} onClick={() => setPreset(t)}>
                {t < 60 ? `${t} sec` : `${t / 60} min`}
              </button>
            ))}
            <button type="button" className={preset === 'custom' ? 'chip on' : 'chip'} aria-pressed={preset === 'custom'} onClick={() => setPreset('custom')}>
              Custom
            </button>
          </div>
          {preset === 'custom' && (
            <div className="custom-time">
              <label>
                <input inputMode="numeric" value={custom} maxLength={3} onChange={(e) => setCustom(e.target.value.replace(/\D/g, ''))} aria-label="Seconds per round" />
                sec
              </label>
              {!timeOk && <span className="error">Pick between {MIN_PER_ROUND} and {MAX_PER_ROUND} seconds.</span>}
            </div>
          )}
        </fieldset>

        <ModeButtons disabled={!timeOk} busy={busy} onStart={start} />
        <p className="hint">
          <strong>Live:</strong> everyone counts the same piles at the same time. <strong>Take turns:</strong> everyone gets
          the same piles whenever they like over the next 24 hours.
        </p>
        {error && <p className="error">{error}</p>}
      </article>
      <RecentGames<CubeCountGame>
        type="cubeCount"
        member={member}
        describe={(g) => `Cube Count (${LEVEL_INFO.find((l) => l.id === g.level)?.label ?? ''}, ${g.piles.length} × ${perRoundLabel(g.perRound)})`}
      />
    </section>
  );
}
