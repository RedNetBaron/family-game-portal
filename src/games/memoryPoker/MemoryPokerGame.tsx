import { useCallback, useEffect, useRef, useState } from 'react';
import { placements } from '../../../functions/shared/scoring.js';
import { useNow } from '../../lib/useNow';
import type { Member } from '../../lib/useMember';
import { beginPlay, markDone, saveWords, submitPlay, type Play } from '../common/api';
import { CloseEarly, modeTitle, Countdown, Lobby, ms, RecordResult, TurnIntro, useGame, useMyPlay, usePlays } from '../common/Phases';
import type { MemoryPokerGame as Game } from './api';
import { MiniHand, PlayingCard, useFlipUp } from './Cards';
import { bestHand, CATEGORY_NAMES, handFor, NO_LIMIT, PICKS, rankHands, timeLabel } from './logic';

export function MemoryPokerGame({ gameId, member }: { gameId: string; member: Member }) {
  const game = useGame<Game>(gameId);
  const myPlay = useMyPlay(gameId, member.uid);
  const now = useNow(250);

  if (game === undefined || myPlay === undefined) return <p className="center">Loading game…</p>;
  if (game === null) return <p className="center">This game doesn't exist anymore.</p>;

  const endsAt = ms(game.endsAt);
  const startAt = ms(game.startAt);
  const submitted = !!myPlay?.submittedAt;
  const gameOver = endsAt !== null && now > endsAt;

  let body: React.ReactNode;
  if (game.mode === 'live') {
    const joined = !!game.players[member.uid];
    if (game.status === 'lobby') {
      body = <Lobby game={game} member={member} joined={joined} what="16 cards" minPlayers={2} />;
    } else if (!joined) {
      body = gameOver ? <Results game={game} member={member} /> : <p className="card">This round started without you. Results will show here when it ends.</p>;
    } else if (startAt !== null && now < startAt) {
      body = <Countdown seconds={Math.ceil((startAt - now) / 1000)} />;
    } else if (!submitted && startAt !== null && endsAt !== null && now < endsAt + 5000) {
      body = <PlayRound game={game} member={member} play={myPlay} start={startAt} deadline={endsAt} now={now} />;
    } else {
      body = <Results game={game} member={member} />;
    }
  } else {
    const myStart = myPlay?.startedAt ? ms(myPlay.startedAt)! : null;
    if (submitted || gameOver) {
      body = <Results game={game} member={member} />;
    } else if (!myPlay) {
      body = (
        <TurnIntro game={game} member={member}>
          You'll see 16 cards for <strong>{game.look} seconds</strong>. Then they flip face down, 3 community cards
          appear, and you pick 2 cards {game.pick >= NO_LIMIT ? 'with no rush' : <>in <strong>{game.pick} seconds</strong></>}.
          {game.mode === 'solo' && <> Your target is the best hand these cards can make. It shows when you pick.</>}
        </TurnIntro>
      );
    } else if (myStart !== null) {
      body = <PlayRound game={game} member={member} play={myPlay} start={myStart} deadline={myStart + game.seconds * 1000} now={now} />;
    }
  }

  return (
    <section className="lg mp">
      <header className="lg-head">
        <a href="#/games/memory-poker" className="link">‹ Memory Poker</a>
        <h2>{modeTitle(game.mode)}</h2>
        <span className="badge">
          {game.mode === 'live' ? `${Object.keys(game.players).length} players` : `${game.look}s look`}
        </span>
      </header>
      {body}
    </section>
  );
}

