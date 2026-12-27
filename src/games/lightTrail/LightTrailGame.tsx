import { useEffect, useRef, useState } from 'react';
import { placements } from '../../../functions/shared/scoring.js';
import { useNow } from '../../lib/useNow';
import type { Member } from '../../lib/useMember';
import { beginPlay, saveWords, submitPlay, type Play } from '../common/api';
import { CloseEarly, Countdown, Lobby, modeTitle, ms, RecordResult, TurnIntro, useGame, useMyPlay, usePlays } from '../common/Phases';
import { finishLive, type LightTrailGame as Game } from './api';
import { getBest, saveBest } from './best';
import { decodeScore, encodeScore, isLastStanding, livePlayers, SPEED_LABELS, type LivePlayer } from './logic';
import { TrailDots } from './Trail';
import { TrailRunner } from './TrailRunner';

export function LightTrailGame({ gameId, member }: { gameId: string; member: Member }) {
  const game = useGame<Game>(gameId);
  const myPlay = useMyPlay(gameId, member.uid);
  const now = useNow(250);
  /** The round is on this screen. Stays true a moment after the last tap, so the ending can be seen. */
  const [playing, setPlaying] = useState(false);
  const [closed, setClosed] = useState(false);

  const submitted = !!myPlay?.submittedAt;
  const endsAt = ms(game?.endsAt);
  const startAt = ms(game?.startAt);
  const live = game?.mode === 'live';
  const over = !!game && (game.status === 'done' || (endsAt !== null && now > endsAt));
  // One try: leaving partway through a take-turns or practice trail ends it at the score so far.
  const abandoned = !!game && !live && !playing && !!myPlay && !submitted && myPlay.words.length > 0;
  const canPlay = !!game && myPlay !== undefined && !submitted && !over && !abandoned
    && (live ? game.status === 'started' && !!game.players[member.uid] && startAt !== null && now >= startAt : !!myPlay);

  useEffect(() => {
    if (canPlay) setPlaying(true);
  }, [canPlay]);
  useEffect(() => {
    if (abandoned && !over) submitPlay(gameId, member.uid, myPlay!.words).catch(() => undefined);
  }, [abandoned, over, gameId, member.uid, myPlay]);

  if (game === undefined || myPlay === undefined) return <p className="center">Loading game…</p>;
  if (game === null) return <p className="center">This game doesn't exist anymore.</p>;

  let body: React.ReactNode;
  if (playing && !closed) {
    body = live
      ? <LiveRound game={game} member={member} play={myPlay} start={startAt!} onClose={() => setClosed(true)} />
      : <SoloRound game={game} member={member} onClose={() => setClosed(true)} />;
  } else if (live && game.status === 'lobby') {
    body = (
      <Lobby
        game={game}
        member={member}
        joined={!!game.players[member.uid]}
        what="trail"
        hostHint="When everyone is in, press Start. Everyone follows the same trail together, and the last one still in wins."
      />
    );
  } else if (live && !over && startAt !== null && now < startAt && game.players[member.uid]) {
    body = <Countdown seconds={Math.ceil((startAt - now) / 1000)} />;
  } else if (!live && !myPlay && !over) {
    body = (
      <TurnIntro game={game} member={member}>
        Watch the lights, then tap the same trail back. It grows by one light each round. One miss, or 5 seconds
        without a tap, and you're out.{game.mode === 'turns' && ' You get one try, and leaving the page ends it.'}
      </TurnIntro>
    );
  } else if (canPlay) {
    body = <p className="center">Starting…</p>;
  } else {
    body = <Results game={game} member={member} over={over} />;
  }

  return (
    <section className="lg lt">
      <header className="lg-head">
        <a href="#/games/light-trail" className="link">‹ Light Trail</a>
        <h2>{modeTitle(game.mode)}</h2>
        <span className="badge">{SPEED_LABELS[game.speed]}</span>
      </header>
      {body}
    </section>
  );
}

