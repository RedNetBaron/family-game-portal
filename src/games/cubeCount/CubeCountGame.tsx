import { useCallback, useEffect, useRef } from 'react';
import { hiddenCubes } from '../../../functions/shared/cubes.js';
import { useNow } from '../../lib/useNow';
import type { Member } from '../../lib/useMember';
import { beginPlay, markDone, saveWords, submitPlay, type Play } from '../common/api';
import { CloseEarly, modeTitle, Countdown, Lobby, ms, RecordResult, TurnIntro, useGame, useMyPlay, usePlays } from '../common/Phases';
import { Loading, GameMissing } from '../../components/Loading';
import type { CubeCountGame as Game } from './api';
import { CubeRunner } from './CubeRunner';
import { CubeView, RevealLegend } from './CubeView';
import { LEVEL_INFO, offText, perRoundLabel, roundResult, scoreCubeCount } from './logic';

export function CubeCountGame({ gameId, member }: { gameId: string; member: Member }) {
  const game = useGame<Game>(gameId);
  const myPlay = useMyPlay(gameId, member.uid);
  const now = useNow(500);

  if (game === undefined || myPlay === undefined) return <Loading text="Loading game" />;
  if (game === null) return <GameMissing />;

  const endsAt = ms(game.endsAt);
  const startAt = ms(game.startAt);
  const submitted = !!myPlay?.submittedAt;
  const gameOver = endsAt !== null && now > endsAt;
  const n = game.piles.length;
  const roundsText = `${n} ${n === 1 ? 'round' : 'rounds'}`;
  const level = LEVEL_INFO.find((l) => l.id === game.level)?.label ?? '';

  let body: React.ReactNode;
  if (game.mode === 'live') {
    const joined = !!game.players[member.uid];
    if (game.status === 'lobby') {
      body = <Lobby game={game} member={member} joined={joined} what={`piles of cubes (${roundsText})`} />;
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
          You'll get <strong>{n === 1 ? 'one pile' : `${n} piles`}</strong> of cubes ({level.toLowerCase()}) with{' '}
          <strong>{perRoundLabel(game.perRound)}</strong> each. Drag to spin each pile, then type how many cubes you count.
          One guess per pile.
        </TurnIntro>
      );
    } else if (myDeadline !== null) {
      body = <PlayRound game={game} member={member} play={myPlay} deadline={myDeadline} />;
    }
  }

  return (
    <section className="lg cc-page">
      <header className="lg-head">
        <a href="#/games/cube-count" className="link">‹ Cube Count</a>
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
  return <CubeRunner piles={game.piles} perRound={game.perRound} deadline={deadline} initial={play.words} onRound={onRound} onFinish={onFinish} />;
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
  const standings = scoreCubeCount(game.piles, game.perRound, done.map((p) => ({ uid: p.uid, name: p.name, rounds: p.words })));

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
                {r.name} {r.exact > 0 && <small className="hint">🎯 {r.exact}</small>}
              </span>
              <span className="pts">{r.score}</span>
            </li>
          ))}
        </ol>
        <p className="hint">Exact = 10 plus up to 5 for speed. Off by 1 = 6, off by 2 = 3.</p>
      </div>

      {game.piles.map((pile, i) => {
        const rows = done
          .map((pl) => ({ pl, r: roundResult(pile, pl.words[i], game.perRound) }))
          .sort((a, b) => b.r.points - a.r.points || (a.r.off ?? 99) - (b.r.off ?? 99));
        const answer = rows[0]?.r.answer ?? roundResult(pile, undefined, game.perRound).answer;
        return (
          <details key={i} className="card tq-review" open={game.piles.length === 1}>
            <summary>
              {game.piles.length > 1 ? `Round ${i + 1}: ` : ''}
              {answer} cubes ({hiddenCubes(pile).length} hidden)
            </summary>
            <CubeView pile={pile} reveal height={240} hint={false} />
            <RevealLegend pile={pile} />
            <ul className="cc-guesses">
              {rows.map(({ pl, r }) => (
                <li key={pl.uid} className={pl.uid === member.uid ? 'me' : ''}>
                  <span className="who">{pl.name}</span>
                  <span className="g">{r.guess ?? '–'}</span>
                  <span className={r.off === 0 ? 'off exact' : 'off'}>{r.off === 0 ? '🎯 ' : ''}{offText(r.off, r.ms)}</span>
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
