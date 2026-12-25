import { addDoc, collection, doc, onSnapshot, query, serverTimestamp, where, type Timestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DAILY_SECONDS, shortestLadder } from '../../../functions/shared/ladder.js';
import { familyDay } from '../../../functions/shared/scoring.js';
import { db, functions } from '../../lib/firebase';
import type { Member } from '../../lib/useMember';
import { useNow } from '../../lib/useNow';
import { ladderText, LadderBoard, Word } from './LadderBoard';
import { useLadderLists } from './words';
import { useTimeCues } from '../../lib/feedback';
import { StreakBadge } from '../../components/StreakBadge';
import { HowToLink } from '../../components/HowToPlay';
import { Loading } from '../../components/Loading';

type MyPlay = {
  start: string;
  end: string;
  par: number;
  startedAt: Timestamp;
  done: boolean;
  words?: string[];
  solved?: boolean;
  steps?: number;
  points?: number;
  seconds?: number;
  late?: boolean;
};
type Score = { uid: string; name: string; game?: string; solved: boolean; steps: number; par: number; points: number; seconds: number };

const call = httpsCallable<{ action: 'start' | 'submit'; day?: string; words?: string[] }, { serverNow?: number }>(functions, 'dailyLadder');
const minutes = DAILY_SECONDS / 60;

