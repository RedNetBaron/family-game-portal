import { addDoc, collection, doc, onSnapshot, query, serverTimestamp, where, type Timestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NEW_DAILIES } from '../../../functions/shared/dailies.js';
import { isDailyOn, nextDailyDay } from '../../../functions/shared/schedule.js';
import { familyDay } from '../../../functions/shared/scoring.js';
import { db, functions } from '../../lib/firebase';
import { DAILIES } from '../../lib/dailies';
import type { Member } from '../../lib/useMember';
import { useNow } from '../../lib/useNow';
import { useTimeCues } from '../../lib/feedback';
import { StreakBadge } from '../../components/StreakBadge';
import { HowToLink } from '../../components/HowToPlay';
import { Loading } from '../../components/Loading';

/** Your own play of a Daily: what the server gave you at the start, then your result once done. */
export type DailyPlay = { startedAt: Timestamp; done: boolean; points?: number; seconds?: number; late?: boolean } & Record<string, unknown>;
/** Everyone's results for the day (dailyScores). */
export type DailyScore = { uid: string; name: string; game?: string; points: number; seconds: number; solved?: boolean } & Record<string, unknown>;

const call = httpsCallable<Record<string, unknown>, Record<string, unknown>>(functions, 'dailyPuzzle');

/**
 * Everything the Dailies added in Dec 2026 share: today's play and scores, the start button,
 * the clock (with the server's time), and sending answers to the dailyPuzzle function.
 */
export function useDaily(game: string, member: Member) {
  const { prefix, seconds } = NEW_DAILIES[game];
  const now = useNow(250);
  const today = familyDay(now);
  // Stay on the day you started, even if midnight passes mid-puzzle.
  const [day, setDay] = useState(today);
  const [play, setPlay] = useState<DailyPlay | null | undefined>(undefined);
  const [scores, setScores] = useState<DailyScore[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [skew, setSkew] = useState(0);
  // Reading your own play is refused until it exists, which ends the listener, so listen again after each call.
  const [listen, setListen] = useState(0);

  useEffect(() => {
    if (play === null && day !== today) setDay(today);
  }, [play, day, today]);

  useEffect(
    () =>
      onSnapshot(
        doc(db, 'dailyPlays', `${prefix}_${day}_${member.uid}`),
        (snap) => setPlay(snap.exists() ? (snap.data() as DailyPlay) : null),
        () => setPlay(null),
      ),
    [day, member.uid, listen, prefix],
  );

  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'dailyScores'), where('day', '==', day)),
        (snap) => setScores(snap.docs.map((d) => d.data() as DailyScore).filter((s) => s.game === game)),
        () => undefined,
      ),
    [day, game],
  );

  async function start() {
    setBusy(true);
    setError('');
    try {
      const sent = Date.now();
      const res = await call({ game, action: 'start' });
      const serverNow = res.data.serverNow as number | undefined;
      if (serverNow) setSkew(serverNow - (sent + Date.now()) / 2);
      setListen((n) => n + 1);
    } catch (e) {
      const msg = (e as { message?: string }).message || '';
      setError(msg.startsWith('Not today') ? msg : "Couldn't start today's puzzle. Try again.");
    } finally {
      setBusy(false);
    }
  }

  /** Sends an action (submit, answer, check). Returns the server's reply, or null if it failed. */
  async function send(action: string, data: Record<string, unknown> = {}) {
    setError('');
    try {
      const res = await call({ game, action, day, ...data });
      if (res.data.done) setListen((n) => n + 1);
      return res.data;
    } catch (e) {
      const msg = (e as { message?: string }).message || '';
      if (msg.includes('already')) {
        setListen((n) => n + 1);
        return null;
      }
      setError("Couldn't reach the server. Check your connection and try again.");
      return null;
    }
  }

  const startedAt = play?.startedAt ? play.startedAt.toMillis() - skew : null;
  const deadline = startedAt !== null ? startedAt + seconds * 1000 : null;
  const left = deadline !== null ? Math.max(0, (deadline - now) / 1000) : seconds;
  const playing = !!play && !play.done;
  useTimeCues(left, playing && deadline !== null && !busy);

  return { day, today, now, play, scores, busy, setBusy, error, setError, start, send, startedAt, deadline, left, playing, seconds };
}

/** Sends the play in once when the clock runs out (or right away if it already has). */
export function useTimeUp(d: ReturnType<typeof useDaily>, submit: () => void) {
  const sent = useRef(false);
  useEffect(() => {
    if (d.playing && d.deadline !== null && d.now > d.deadline && !sent.current) {
      sent.current = true;
      submit();
    }
  });
  return sent;
}

/** Shares a line about your result in the family chat. */
export async function shareDaily(member: Member, game: string, day: string, text: string) {
  await addDoc(collection(db, 'messages'), {
    uid: member.uid,
    name: member.name,
    text: `${DAILIES[game].name} ${day.slice(5).replace('-', '/')}: ${text}`,
    createdAt: serverTimestamp(),
  });
}

/** The page around a Daily: header, the not-today notice, the intro card, and Today's scores. */
export function DailyShell({
  game,
  back,
  d,
  intro,
  startLabel,
  children,
  score,
}: {
  game: string;
  back: { href: string; label: string };
  d: ReturnType<typeof useDaily>;
  intro: ReactNode;
  startLabel: string;
  children: ReactNode;
  /** One row of Today's scores. */
  score: (s: DailyScore) => ReactNode;
}) {
  const info = DAILIES[game];
  if (d.play === undefined) return <Loading text={`Loading ${info.name}`} />;
  const others = d.scores.filter((s) => s.uid !== d.play?.uid);
  const everyone = [...d.scores].sort((a, b) => b.points - a.points || a.seconds - b.seconds || a.name.localeCompare(b.name));
  const off = !d.play && !isDailyOn(game, d.day);

  return (
    <section className="lg daily-page">
      <header className="lg-head dated">
        <a href={back.href} className="link">‹ {back.label}</a>
        <h2 className="with-icon"><img src={info.icon} alt="" width="40" height="40" /><span className="clip">{info.name}</span></h2>
        <HowToLink game={info.href.replace('#/games/', '')} />
        <span className="badge">{new Date(`${d.day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
      </header>

      {off ? (
        <div className="card lg-lobby">
          <h3>Not on today's Dailies</h3>
          <p>
            {info.name} is back <strong>{nextDailyDay(game, d.day)}</strong>. Today's Dailies are on the Games tab.
          </p>
          <a className="primary as-button" href="#/games">See today's Dailies</a>
        </div>
      ) : !d.play ? (
        <div className="card lg-lobby">
          {intro}
          <button className="primary" disabled={d.busy} onClick={d.start}>
            {d.busy ? 'Starting…' : startLabel}
          </button>
          {d.error && <p className="error">{d.error}</p>}
        </div>
      ) : (
        <>
          {children}
          {d.play.done && <StreakBadge uid={String(d.play.uid ?? '')} />}
        </>
      )}

      {!off && (
        <div className="card">
          <h3>Today's scores</h3>
          {!others.length && !d.play?.done ? (
            <p className="hint">Nobody has played yet.</p>
          ) : !d.play?.done ? (
            <p className="hint">
              {others.length} {others.length === 1 ? 'person has' : 'people have'} played. Their results show once you're done.
            </p>
          ) : (
            <ul className="cc-guesses">{everyone.map((s) => <li key={s.uid} className={s.uid === d.play?.uid ? 'me' : ''}>{score(s)}</li>)}</ul>
          )}
        </div>
      )}
    </section>
  );
}

/** "1:05" style clock. */
export const clock = (s: number) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
