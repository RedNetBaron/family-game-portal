import { addDoc, collection, doc, onSnapshot, query, serverTimestamp, where, type Timestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { useEffect, useRef, useState } from 'react';
import { DAILY_SECONDS } from '../../../functions/shared/cubes.js';
import { familyDay } from '../../../functions/shared/scoring.js';
import { db, functions } from '../../lib/firebase';
import type { Member } from '../../lib/useMember';
import { useNow } from '../../lib/useNow';
import { useTimeCues } from '../../lib/feedback';
import { StreakBadge } from '../../components/StreakBadge';
import { HowToLink } from '../../components/HowToPlay';
import { Loading } from '../../components/Loading';
import { CubeView, RevealLegend } from './CubeView';
import { GuessPad } from './GuessPad';
import { offText } from './logic';

type MyPlay = {
  pile: string;
  startedAt: Timestamp;
  done: boolean;
  guess?: number | null;
  answer?: number;
  off?: number | null;
  points?: number;
  seconds?: number;
  late?: boolean;
};
type Score = { uid: string; name: string; game?: string; guess: number | null; answer: number; off: number | null; points: number; seconds: number };

const call = httpsCallable<{ action: 'start' | 'submit'; day?: string; guess?: number | null }, { serverNow?: number }>(functions, 'dailyCubes');

export function DailyCubes({ member }: { member: Member }) {
  const now = useNow(250);
  const today = familyDay(now);
  // Stay on the day you started, even if midnight passes mid-pile.
  const [day, setDay] = useState(today);
  const [play, setPlay] = useState<MyPlay | null | undefined>(undefined);
  const [scores, setScores] = useState<Score[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [skew, setSkew] = useState(0);
  const [shared, setShared] = useState(false);
  // Reading your own play is refused until it exists, which ends the listener, so listen again after each call.
  const [listen, setListen] = useState(0);
  const submitted = useRef(false);
  const lastGuess = useRef<number | null>(null);

  useEffect(() => {
    if (play === null && day !== today) setDay(today);
  }, [play, day, today]);

  useEffect(
    () =>
      onSnapshot(
        doc(db, 'dailyPlays', `cc_${day}_${member.uid}`),
        (snap) => setPlay(snap.exists() ? (snap.data() as MyPlay) : null),
        () => setPlay(null),
      ),
    [day, member.uid, listen],
  );

  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'dailyScores'), where('day', '==', day)),
        (snap) => setScores(snap.docs.map((d) => d.data() as Score).filter((s) => s.game === 'dailyCubes')),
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
      setError("Couldn't start today's pile. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(guess: number | null) {
    if (submitted.current) return;
    submitted.current = true;
    lastGuess.current = guess;
    setBusy(true);
    setError('');
    try {
      await call({ action: 'submit', day, guess });
      setListen((n) => n + 1);
    } catch (e) {
      const msg = (e as { message?: string }).message || '';
      if (!msg.includes('already')) {
        submitted.current = false;
        setError("Couldn't send your guess.");
      }
    } finally {
      setBusy(false);
    }
  }

  const startedAt = play?.startedAt ? play.startedAt.toMillis() - skew : null;
  const deadline = startedAt !== null ? startedAt + DAILY_SECONDS * 1000 : null;
  const left = deadline !== null ? Math.max(0, (deadline - now) / 1000) : DAILY_SECONDS;
  const playing = !!play && !play.done;
  useTimeCues(left, playing && deadline !== null && !busy);

  useEffect(() => {
    if (playing && deadline !== null && now > deadline) submit(null);
  });

  async function share() {
    if (!play?.done) return;
    const how =
      play.guess === null || play.guess === undefined
        ? "ran out of time"
        : play.off === 0
          ? `counted all ${play.answer} cubes exactly 🎯 in ${play.seconds}s`
          : `was off by ${play.off}`;
    await addDoc(collection(db, 'messages'), {
      uid: member.uid,
      name: member.name,
      text: `Daily Cubes ${day.slice(5).replace('-', '/')}: I ${how}. +${play.points} points`,
      createdAt: serverTimestamp(),
    });
    setShared(true);
  }

  if (play === undefined) return <Loading text="Loading today's pile" />;
  const others = scores.filter((s) => s.uid !== member.uid);
  const everyone = [...scores].sort(
    (a, b) => b.points - a.points || (a.off ?? 999) - (b.off ?? 999) || a.seconds - b.seconds || a.name.localeCompare(b.name),
  );

  return (
    <section className="lg cc-page">
      <header className="lg-head">
        <a href="#/games/cube-count" className="link" aria-label="Back to Cube Count">‹ Cubes</a>
        <h2 className="with-icon"><img src="/icons/daily-cubes.png" alt="" width="40" height="40" />Daily Cubes</h2>
        <HowToLink game="daily-cubes" />
        <span className="badge">{new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
      </header>

      {!play ? (
        <div className="card lg-lobby">
          <h3>Today's pile</h3>
          <p>
            Everyone in the family gets the same pile of cubes today. Spin it around, count every cube (buried ones too),
            and make <strong>one guess</strong>. You have <strong>60 seconds</strong> once you start, so start when you're ready.
          </p>
          <p className="hint">
            Towers are always solid with no gaps, so a cube you can't see is always under one you can. Points: exact = 5,
            off by 1 = 4, off by 2 = 3, within 5 = 2, and 1 for playing.
          </p>
          <button className="primary" disabled={busy} onClick={start}>
            {busy ? 'Starting…' : 'Show me the pile'}
          </button>
          {error && <p className="error">{error}</p>}
        </div>
      ) : playing ? (
        <section className="tq cc">
          <div className="lg-status">
            <span className="hint">One guess</span>
            <span className={left < 10 ? 'lg-timer urgent' : 'lg-timer'}>{Math.ceil(left)}s</span>
            <span />
          </div>
          <div className="tq-bar" aria-hidden="true">
            <div style={{ width: `${(left / DAILY_SECONDS) * 100}%` }} className={left < 10 ? 'urgent' : ''} />
          </div>
          <CubeView pile={play.pile} />
          <GuessPad onGuess={(n) => submit(n)} disabled={busy || submitted.current} />
          {busy && <p className="hint center-text">Checking your guess…</p>}
          {error && (
            <p className="error center-text">
              {error} <button className="link" onClick={() => { submitted.current = false; submit(lastGuess.current); }}>Try again</button>
            </p>
          )}
        </section>
      ) : (
        <section className="cc">
          <div className="cc-answer">
            <h3>
              Today's pile: <b>{play.answer}</b> cubes
            </h3>
          </div>
          <p className="cc-sub">
            {play.late || play.guess === null || play.guess === undefined
              ? `Time ran out before your guess came in. +${play.points}`
              : play.off === 0
                ? `You got it exactly in ${play.seconds}s! +${play.points}`
                : `You guessed ${play.guess} in ${play.seconds}s. Off by ${play.off} = +${play.points}`}
          </p>
          <CubeView pile={play.pile} reveal height={280} hint={false} />
          <RevealLegend pile={play.pile} />
          <div className="card dw-done">
            <StreakBadge uid={member.uid} />
            <button className="primary" onClick={share} disabled={shared}>
              {shared ? 'Shared to chat ✓' : 'Share my result in the chat'}
            </button>
            <p className="hint">Sharing doesn't give away the answer.</p>
          </div>
        </section>
      )}

      <div className="card">
        <h3>Today's scores</h3>
        {!others.length && !play?.done ? (
          <p className="hint">Nobody has played yet.</p>
        ) : !play?.done ? (
          <p className="hint">
            {others.length} {others.length === 1 ? 'person has' : 'people have'} played. Their guesses show once you're done.
          </p>
        ) : (
          <ul className="cc-guesses">
            {everyone.map((s) => (
              <li key={s.uid} className={s.uid === member.uid ? 'me' : ''}>
                <span className="who">{s.name}</span>
                <span className="g">{s.guess ?? '–'}</span>
                <span className={s.off === 0 ? 'off exact' : 'off'}>{s.off === 0 ? '🎯 ' : ''}{offText(s.off, s.seconds * 1000)}</span>
                <span className="pts">+{s.points}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
