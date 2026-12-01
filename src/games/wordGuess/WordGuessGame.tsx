import { useCallback, useEffect, useRef } from 'react';
import { useNow } from '../../lib/useNow';
import type { Member } from '../../lib/useMember';
import { beginPlay, markDone, saveWords, submitPlay, type Play } from '../common/api';
import { CloseEarly, Countdown, Lobby, ms, RecordResult, TurnIntro, useGame, useMyPlay, usePlays } from '../common/Phases';
import type { WordGuessGame as Game } from './api';
import { GuessTiles } from './GuessBoard';
import { GuessRunner } from './GuessRunner';
import { perRoundLabel, roundResult, scoreWordGuess } from './logic';
import { useGuessLists } from './words';

export function WordGuessGame({ gameId, member }: { gameId: string; member: Member }) {
  const game = useGame<Game>(gameId);
  const myPlay = useMyPlay(gameId, member.uid);
  const lists = useGuessLists();
  const now = useNow(500);

  if (game === undefined || myPlay === undefined || !lists) return <p className="center">Loading game…</p>;
  if (game === null) return <p className="center">This game doesn't exist anymore.</p>;

  const endsAt = ms(game.endsAt);
  const startAt = ms(game.startAt);
  const submitted = !!myPlay?.submittedAt;
  const gameOver = endsAt !== null && now > endsAt;
  const n = game.words.length;
  const wordsText = `${n} ${n === 1 ? 'word' : 'words'}`;
  const valid = lists.valid;

  let body: React.ReactNode;
  if (game.mode === 'live') {
    const joined = !!game.players[member.uid];
    if (game.status === 'lobby') {
      body = <Lobby game={game} member={member} joined={joined} what={`mystery words (${wordsText})`} />;
    } else if (!joined) {
      body = gameOver ? <Results game={game} member={member} valid={valid} /> : <p className="card">This round started without you. Results will show here when it ends.</p>;
    } else if (startAt !== null && now < startAt) {
      body = <Countdown seconds={Math.ceil((startAt - now) / 1000)} />;
    } else if (!submitted && endsAt !== null && now < endsAt + 5000) {
      body = <PlayRound game={game} member={member} play={myPlay} deadline={endsAt} valid={valid} />;
    } else {
      body = <Results game={game} member={member} valid={valid} />;
    }
  } else {
    const myDeadline = myPlay?.startedAt ? ms(myPlay.startedAt)! + game.seconds * 1000 : null;
    if (submitted || gameOver) {
      body = <Results game={game} member={member} valid={valid} />;
    } else if (!myPlay) {
      body = (
        <TurnIntro game={game} member={member}>
          You'll get <strong>{wordsText}</strong> with <strong>{perRoundLabel(game.perRound)}</strong> each. Guess each
          5-letter word in 6 tries. Fewer guesses and faster finishes score more.
        </TurnIntro>
      );
    } else if (myDeadline !== null) {
      body = <PlayRound game={game} member={member} play={myPlay} deadline={myDeadline} valid={valid} />;
    }
  }

  return (
    <section className="lg">
      <header className="lg-head">
        <a href="#/games/word-guess" className="link">‹ Word Guess</a>
        <h2>{game.mode === 'live' ? 'Live game' : 'Take turns'}</h2>
        <span className="badge">
          {wordsText} · {perRoundLabel(game.perRound)}
        </span>
      </header>
      {body}
    </section>
  );
}

function PlayRound({ game, member, play, deadline, valid }: { game: Game; member: Member; play: Play | null; deadline: number; valid: Set<string> }) {
  const started = useRef(false);
  useEffect(() => {
    if (!play && !started.current) {
      started.current = true;
      beginPlay(game, member).catch(() => undefined);
    }
  }, [play, game, member]);

  const onRound = useCallback((rounds: string[]) => {
    saveWords(game.id, member.uid, rounds).catch(() => undefined);
  }, [game.id, member.uid]);
  const onFinish = useCallback((rounds: string[]) => {
    submitPlay(game.id, member.uid, rounds).catch(() => undefined);
  }, [game.id, member.uid]);

  if (!play) return <p className="center">Starting…</p>;
  return <GuessRunner valid={valid} words={game.words} perRound={game.perRound} deadline={deadline} initial={play.words} onRound={onRound} onFinish={onFinish} />;
}

function Results({ game, member, valid }: { game: Game; member: Member; valid: Set<string> }) {
  const plays = usePlays(game.id);
  const now = useNow(1000);
  if (!plays) return <p className="center">Loading results…</p>;

  const done = plays.filter((p) => p.submittedAt);
  const endsAt = ms(game.endsAt);
  const over = endsAt !== null && now > endsAt + (game.mode === 'live' ? 5000 : 0);
  const waiting = Object.entries(game.players)
    .filter(([uid]) => !done.some((p) => p.uid === uid))
    .map(([, name]) => name);
  const final = over || (game.mode === 'live' && waiting.length === 0);
  const standings = scoreWordGuess(valid, game.words, game.perRound, done.map((p) => ({ uid: p.uid, name: p.name, rounds: p.words })));

  if (final && game.mode === 'live' && game.status === 'started' && game.createdBy === member.uid) markDone(game.id);

  return (
    <div className="lg-results">
      <RecordResult game={game} over={final} rows={standings.map((r) => ({ uid: r.uid, name: r.name, score: r.score }))} />
      <div className="card">
        <h3>{final ? 'Final results' : 'Standings so far'}</h3>
        {!final && (
          <p className="hint">
            {waiting.length ? `Still playing: ${waiting.join(', ')}. ` : ''}
            {game.mode === 'turns' && endsAt ? `Others can play until ${new Date(endsAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.` : ''}
          </p>
        )}
        <CloseEarly game={game} member={member} />
        <ol className="lg-standings">
          {standings.map((r, i) => (
            <li key={r.uid} className={r.uid === member.uid ? 'me' : ''}>
              <span className="place">{final && i === 0 && r.score > 0 ? '🏆' : `${i + 1}.`}</span>
              <span className="who">
                {r.name} <small className="hint">{r.solved} of {game.words.length} solved</small>
              </span>
              <span className="pts">{r.score}</span>
            </li>
          ))}
        </ol>
        <p className="hint">Solved in 1 or 2 guesses = 10, 3 = 8, 4 = 6, 5 = 4, 6 = 2, plus up to 5 for speed.</p>
      </div>

      {game.words.map((w, i) => (
        <details key={i} className="card tq-review" open={game.words.length === 1}>
          <summary>
            <span>
              Word {i + 1}: <strong>{w.toUpperCase()}</strong>
            </span>
          </summary>
          <ul className="nt-review">
            {done.map((pl) => {
              const r = roundResult(valid, w, pl.words[i], game.perRound);
              return (
                <li key={pl.uid} className={r.solved ? 'right' : ''}>
                  <span className="who">{pl.name}</span>
                  <span>
                    {r.solved ? `${r.guesses.length}/6` : 'X/6'}
                    {r.guesses.length > 0 && <GuessTiles guesses={r.guesses} marks={r.marks} small />}
                  </span>
                  <span className="pts">{r.points ? `+${r.points}` : '0'}</span>
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </div>
  );
}