function PlayRound({ game, member, play, start, deadline, now }: {
  game: Game;
  member: Member;
  play: Play | null;
  start: number;
  deadline: number;
  now: number;
}) {
  const started = useRef(false);
  const finished = useRef(false);
  const [picks, setPicks] = useState<number[]>(() => (play?.words ?? []).map(Number).filter((n) => Number.isInteger(n)).slice(0, PICKS));
  const picksRef = useRef(picks);
  picksRef.current = picks;

  useEffect(() => {
    if (!play && !started.current) {
      started.current = true;
      beginPlay(game, member).catch(() => undefined);
    }
  }, [play, game, member]);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    submitPlay(game.id, member.uid, picksRef.current.map(String)).catch(() => { finished.current = false; });
  }, [game.id, member.uid]);

  // Time's up: turn in whatever is picked.
  useEffect(() => {
    if (play && now > deadline) finish();
  }, [now, deadline, play, finish]);

  if (!play) return <p className="center">Starting…</p>;

  const lookEnds = start + game.look * 1000;
  if (now < lookEnds) {
    const left = Math.max(0, (lookEnds - now) / 1000);
    return (
      <>
        <div className="lg-status">
          <span className="lg-score">👀 Memorize the cards</span>
          <span className={`lg-timer ${left < 5 ? 'urgent' : ''}`}>{Math.ceil(left)}s</span>
        </div>
        <div className="tq-bar" aria-hidden="true"><div style={{ width: `${(left / game.look) * 100}%` }} /></div>
        <div className="mp-grid">
          {game.cards.map((c, i) => <PlayingCard key={i} card={c} />)}
        </div>
        <p className="hint mp-center">The cards flip face down when time runs out. The 3 community cards are a surprise.</p>
      </>
    );
  }

  if (now > deadline) return <p className="center">Time! Turning in your cards…</p>;

  function toggle(i: number) {
    if (finished.current) return;
    const cur = picksRef.current;
    const next = cur.includes(i) ? cur.filter((x) => x !== i) : cur.length < PICKS ? [...cur, i] : cur;
    if (next === cur) return;
    picksRef.current = next;
    setPicks(next);
    saveWords(game.id, member.uid, next.map(String)).catch(() => undefined);
  }

  const left = Math.max(0, (deadline - now) / 1000);
  const noLimit = game.pick >= NO_LIMIT;
  return (
    <div className="mp-pick">
      <div className="lg-status">
        <span className="lg-score">🃏 Pick {PICKS} cards</span>
        {(!noLimit || left < 60) && <span className={`lg-timer ${left < 10 ? 'urgent' : ''}`}>{Math.ceil(left)}s</span>}
      </div>
      {game.mode === 'solo' && (
        <p className="mp-target">🎯 Target: <b>{CATEGORY_NAMES[bestHand(game.cards, game.community).hand.category]}</b> or better</p>
      )}
      <p className="mp-label">Community cards</p>
      <div className="mp-comm mp-deal">
        {game.community.map((c) => <PlayingCard key={c} card={c} />)}
      </div>
      <div className="mp-grid">
        {game.cards.map((c, i) => {
          const at = picks.indexOf(i);
          return (
            <PlayingCard
              key={i}
              card={c}
              down
              className={at >= 0 ? 'sel' : ''}
              tick={at >= 0 ? at + 1 : undefined}
              onClick={() => toggle(i)}
              label={`Card ${i + 1}${at >= 0 ? ', picked' : ''}`}
            />
          );
        })}
      </div>
      <div className="done-row">
        <span className="cnt">{picks.length} of {PICKS}</span>
        <button className="primary" disabled={picks.length !== PICKS} onClick={finish}>Done</button>
      </div>
      {picks.length === PICKS && <p className="hint mp-center">Tap a picked card again to change it.</p>}
    </div>
  );
}

/** Short tag for a player on the cards they picked: GameMaster -> GM, Sonjon -> So. */
function tagOf(name: string) {
  const caps = name.replace(/[^A-Z]/g, '');
  return caps.length >= 2 ? caps.slice(0, 3) : name.slice(0, 2);
}

