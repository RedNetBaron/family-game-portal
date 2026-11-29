import { useCallback, useEffect, useMemo, useRef } from 'react';
import { shortestLadder, type WordLists } from '../../../functions/shared/ladder.js';
import { useNow } from '../../lib/useNow';
import type { Member } from '../../lib/useMember';
import { beginPlay, markDone, saveWords, submitPlay, type Play } from '../common/api';
import { CloseEarly, Countdown, Lobby, ms, RecordResult, TurnIntro, useGame, useMyPlay, usePlays } from '../common/Phases';
import type { WordLadderGame as Game } from './api';
import { ladderText } from './LadderBoard';
import { LadderRunner } from './LadderRunner';
import { roundResult, scoreWordLadder } from './logic';
import { useLadderLists } from './words';

export function WordLadderGame({ gameId, member }: { gameId: string; member: Member }) {
  const game = useGame<Game>(gameId);
  const myPlay = useMyPlay(gameId, member.uid);
  const lists = useLadderLists();
  const now = useNow(500);

  if (game === undefined || myPlay === undefined || !lists) return <p className="center">Loading game…</p>;
  if (game === null) return <p className="center">This game doesn't exist anymore.</p>;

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
      body = <Lobby game={game} member={member} joined={joined} what={`ladders (${roundsText})`} />;
    } else if (!joined) {
      body = gameOver ? <Results game={game} member={member} lists={lists} /> : <p className="card">This round started without you. Results will show here when it ends.</p>;
    } else if (startAt !== null && now < startAt) {
      body = <Countdown seconds={Math.ceil((startAt - now) / 1000)} />;
    } else if (!submitted && endsAt !== null && now < endsAt + 5000) {
      body = <PlayRound game={game} member={member} play={myPlay} deadline={endsAt} lists={lists} />;
    } else {
      body = <Results game={game} member={member} lists={lists} />;
    }
  } else {
    const myDeadline = myPlay?.startedAt ? ms(myPlay.startedAt)! + game.seconds * 1000 : null;
    if (submitted || gameOver) {
      body = <Results game={game} member={member} lists={lists} />;
    } else if (!myPlay) {
      body = (
        <TurnIntro game={game} member={member}>
          You'll get <strong>{roundsText}</strong> with <strong>{game.perRound} seconds</strong> each. Change one letter
          at a time to turn the start word into the goal word. Every step has to be a real word. Fewer steps and
          faster finishes score more.
        </TurnIntro>
      );
    } else if (myDeadline !== null) {
      body = <PlayRound game={game} member={member} play={myPlay} deadline={myDeadline} lists={lists} />;
    }
  }

  return (
    <section className="lg">
      <header className="lg-head">
        <a href="#/games/word-ladder" className="link">‹ Word Ladder</a>
        <h2>{game.mode === 'live' ? 'Live game' : 'Take turns'}</h2>
        <span className="badge">
          {roundsText} · {game.perRound}s
        </span>
      </header>
      {body}
    </section>
  );
}

function PlayRound({ game, member, play, deadline, lists }: { game: Game; member: Member; play: Play | null; deadline: number; lists: WordLists }) {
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
  return <LadderRunner lists={lists} puzzles={game.puzzles} perRound={game.perRound} deadline={deadline} initial={play.words} onRound={onRound} onFinish={onFinish} />;
}

function Results({ game, member, lists }: { game: Game; member: Member; lists: WordLists }) {
  const plays = usePlays(game.id);
  const now = useNow(1000);
  const ways = useMemo(() => game.puzzles.map((p) => shortestLadder(lists, p.start, p.end)), [game.puzzles, lists]);
  if (!plays) return <p className="center">Loading results…</p>;

  const done = plays.filter((p) => p.submittedAt);
  const endsAt = ms(game.endsAt);
  const over = endsAt !== null && now > endsAt + (game.mode === 'live' ? 5000 : 0);
  const waiting = Object.entries(game.players)
    .filter(([uid]) => !done.some((p) => p.uid === uid))
    .map(([, name]) => name);
  const final = over || (game.mode === 'live' && waiting.length === 0);
  const standings = scoreWordLadder(lists, game.puzzles, game.perRound, done.map((p) => ({ uid: p.uid, name: p.name, rounds: p.words })));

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
                {r.name} {r.atPar > 0 && <small className="hint">⭐ {r.atPar}</small>}
              </span>
              <span className="pts">{r.score}</span>
            </li>
          ))}
        </ol>
        <p className="hint">Fewest possible steps = 10, one more = 7, two more = 5, longer = 3, plus up to 5 for speed. ⭐ = ladders done in the fewest steps.</p>
      </div>

      {game.puzzles.map((p, i) => (
        <details key={i} className="card tq-review" open={game.puzzles.length === 1}>
          <summary>
            <span>
              Round {i + 1}: <strong>{p.start.toUpperCase()}</strong> to <strong>{p.end.toUpperCase()}</strong> <span className="hint">(fewest {p.par})</span>
            </span>
          </summary>
          {ways[i] && (
            <p className="hint">
              One way: <strong>{ladderText(ways[i]!)}</strong>
            </p>
          )}
          <ul className="nt-review">
            {done.map((pl) => {
              const r = roundResult(lists, p, pl.words[i], game.perRound);
              return (
                <li key={pl.uid} className={r.solved ? 'right' : ''}>
                  <span className="who">{pl.name}</span>
                  <span>
                    {r.solved ? `${r.steps} ${r.steps === 1 ? 'step' : 'steps'}${r.steps <= p.par ? ' ⭐' : ''}` : 'Not finished'}
                    {r.words.length > 0 && <small className="nt-how">{ladderText([p.start, ...r.words])}</small>}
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
