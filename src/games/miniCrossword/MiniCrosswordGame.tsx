import { useCallback, useEffect, useRef } from 'react';
import { blankGrid } from '../../../functions/shared/crossword.js';
import { useNow } from '../../lib/useNow';
import type { Member } from '../../lib/useMember';
import { beginPlay, markDone, saveWords, submitPlay, type Play } from '../common/api';
import { CloseEarly, modeTitle, Countdown, Lobby, ms, RecordResult, TurnIntro, useGame, useMyPlay, usePlays } from '../common/Phases';
import { Loading, GameMissing } from '../../components/Loading';
import type { MiniCrosswordGame as Game } from './api';
import { CrosswordRunner } from './CrosswordRunner';
import { CrosswordBoard } from './CrosswordBoard';
import { perRoundLabel, roundResult, scoreMiniCrossword, timeText } from './logic';

export function MiniCrosswordGame({ gameId, member }: { gameId: string; member: Member }) {
  const game = useGame<Game>(gameId);
  const myPlay = useMyPlay(gameId, member.uid);
  const now = useNow(500);

  if (game === undefined || myPlay === undefined) return <Loading text="Loading game" />;
  if (game === null) return <GameMissing />;

  const endsAt = ms(game.endsAt);
  const startAt = ms(game.startAt);
  const submitted = !!myPlay?.submittedAt;
  const gameOver = endsAt !== null && now > endsAt;
  const n = game.puzzles.length;
  const roundsText = `${n} ${n === 1 ? 'round' : 'rounds'}`;

  let body: React.ReactNode;
  if (game.mode === 'live') {
    const joined = !!game.players[member.uid];
    if (game.status === 'lobby') {
      body = <Lobby game={game} member={member} joined={joined} what={`mini crosswords (${roundsText})`} />;
    } else if (!joined) {
      body = gameOver ? <Results game={game} member={member} /> : <p className="card">This round started without you. Results will show here when it ends.</p>;
    } else if (startAt !== null && now < startAt) {
      body = <Countdown seconds={Math.ceil((startAt - now) / 1000)} />;
    } else if (!submitted && endsAt !== null && now < endsAt + 5000) {
      body = <PlayRound game={game} member={member} play={myPlay} deadline={endsAt} />;
    } else {
      body = <Results game={game} member={member} />;
    }
  } else {
    const myDeadline = myPlay?.startedAt ? ms(myPlay.startedAt)! + game.seconds * 1000 : null;
    if (submitted || gameOver) {
      body = <Results game={game} member={member} />;
    } else if (!myPlay) {
      body = (
        <TurnIntro game={game} member={member}>
          You'll get <strong>{n === 1 ? 'one mini crossword' : `${n} mini crosswords`}</strong> with{' '}
          <strong>{perRoundLabel(game.perRound)}</strong> each. Tap a square, then type. Tap it again to switch between
          across and down.
        </TurnIntro>
      );
    } else if (myDeadline !== null) {
      body = <PlayRound game={game} member={member} play={myPlay} deadline={myDeadline} />;
    }
  }

  return (
    <section className="lg xw-page">
      <header className="lg-head">
        <a href="#/games/mini-crossword" className="link">‹ Mini Crossword</a>
        <h2>{modeTitle(game.mode)}</h2>
        <span className="badge">
          {roundsText} · {perRoundLabel(game.perRound)}
        </span>
      </header>
      {body}
    </section>
  );
}

function PlayRound({ game, member, play, deadline }: { game: Game; member: Member; play: Play | null; deadline: number }) {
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

  if (!play) return <Loading text="Starting" />;
  return <CrosswordRunner puzzles={game.puzzles} perRound={game.perRound} deadline={deadline} initial={play.words} onRound={onRound} onFinish={onFinish} />;
}

function Results({ game, member }: { game: Game; member: Member }) {
  const plays = usePlays(game.id);
  const now = useNow(1000);
  if (!plays) return <Loading text="Loading results" />;

  const done = plays.filter((p) => p.submittedAt);
  const endsAt = ms(game.endsAt);
  const over = endsAt !== null && now > endsAt + (game.mode === 'live' ? 5000 : 0);
  const waiting = Object.entries(game.players)
    .filter(([uid]) => !done.some((p) => p.uid === uid))
    .map(([, name]) => name);
  const final = over || (game.mode === 'live' && waiting.length === 0);
  const standings = scoreMiniCrossword(game.puzzles, game.perRound, done.map((p) => ({ uid: p.uid, name: p.name, rounds: p.words })));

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
                {r.name} {r.solved > 0 && <small className="hint">✅ {r.solved}</small>}
              </span>
              <span className="pts">{r.score}</span>
            </li>
          ))}
        </ol>
        <p className="hint">Solved = 10 plus up to 5 for speed. Not solved = 1 per right word, up to 5.</p>
      </div>

      {game.puzzles.map((pz, i) => {
        const rows = done
          .map((pl) => ({ pl, r: roundResult(pz, pl.words[i], game.perRound) }))
          .sort((a, b) => b.r.points - a.r.points || (a.r.ms ?? 1e9) - (b.r.ms ?? 1e9));
        return (
          <details key={i} className="card tq-review" open={game.puzzles.length === 1}>
            <summary>{game.puzzles.length > 1 ? `Puzzle ${i + 1}: answers` : 'Answers'}</summary>
            <CrosswordBoard pattern={blankGrid(pz.grid)} clues={pz.clues} fill={pz.grid} answer={pz.grid} />
            <ul className="cc-guesses">
              {rows.map(({ pl, r }) => (
                <li key={pl.uid} className={pl.uid === member.uid ? 'me' : ''}>
                  <span className="who">{pl.name}</span>
                  <span className="g">{r.solved ? '✅' : `${r.words}/${r.total}`}</span>
                  <span className="off">{r.solved ? `solved ${timeText(r.ms!)}` : 'words right'}</span>
                  <span className="pts">+{r.points}</span>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </div>
  );
}