export function DailyLadder({ member }: { member: Member }) {
  const now = useNow(250);
  const lists = useLadderLists();
  const today = familyDay(now);
  // Stay on the day you started, even if midnight passes mid-puzzle.
  const [day, setDay] = useState(today);
  const [play, setPlay] = useState<MyPlay | null | undefined>(undefined);
  const [scores, setScores] = useState<Score[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [skew, setSkew] = useState(0);
  const [shared, setShared] = useState(false);
  // Reading your own play is refused until it exists, which ends the listener, so listen again after each call.
  const [listen, setListen] = useState(0);
  const words = useRef<string[]>([]);
  const submitted = useRef(false);

  useEffect(() => {
    if (play === null && day !== today) setDay(today);
  }, [play, day, today]);

  useEffect(() => {
    return onSnapshot(
      doc(db, 'dailyPlays', `wl_${day}_${member.uid}`),
      (snap) => setPlay(snap.exists() ? (snap.data() as MyPlay) : null),
      () => setPlay(null),
    );
  }, [day, member.uid, listen]);

  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'dailyScores'), where('day', '==', day)),
        (snap) => setScores(snap.docs.map((d) => d.data() as Score).filter((s) => s.game === 'dailyLadder')),
        () => undefined,
      ),
    [day],
  );

  async function start() {
    setBusy(true);
    setError('');
    try {
      const sent = Date.now();
      const res = await call({ action: 'start' });
      if (res.data.serverNow) setSkew(res.data.serverNow - (sent + Date.now()) / 2);
      setListen((n) => n + 1);
    } catch {
      setError("Couldn't start today's ladder. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (submitted.current) return;
    submitted.current = true;
    setBusy(true);
    setError('');
    try {
      await call({ action: 'submit', day, words: words.current });
      setListen((n) => n + 1);
    } catch (e) {
      const msg = (e as { message?: string }).message || '';
      if (!msg.includes('already')) {
        submitted.current = false;
        setError("Couldn't turn in your ladder.");
      }
    } finally {
      setBusy(false);
    }
  }

  const startedAt = play?.startedAt ? play.startedAt.toMillis() - skew : null;
  const deadline = startedAt !== null ? startedAt + DAILY_SECONDS * 1000 : null;
  const left = deadline !== null ? Math.max(0, (deadline - now) / 1000) : DAILY_SECONDS;
  const playing = !!play && !play.done;
  useTimeCues(left, playing && deadline !== null);

  useEffect(() => {
    if (playing && deadline !== null && now > deadline) submit();
  });

  const oneWay = useMemo(() => (play?.done && lists ? shortestLadder(lists, play.start, play.end) : null), [play, lists]);

  async function share() {
    if (!play?.done) return;
    const how = play.solved
      ? `made it in ${play.steps} steps${(play.steps ?? 99) <= play.par ? ' ⭐' : ''} (fewest possible: ${play.par}) in ${play.seconds}s`
      : `didn't reach the goal word`;
    await addDoc(collection(db, 'messages'), {
      uid: member.uid,
      name: member.name,
      text: `Daily Ladder ${day.slice(5).replace('-', '/')}: I ${how}. +${play.points} points`,
      createdAt: serverTimestamp(),
    });
    setShared(true);
  }

  if (play === undefined || !lists) return <Loading text="Loading today's ladder" />;
  const others = scores.filter((s) => s.uid !== member.uid);

  return (
    <section className="lg">
      <header className="lg-head dated">
        <a href="#/games/word-ladder" className="link">‹ Word Ladder</a>
        <h2 className="with-icon"><img src="/icons/daily-ladder.png" alt="" width="40" height="40" />Daily Ladder</h2>
        <HowToLink game="daily-ladder" />
        <span className="badge">{new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
      </header>

      {!play ? (
        <div className="card lg-lobby">
          <h3>Today's ladder</h3>
          <p>
            Everyone in the family gets the same start and goal words today. Change one letter at a time to climb from one
            to the other, and every step has to be a real word. You have <strong>{minutes} minutes</strong> once you start,
            and one try, so start when you're ready.
          </p>
          <p className="hint">
            Points: the fewest possible steps = 5, one more = 4, two more = 3, any longer ladder = 2, not finished = 1.
          </p>
          <button className="primary" disabled={busy} onClick={start}>
            {busy ? 'Starting…' : `Start my ${minutes} minutes`}
          </button>
          {error && <p className="error">{error}</p>}
        </div>
      ) : playing ? (
        <section className="tq wl">
          <div className="tq-bar" aria-hidden="true">
            <div style={{ width: `${(left / DAILY_SECONDS) * 100}%` }} className={left < 20 ? 'urgent' : ''} />
          </div>
          {startedAt !== null && (
            <LadderBoard
              lists={lists}
              start={play.start}
              end={play.end}
              par={play.par}
              startedAt={startedAt}
              onChange={(w) => (words.current = w)}
              onSolved={(w) => {
                words.current = w;
                submit();
              }}
            />
          )}
          <p className="tq-feedback">{busy || left <= 0 ? 'Checking your ladder…' : `${Math.ceil(left)}s`}</p>
          {error && (
            <p className="error center-text">
              {error} <button className="link" onClick={submit}>Try again</button>
            </p>
          )}
        </section>
      ) : (
        <div className="card dw-done">
          <div className="wl-pair">
            <Word word={play.start} small />
            <span aria-hidden="true">›</span>
            <Word word={play.end} small cls="goal" />
          </div>
          <h3>
            {play.late
              ? 'Time ran out before your ladder came in.'
              : play.solved
                ? `${(play.steps ?? 99) <= play.par ? 'Perfect! ' : ''}${play.steps} steps in ${play.seconds}s`
                : "Didn't reach the goal this time"}
          </h3>
          <p>+{play.points} {play.points === 1 ? 'point' : 'points'}</p>
          <StreakBadge uid={member.uid} />
          {!!play.words?.length && <p className="hint">Yours: {ladderText([play.start, ...play.words])}</p>}
          {oneWay && (
            <p className="hint">
              Fewest steps ({play.par}): <strong>{ladderText(oneWay)}</strong>
            </p>
          )}
          <button className="primary" onClick={share} disabled={shared}>
            {shared ? 'Shared to chat ✓' : 'Share my result in the chat'}
          </button>
          <p className="hint">Sharing doesn't give away the words.</p>
        </div>
      )}

      <div className="card">
        <h3>Family today</h3>
        {!others.length ? (
          <p className="hint">Nobody else has finished yet.</p>
        ) : !play?.done ? (
          <p className="hint">
            {others.length} {others.length === 1 ? 'person has' : 'people have'} finished. Their results show once you're done.
          </p>
        ) : (
          <ol className="lg-standings">
            {others
              .sort((a, b) => Number(b.solved) - Number(a.solved) || a.steps - b.steps || a.seconds - b.seconds)
              .map((s) => (
                <li key={s.uid}>
                  <span className="who">{s.name}</span>
                  <span className="hint">{s.solved ? `${s.steps} steps${s.steps <= s.par ? ' ⭐' : ''} · ${s.seconds}s` : 'not finished'}</span>
                  <span className="pts">+{s.points}</span>
                </li>
              ))}
          </ol>
        )}
      </div>
    </section>
  );
}
