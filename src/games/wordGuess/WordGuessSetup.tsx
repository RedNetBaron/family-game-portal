import { useState } from 'react';
import { MAX_PER_ROUND, MIN_PER_ROUND, PER_ROUND_PRESETS, ROUND_COUNTS } from '../../../functions/shared/wordguess.js';
import type { Member } from '../../lib/useMember';
import type { Mode } from '../common/api';
import { ModeButtons, RecentGames } from '../common/Phases';
import { formatDuration } from '../letterGrid/logic';
import { createWordGuessGame, type WordGuessGame } from './api';
import { perRoundLabel, roundSeconds } from './logic';
import { HowToLink } from '../../components/HowToPlay';

export function WordGuessSetup({ member }: { member: Member }) {
  const [busy, setBusy] = useState<Mode | null>(null);
  const [error, setError] = useState('');
  const [rounds, setRounds] = useState(3);
  const [preset, setPreset] = useState<number | 'custom'>(180);
  const [custom, setCustom] = useState('150');

  const perRound = preset === 'custom' ? parseInt(custom, 10) || 0 : preset;
  const timeOk = perRound >= MIN_PER_ROUND && perRound <= MAX_PER_ROUND;

  async function start(mode: Mode) {
    if (!timeOk) return;
    setBusy(mode);
    setError('');
    try {
      const id = await createWordGuessGame(member, mode, { rounds, perRound });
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
        <h2 className="with-icon"><img src="/icons/word-guess.png" alt="" width="40" height="40" />Word Guess</h2>
        <HowToLink game="word-guess" />
      </header>

      <a className="card menu-item" href="#/games/daily-word">
        <span>
          <strong>⭐ Daily Word</strong>
          <small>One word a day for the whole family. Counts toward the monthly scoreboard.</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </a>

      <article className="card game">
        <h3>New game</h3>
        <p>
          Just like Daily Word, but play anytime with a fresh word each round. Guess the 5-letter word in 6 tries.
          Orange = right letter in the right spot, gold = in the word somewhere else. Getting it in 1 or 2 guesses
          scores 10, 3 scores 8, 4 scores 6, 5 scores 4 and 6 scores 2. Finish fast for up to 5 bonus points.
        </p>

        <fieldset className="choice">
          <legend>Rounds</legend>
          <div className="chips">
            {ROUND_COUNTS.map((n) => (
              <button key={n} type="button" className={rounds === n ? 'chip on' : 'chip'} aria-pressed={rounds === n} onClick={() => setRounds(n)}>
                {n}
              </button>
            ))}
          </div>
          <p className="hint">Each round is a new word.</p>
        </fieldset>

        <fieldset className="choice">
          <legend>Time per round</legend>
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
                <input inputMode="numeric" value={custom} maxLength={3} onChange={(e) => setCustom(e.target.value.replace(/\D/g, ''))} aria-label="Seconds per round" />
                sec
              </label>
              {!timeOk && <span className="error">Pick between {MIN_PER_ROUND / 60} and {MAX_PER_ROUND / 60} minutes.</span>}
            </div>
          )}
        </fieldset>

        <ModeButtons disabled={!timeOk} busy={busy} onStart={start} />
        <p className="hint">
          {timeOk ? `${rounds} ${rounds === 1 ? 'word' : 'words'}, ${perRoundLabel(perRound)} each (up to ${formatDuration(Math.ceil(roundSeconds(rounds, perRound) / 60) * 60)} in all). ` : ''}
          <strong>Live:</strong> everyone plays together. <strong>Take turns:</strong> everyone gets the same words
          whenever they like over the next 24 hours.
        </p>
        {error && <p className="error">{error}</p>}
      </article>
      <RecentGames<WordGuessGame>
        type="wordGuess"
        member={member}
        describe={(g) => `Word Guess (${g.words.length} ${g.words.length === 1 ? 'word' : 'words'}, ${perRoundLabel(g.perRound)})`}
      />
    </section>
  );
}