function Results({ game, member }: { game: Game; member: Member }) {
  const plays = usePlays(game.id);
  const now = useNow(1000);
  const flipped = useFlipUp(250);
  if (!plays) return <p className="center">Loading results…</p>;
  if (game.mode === 'solo') return <SoloResults game={game} member={member} plays={plays} flipped={flipped} />;

  const done = plays.filter((p) => p.submittedAt);
  const endsAt = ms(game.endsAt);
  const over = endsAt !== null && now > endsAt + (game.mode === 'live' ? 5000 : 0);
  const waiting = Object.entries(game.players)
    .filter(([uid]) => !done.some((p) => p.uid === uid))
    .map(([, name]) => name);
  const final = over || (game.mode === 'live' && waiting.length === 0);
  if (final && game.mode === 'live' && game.status === 'started' && game.createdBy === member.uid) markDone(game.id);

  const ranked = rankHands(game.cards, game.community, done);
  const points = placements(ranked.map((r) => ({ uid: r.uid, name: r.name, score: r.hand.score })));
  const minePlay = done.find((p) => p.uid === member.uid);
  const mine = minePlay ? handFor(game.cards, game.community, minePlay.words) : null;

  // Who picked each card (shown once results are final).
  const pickedBy = new Map<number, string[]>();
  if (final) ranked.forEach((r) => r.picks.forEach((i) => pickedBy.set(i, [...(pickedBy.get(i) ?? []), tagOf(r.name)])));

  return (
    <div className="lg-results">
      <RecordResult game={game} over={final} rows={ranked.map((r) => ({ uid: r.uid, name: r.name, score: r.hand.score, detail: r.hand.name }))} />
      {!final && (
        <div className="card">
          <h3>Waiting for others</h3>
          <p className="hint">
            {waiting.length ? `Still playing: ${waiting.join(', ')}. ` : ''}
            Everyone's hands are shown when the game ends
            {game.mode === 'turns' && endsAt ? ` (${new Date(endsAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })})` : ''}.
          </p>
          <CloseEarly game={game} member={member} />
        </div>
      )}
      <div className="mp-comm">
        {game.community.map((c) => <PlayingCard key={c} card={c} />)}
      </div>
      {mine && <p className="mp-big">Your hand: <b>{mine.hand.name}</b></p>}
      <div className="mp-grid">
        {game.cards.map((c, i) => {
          const isMine = !!mine?.picks.includes(i);
          const tags = pickedBy.get(i);
          return (
            <PlayingCard
              key={i}
              card={c}
              down={!flipped}
              className={isMine ? 'mine' : final && !tags ? 'dim' : ''}
              tags={tags}
            />
          );
        })}
      </div>

      {final && <div className="card">
        <h3>Final results</h3>
        <>
            <ol className="lg-standings mp-standings">
              {ranked.map((r) => {
                const tied = ranked.filter((x) => x.place === r.place).length > 1;
                const pts = points[r.uid]?.points ?? 0;
                return (
                  <li key={r.uid} className={r.uid === member.uid ? 'me' : ''}>
                    <span className="place">{r.place === 1 && r.hand.score > 0 && ranked.length > 1 ? '🏆' : `${r.place}.`}</span>
                    <span className="who">{r.name}{tied && <span className="tie">tie</span>}</span>
                    <span className="pts">+{pts}</span>
                    <span className="hn">
                      {r.hand.name}
                      {r.picks.length === PICKS && <MiniHand five={r.five} picked={PICKS} />}
                    </span>
                  </li>
                );
              })}
            </ol>
            {ranked.length < 2 && <p className="hint">Only one person played, so this game earns just the 1 point for playing.</p>}
            <p className="hint">Tied hands share the place, and the next place is skipped. Scoreboard points: 1st = 5, 2nd = 3, 3rd = 2, everyone else who played = 1.</p>
        </>
      </div>}
      <p className="hint mp-center">Memorize {timeLabel(game.look)} · pick {timeLabel(game.pick)}</p>
    </div>
  );
}

/** Practice: how your hand compares with the best hand the deal allowed. */
function SoloResults({ game, member, plays, flipped }: { game: Game; member: Member; plays: Play[]; flipped: boolean }) {
  const minePlay = plays.find((p) => p.uid === member.uid && p.submittedAt);
  const mine = minePlay ? handFor(game.cards, game.community, minePlay.words) : null;
  const best = bestHand(game.cards, game.community);
  const target = CATEGORY_NAMES[best.hand.category];
  const verdict = !mine || mine.hand.category === 0
    ? 'No hand this time.'
    : mine.hand.score === best.hand.score
      ? '🎯 Perfect! That was the best hand possible.'
      : mine.hand.category >= best.hand.category
        ? `🎯 Target hit: ${target}!`
        : `Missed the target (${target}).`;
  return (
    <div className="lg-results">
      <RecordResult game={game} over={true} rows={[]} />
      <div className="card mp-solo">
        <p className="mp-verdict">{verdict}</p>
        {mine && mine.picks.length === PICKS && (
          <p>Your hand: <b>{mine.hand.name}</b><MiniHand five={mine.five} picked={PICKS} /></p>
        )}
        {(!mine || mine.hand.score !== best.hand.score) && (
          <p className="hint">Best possible: {best.hand.name}<MiniHand five={best.five} picked={PICKS} /></p>
        )}
      </div>
      <div className="mp-comm">
        {game.community.map((c) => <PlayingCard key={c} card={c} />)}
      </div>
      <div className="mp-grid">
        {game.cards.map((c, i) => (
          <PlayingCard
            key={i}
            card={c}
            down={!flipped}
            className={mine?.picks.includes(i) ? 'mine' : best.picks.includes(i) ? '' : 'dim'}
            tags={best.picks.includes(i) && !mine?.picks.includes(i) ? ['best'] : undefined}
          />
        ))}
      </div>
      <p className="hint mp-center">Memorize {timeLabel(game.look)} · pick {timeLabel(game.pick)}</p>
    </div>
  );
}
