import { addDoc, collection, doc, onSnapshot, query, serverTimestamp, where, type Timestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { useEffect, useMemo, useRef, useState } from 'react';
import { bestSolution, DAILY_SECONDS, OP_SYMBOL, parseStep, replay } from '../../../functions/shared/numbers.js';
import { familyDay } from '../../../functions/shared/scoring.js';
import { db, functions } from '../../lib/firebase';
import type { Member } from '../../lib/useMember';
import { useNow } from '../../lib/useNow';
import { NumberBoard } from './NumberBoard';
import { useTimeCues } from '../../lib/feedback';
import { StreakBadge } from '../../components/StreakBadge';
import { HowToLink } from '../../components/HowToPlay';
import { Loading } from '../../components/Loading';

type MyPlay = {
  numbers: number[];
  target: number;
  startedAt: Timestamp;
  done: boolean;
  best?: number;
  distance?: number;
  points?: number;
  seconds?: number;
  steps?: string[];
  late?: boolean;
  fromSaved?: boolean;
  saved?: { best: number; distance: number; steps: string[]; seconds: number };
};
type Score = { uid: string; name: string; game?: string; best: number; distance: number; points: number; seconds: number };

const call = httpsCallable<{ action: 'start' | 'submit' | 'save'; day?: string; steps?: string[] }, { serverNow?: number; startedAt?: number }>(functions, 'dailyTarget');

export function DailyTarget({ member }: { member: Member }) {
  const now = useNow(250);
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
  const steps = useRef<string[]>([]);
  const submitted = useRef(false);

  useEffect(() => {
    if (play === null && day !== today) setDay(today);
  }, [play, day, today]);

  useEffect(() => {
    return onSnapshot(
      doc(db, 'dailyPlays', `dt_${day}_${member.uid}`),
      (snap) => setPlay(snap.exists() ? (snap.data() as MyPlay) : null),
      () => setPlay(null),
    );
  }, [day, member.uid, listen]);

  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'dailyScores'), where('day', '==', day)),
        (snap) => setScores(snap.docs.map((d) => d.data() as Score).filter((s) => s.game === 'dailyTarget')),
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
      setError("Couldn't start today's puzzle. Try again.");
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
      await call({ action: 'submit', day, steps: steps.current });
      setListen((n) => n + 1);
    } catch (e) {
      const msg = (e as { message?: string }).message || '';
      if (!msg.includes('already')) {
        submitted.current = false;
        setError("Couldn't turn in your answer. Tap Lock in to try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  // Shown right away while the save goes through; the server keeps whichever is closer.
  const [pending, setPending] = useState<{ best: number; distance: number } | null>(null);
  const serverSaved = play?.saved ?? null;
  const saved = pending && (!serverSaved || pending.distance < serverSaved.distance) ? pending : serverSaved;

  async function save(s: string[]) {
    if (!play) return;
    const r = replay(play.numbers, play.target, s);
    setPending({ best: r.best, distance: r.distance });
    try {
      await call({ action: 'save', day, steps: s });
    } catch {
      setError("Couldn't save that one. Your current board will still count.");
    } finally {
      setPending(null);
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

  const solution = useMemo(() => (play?.done ? bestSolution(play.numbers, play.target) : null), [play]);

  async function share() {
    if (!play?.done) return;
    const how = play.distance === 0 ? `hit ${play.target} exactly 🎯 in ${play.seconds}s` : `got within ${play.distance} of ${play.target}`;
    await addDoc(collection(db, 'messages'), {
      uid: member.uid,
      name: member.name,
      text: `Daily Target ${day.slice(5).replace('-', '/')}: I ${how}. +${play.points} points`,
      createdAt: serverTimestamp(),
    });
    setShared(true);
  }

  if (play === undefined) return <Loading text="Loading today's puzzle" />;

  return (
    <section className="lg">
      <header className="lg-head">
        <a href="#/games" className="link">‹ Games</a>
        <h2 className="with-icon"><img src="/icons/daily-target.png" alt="" width="40" height="40" />Daily Target</h2>
        <HowToLink game="daily-target" />
        <span className="badge">{new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
      </header>

      {!play ? (
        <div className="card lg-lobby">
          <h3>Today's puzzle</h3>
          <p>
            Everyone in the family gets the same six numbers and target today. You have <strong>2 minutes</strong> once you
            start, and you only get one try, so start when you're ready.
          </p>
          <p className="hint">
            Tap a number, then + − × or ÷, then another number. The answer becomes a new number you can keep using. Whole
            numbers only. Got a good one? Tap <strong>Save</strong> to keep it as your best and try for closer; your best
            counts when time runs out. Points: exact = 5, within 5 = 4, within 10 = 3, within 25 = 2, anything else = 1.
          </p>
          <button className="primary" disabled={busy} onClick={start}>
            {busy ? 'Starting…' : 'Start my 2 minutes'}
          </button>
          {error && <p className="error">{error}</p>}
        </div>
      ) : playing ? (
        <section className="tq">
          <div className="tq-bar" aria-hidden="true">
            <div style={{ width: `${(left / DAILY_SECONDS) * 100}%` }} className={left < 15 ? 'urgent' : ''} />
          </div>
          {startedAt !== null && (
            <NumberBoard numbers={play.numbers} target={play.target} startedAt={startedAt} onSteps={(s) => (steps.current = s)} onLock={submit} saved={saved} onSave={save} />
          )}
          <p className="tq-feedback">{busy || left <= 0 ? 'Checking your answer…' : `${Math.ceil(left)}s`}</p>
          {error && <p className="error center-text">{error}</p>}
        </section>
      ) : (
        <div className="card dw-done">
          <div className="nt-target small">
            <small>Target</small>
            <span>{play.target}</span>
          </div>
          <h3>
            {play.late
              ? "Time ran out before your answer came in."
              : play.distance === 0
                ? `Bullseye in ${play.seconds}s! 🎯`
                : `You made ${play.best}, ${play.distance} away`}
          </h3>
          <p>+{play.points} {play.points === 1 ? 'point' : 'points'}</p>
          <StreakBadge uid={member.uid} />
          {play.fromSaved && <p className="hint">⭐ Your saved best counted.</p>}
          {!!play.steps?.length && (
            <p className="hint">
              Your steps:{' '}
              {play.steps.map((s) => parseStep(s)).filter(Boolean).map((s) => `${s!.a} ${OP_SYMBOL[s!.op]} ${s!.b}`).join(' · ')}
            </p>
          )}
          {solution && (
            <p className="hint">
              {solution.distance === 0 ? 'One way to hit it: ' : `Closest possible: `}
              <strong>
                {solution.expression} = {solution.value}
              </strong>
            </p>
          )}
          <button className="primary" onClick={share} disabled={shared}>
            {shared ? 'Shared to chat ✓' : 'Share my result in the chat'}
          </button>
          <p className="hint">Sharing doesn't give away the numbers.</p>
        </div>
      )}

      <div className="card">
        <h3>Today's scores</h3>
        {!scores.length ? (
          <p className="hint">Nobody has finished yet. Be the first!</p>
        ) : (
          <>
            <ol className="lg-standings">
              {[...scores]
                .sort((a, b) => b.points - a.points || a.distance - b.distance || a.seconds - b.seconds)
                .map((s, i, all) => (
                  <li key={s.uid} className={s.uid === member.uid ? 'me' : ''}>
                    <span className="place">{i > 0 && all[i - 1].points === s.points ? '' : `${i + 1}.`}</span>
                    <span className="who">
                      {s.uid === member.uid ? 'You' : s.name}{' '}
                      {play?.done && (
                        <small className="hint">{s.distance === 0 ? `🎯 ${s.seconds}s` : `${s.best} (${s.distance} away)`}</small>
                      )}
                    </span>
                    <span className="pts">+{s.points}</span>
                  </li>
                ))}
            </ol>
            {!play?.done && <p className="hint">Finish today's puzzle to see how close everyone got.</p>}
          </>
        )}
      </div>
    </section>
  );
}
