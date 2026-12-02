import { useState } from 'react';
import { LENGTHS, MAX_PER_ROUND, MIN_PER_ROUND, PER_ROUND_PRESETS, ROUND_COUNTS } from '../../../functions/shared/ladder.js';
import type { Member } from '../../lib/useMember';
import type { Mode } from '../common/api';
import { ModeButtons, RecentGames } from '../common/Phases';
import { formatDuration } from '../letterGrid/logic';
import { createWordLadderGame, type WordLadderGame } from './api';
import { lengthLabel, roundSeconds } from './logic';
import { HowToLink } from '../../components/HowToPlay';

export function WordLadderSetup({ member }: { member: Member }) {
  const [busy, setBusy] = useState<Mode | null>(null);
  const [error, setError] = useState('');
  const [rounds, setRounds] = useState(3);
  const [length, setLength] = useState(4);
  const [preset, setPreset] = useState<number | 'custom'>(90);
  const [custom, setCustom] = useState('75');

  const perRound = preset === 'custom' ? parseInt(custom, 10) || 0 : preset;
  const timeOk = perRound >= MIN_PER_ROUND && perRound <= MAX_PER_ROUND;

  async function start(mode: Mode) {
    if (!timeOk) return;
    setBusy(mode);
    setError('');
    try {
      const id = await createWordLadderGame(member, mode, { rounds, perRound, length });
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
        <h2 className="with-icon"><img src="/icons/word-ladder.png" alt="" width="40" height="40" />Word Ladder</h2>
        <HowToLink game="word-ladder" />
      </header>

      <a className="card menu-item" href="#/games/daily-ladder">
        <span>
          <strong>🪜 Daily Ladder</strong>
          <small>One ladder a day for the whole family, 3 minutes. Counts toward the monthly scoreboard.</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </a>

      <article className="card game">
        <h3>New game</h3>
        <p>
          Turn the start word into the goal word by changing one letter at a time, like COLD › CORD › CARD › WARD › WARM.
          Every step has to be a real word. Doing it in the fewest possible steps scores 10, one more step 7, two more 5,
          and any longer ladder 3. Finish fast for up to 5 bonus points.
        </p>

        <fieldset className="choice">
          <legend>Word length</legend>
          <div className="chips">
            {LENGTHS.map((n) => (
              <button key={n} type="button" className={length === n ? 'chip on' : 'chip'} aria-pressed={length === n} onClick={() => setLength(n)}>
                {lengthLabel(n)}
              </button>
            ))}
          </div>
          <p className="hint">{length === 3 ? 'Quick and easy, 3 or 4 steps.' : length === 4 ? 'The classic, 4 to 6 steps.' : 'Tougher, 4 to 6 steps with fewer words to use.'}</p>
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
                {t} sec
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
              {!timeOk && <span className="error">Pick between {MIN_PER_ROUND} seconds and {MAX_PER_ROUND / 60} minutes.</span>}
            </div>
          )}
        </fieldset>

        <ModeButtons disabled={!timeOk} busy={busy} onStart={start} />
        <p className="hint">
          {timeOk ? `${rounds} ${rounds === 1 ? 'round' : 'rounds'}, ${perRound} seconds each (about ${formatDuration(Math.ceil(roundSeconds(rounds, perRound) / 60) * 60)} in all). ` : ''}
          <strong>Live:</strong> everyone plays together. <strong>Take turns:</strong> everyone gets the same ladders
          whenever they like over the next 24 hours.
        </p>
        {error && <p className="error">{error}</p>}
      </article>
      <RecentGames<WordLadderGame>
        type="wordLadder"
        member={member}
        describe={(g) => `Word Ladder (${g.length} letters, ${g.puzzles.length} ${g.puzzles.length === 1 ? 'round' : 'rounds'})`}
      />
    </section>
  );
}