/** Take turns and practice: your own pace. */
function SoloRound({ game, member, onClose }: { game: Game; member: Member; onClose: () => void }) {
  const [best] = useState(() => getBest(member.uid, game.speed));
  const save = useSaver(game.id, member.uid);
  return (
    <TrailRunner trail={game.trail} speed={game.speed} onScore={save.progress} onOver={save.finish} onClose={onClose}>
      <p className="hint lt-foot">
        {game.mode === 'solo' ? (best ? `Your best on ${SPEED_LABELS[game.speed]}: ${best}` : 'One wrong tap ends the round.') : 'One try. One wrong tap ends it.'}
      </p>
    </TrailRunner>
  );
}

function LiveRound({ game, member, play, start, onClose }: { game: Game; member: Member; play: Play | null; start: number; onClose: () => void }) {
  const [resume] = useState(() => decodeScore(play?.words));
  const rows = useLivePlayers(game);
  const begun = useRef(false);
  useEffect(() => {
    if (play || begun.current) return;
    begun.current = true;
    beginPlay(game, member).catch(() => { begun.current = false; });
  }, [play, game, member]);
  const save = useSaver(game.id, member.uid, !!play);
  // Your own row can lag behind your last tap, which only delays the win by a moment.
  return (
    <TrailRunner
      trail={game.trail}
      speed={game.speed}
      liveStart={start}
      resume={resume}
      won={!!rows && isLastStanding(rows, member.uid)}
      onScore={save.progress}
      onOver={save.finish}
      onClose={onClose}
    >
      {rows && <Chips rows={rows} me={member.uid} />}
    </TrailRunner>
  );
}

/** Saves the score after each round, and turns the play in when the try ends (even if the play record is still being created). */
function useSaver(gameId: string, uid: string, ready = true) {
  const score = useRef(0);
  const [ended, setEnded] = useState(false);
  const sent = useRef(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!ended || !ready || sent.current) return;
    sent.current = true;
    submitPlay(gameId, uid, encodeScore(score.current)).catch(() => {
      sent.current = false;
      if (retry < 10) setTimeout(() => setRetry((r) => r + 1), 1500);
    });
  }, [ended, ready, retry, gameId, uid]);
  return {
    progress(n: number) {
      score.current = n;
      if (ready) saveWords(gameId, uid, encodeScore(n)).catch(() => undefined);
    },
    finish(n: number) {
      score.current = n;
      setEnded(true);
    },
  };
}

/** Live: everyone's progress. Ends the game once nobody is left in. */
function useLivePlayers(game: Game): LivePlayer[] | null {
  const plays = usePlays(game.id);
  const now = useNow(500);
  const start = ms(game.startAt);
  const running = game.mode === 'live' && game.status === 'started';
  const rows = plays && start !== null ? livePlayers(game.players, plays, game.speed, now - start) : null;
  const allOut = running && !!rows && rows.every((r) => r.out);
  const finishing = useRef(false);
  useEffect(() => {
    if (!allOut || finishing.current) return;
    finishing.current = true;
    // Refused when another player's phone got there first, which is fine.
    finishLive(game.id).catch(() => { setTimeout(() => { finishing.current = false; }, 3000); });
  }, [allOut, game.id, now]);
  return rows;
}

function Chips({ rows, me }: { rows: LivePlayer[]; me: string }) {
  return (
    <div className="lt-who">
      {rows.map((r) => (
        <span key={r.uid} className={r.out ? 'out' : ''}>
          {r.uid === me ? 'You' : r.name}{r.out ? ` out at ${r.score}` : ''}
        </span>
      ))}
    </div>
  );
}

function LiveWaiting({ game, member }: { game: Game; member: Member }) {
  const rows = useLivePlayers(game);
  if (!rows) return <p className="center">Loading…</p>;
  const mine = rows.find((r) => r.uid === member.uid);
  return (
    <div className="card lt-wait">
      {mine ? <p><span className="lt-big">{mine.score}</span>Your longest trail</p> : <p>This round started without you.</p>}
      <h3>Still going</h3>
      <Chips rows={rows} me={member.uid} />
      <p className="hint">The results show here as soon as the last player is out.</p>
    </div>
  );
}

function Results({ game, member, over }: { game: Game; member: Member; over: boolean }) {
  if (game.mode === 'live' && !over) return <LiveWaiting game={game} member={member} />;
  return <Standings game={game} member={member} over={over} />;
}

function Standings({ game, member, over }: { game: Game; member: Member; over: boolean }) {
  const plays = usePlays(game.id);
  if (!plays) return <p className="center">Loading results…</p>;
  if (game.mode === 'solo') return <SoloResults game={game} member={member} plays={plays} />;

  // Once the game is over, a try nobody finished counts at the score it reached.
  const rows = plays
    .filter((p) => p.submittedAt || over)
    .map((p) => ({ uid: p.uid, name: p.name, score: decodeScore(p.words) }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const places = placements(rows);
  const top = rows[0]?.score ?? 0;
  const mine = rows.find((r) => r.uid === member.uid);
  const endsAt = ms(game.endsAt);
  return (
    <div className="lg-results">
      <RecordResult game={game} over={over} rows={rows.map((r) => ({ ...r, detail: `A trail of ${r.score} ${r.score === 1 ? 'light' : 'lights'}` }))} />
      {!over && mine && (
        <div className="card lt-wait">
          <p><span className="lt-big">{mine.score}</span>Your longest trail. Your one try is in.</p>
        </div>
      )}
      <div className="card">
        <h3>{over ? 'Longest trails' : 'So far'}</h3>
        {rows.length ? (
          <ol className="lg-standings">
            {rows.map((r) => {
              const place = places[r.uid]?.place ?? 1;
              return (
                <li key={r.uid} className={r.uid === member.uid ? 'me' : ''}>
                  <span className="place">{over && place === 1 && r.score > 0 && rows.length > 1 ? '🏆' : `${place}.`}</span>
                  <span className="who">{r.name}</span>
                  <span className="pts">{r.score}</span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="hint">Nobody played this one.</p>
        )}
        {over ? (
          <p className="hint">
            {rows.length < 2 ? 'Only one person played, so this game earns just the 1 point for playing.' : 'Ties share the place. Scoreboard points: 1st = 5, 2nd = 3, 3rd = 2, everyone else who played = 1.'}
          </p>
        ) : (
          <>
            <p className="hint">
              {endsAt ? `Closes ${new Date(endsAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}. ` : ''}
              The trail stays hidden until then, so nobody gets a head start.
            </p>
            <CloseEarly game={game} member={member} />
          </>
        )}
      </div>
      {over && top > 0 && <TrailCard game={game} length={top} />}
    </div>
  );
}

function TrailCard({ game, length }: { game: Game; length: number }) {
  return (
    <div className="card">
      <h3>The trail</h3>
      <TrailDots length={length} pads={game.trail.slice(0, length)} />
    </div>
  );
}

/** The best before each practice game, so "new best" stays true while its results are on screen. */
const bestBefore = new Map<string, number>();

function SoloResults({ game, member, plays }: { game: Game; member: Member; plays: Play[] }) {
  const score = decodeScore(plays.find((p) => p.uid === member.uid)?.words);
  if (!bestBefore.has(game.id)) bestBefore.set(game.id, getBest(member.uid, game.speed));
  const before = bestBefore.get(game.id)!;
  useEffect(() => saveBest(member.uid, game.speed, score), [member.uid, game.speed, score]);
  return (
    <div className="lg-results">
      <RecordResult game={game} over={true} rows={[]} />
      <div className="card lt-wait">
        {score > before && <h3>New personal best!</h3>}
        <div className="lt-two">
          <p><span className="lt-big">{score}</span>This time</p>
          <p><span className="lt-big">{Math.max(before, score)}</span>Your best on {SPEED_LABELS[game.speed]}</p>
        </div>
      </div>
      {score > 0 && <TrailCard game={game} length={score} />}
    </div>
  );
}
