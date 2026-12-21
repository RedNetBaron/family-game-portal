import { addDoc, collection, doc, onSnapshot, query, serverTimestamp, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { useEffect, useMemo, useState } from 'react';
import { familyDay } from '../../../functions/shared/scoring.js';
import { db, functions } from '../../lib/firebase';
import type { Member } from '../../lib/useMember';
import { useNow } from '../../lib/useNow';
import { cue } from '../../lib/feedback';
import { StreakBadge } from '../../components/StreakBadge';
import { Confetti } from '../common/Celebrate';
import { HowToLink } from '../../components/HowToPlay';
import { Loading } from '../../components/Loading';

const LENGTH = 5;
const MAX = 6;
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const EMOJI: Record<string, string> = { c: '🟧', p: '🟨', a: '⬛' };

type MyPlay = { guesses: string[]; marks: string[]; solved: boolean; done: boolean; answer?: string; points?: number; streak?: number };
type Score = { uid: string; name: string; solved: boolean; guesses: number; points: number; streak: number; pattern: string[] };

const guessFn = httpsCallable<{ guess: string }, MyPlay>(functions, 'dailyGuess');

export function DailyWord({ member }: { member: Member }) {
  const now = useNow(30_000);
  const day = familyDay(now);
  const [play, setPlay] = useState<MyPlay | null | undefined>(undefined);
  const [scores, setScores] = useState<Score[]>([]);
  // One slot per box in the current row ('' = empty), plus which box is selected.
  const [slots, setSlots] = useState<string[]>(() => Array(LENGTH).fill(''));
  const [cursor, setCursor] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [shared, setShared] = useState(false);
  const [party, setParty] = useState(false);

  useEffect(() => {
    setPlay(undefined);
    return onSnapshot(
      doc(db, 'dailyPlays', `${day}_${member.uid}`),
      (snap) => setPlay(snap.exists() ? (snap.data() as MyPlay) : null),
      () => setPlay(null),
    );
  }, [day, member.uid]);

  useEffect(
    () =>
      onSnapshot(query(collection(db, 'dailyScores'), where('day', '==', day)), (snap) =>
        setScores(snap.docs.map((d) => d.data() as Score & { game?: string }).filter((s) => !s.game || s.game === 'dailyWord')),
      () => undefined),
    [day],
  );

  const guesses = play?.guesses ?? [];
  const marks = play?.marks ?? [];
  const done = !!play?.done;

  // Best mark seen for each letter, for the keyboard colors.
  const keyMarks = useMemo(() => {
    const rank: Record<string, number> = { a: 1, p: 2, c: 3 };
    const out: Record<string, string> = {};
    guesses.forEach((g, i) =>
      [...g].forEach((ch, j) => {
        const m = marks[i]?.[j];
        if (m && (!out[ch] || rank[m] > rank[out[ch]])) out[ch] = m;
      }),
    );
    return out;
  }, [guesses, marks]);

  const typed = slots.join('');
  const filled = slots.every((c) => c !== '');

  function resetRow() {
    setSlots(Array(LENGTH).fill(''));
    setCursor(0);
  }

  async function submit() {
    if (busy || done) return;
    if (!filled) {
      setError('Five letters, please.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await guessFn({ guess: typed });
      setPlay(res.data);
      resetRow();
      if (res.data.solved) {
        cue('win');
        setParty(true);
      }
      else if (res.data.done) cue('done');
    } catch (e) {
      cue('bad');
      const msg = (e as { message?: string }).message || '';
      setError(msg.includes('word list') ? 'Not in the word list.' : msg.includes('already') ? 'You already finished today.' : "Couldn't check that guess. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function press(key: string) {
    if (done || busy) return;
    setError('');
    if (key === 'enter') submit();
    else if (key === 'back') {
      // Clear the selected box; if it's already empty, step left and clear that one.
      const at = slots[cursor] || cursor === 0 ? cursor : cursor - 1;
      setSlots((s) => s.map((c, j) => (j === at ? '' : c)));
      setCursor(at);
    } else if (key === 'left') setCursor((c) => Math.max(0, c - 1));
    else if (key === 'right') setCursor((c) => Math.min(LENGTH - 1, c + 1));
    else if (/^[a-z]$/.test(key)) {
      const next = slots.map((c, j) => (j === cursor ? key : c));
      setSlots(next);
      // Jump to the next empty box to the right, then wrap around; stay put if the row is full.
      for (let k = 1; k < LENGTH; k++) {
        const j = (cursor + k) % LENGTH;
        if (!next[j]) {
          setCursor(j);
          return;
        }
      }
    }
  }

  // Physical keyboard too (desktop, tablets with keyboards).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Enter') press('enter');
      else if (e.key === 'Backspace') press('back');
      else if (e.key === 'ArrowLeft') press('left');
      else if (e.key === 'ArrowRight') press('right');
      else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  async function share() {
    const grid = marks.map((m) => [...m].map((c) => EMOJI[c]).join('')).join('\n');
    const result = play?.solved ? `${guesses.length}/${MAX}` : `X/${MAX}`;
    await addDoc(collection(db, 'messages'), {
      uid: member.uid,
      name: member.name,
      text: `Daily Word ${day.slice(5).replace('-', '/')}: ${result}${play?.streak ? ` · 🔥${play.streak}` : ''}\n${grid}`,
      createdAt: serverTimestamp(),
    });
    setShared(true);
  }

  if (play === undefined) return <Loading text="Loading today's word" />;

  const rows = Array.from({ length: MAX }, (_, i) => {
    if (i < guesses.length) return { letters: guesses[i], marks: marks[i] };
    if (i === guesses.length && !done) return { letters: '', marks: '', current: true };
    return { letters: '', marks: '' };
  });

  return (
    <section className="dw">
      <header className="lg-head dated">
        <a href="#/games" className="link">‹ Games</a>
        <h2 className="with-icon"><img src="/icons/daily-word.png" alt="" width="40" height="40" />Daily Word</h2>
        <HowToLink game="daily-word" />
        <span className="badge">{new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
      </header>
      {!guesses.length && <p className="hint center-text">Guess today's 5-letter word in 6 tries. Tap ? for how to play.</p>}

      <div className="dw-grid" aria-label="Your guesses">
        {rows.map((r, i) => (
          <div key={i} className="dw-row">
            {'current' in r
              ? slots.map((ch, j) => (
                  <button
                    key={j}
                    type="button"
                    className={`dw-tile pick ${ch ? 'typed' : ''} ${j === cursor ? 'sel' : ''}`}
                    onClick={() => !busy && setCursor(j)}
                    aria-label={`Box ${j + 1}${ch ? `, ${ch.toUpperCase()}` : ', empty'}`}
                    aria-pressed={j === cursor}
                  >
                    {ch}
                  </button>
                ))
              : Array.from({ length: LENGTH }, (_, j) => (
              <span key={j} className={`dw-tile ${r.marks[j] ?? ''} ${r.letters[j] && !r.marks ? 'typed' : ''}`}>
                {r.letters[j] ?? ''}
              </span>
            ))}
          </div>
        ))}
      </div>

      {error && <p className="error center-text">{error}</p>}
      {!done && !error && filled && !busy && <p className="hint center-text">Tap Enter to check your word.</p>}

      {done ? (
        <div className="card dw-done">
          {party && <Confetti />}
          <h3>{play?.solved ? `Got it in ${guesses.length}! 🎉` : `The word was ${play?.answer?.toUpperCase()}`}</h3>
          <p>
            +{play?.points} points{(play?.streak ?? 0) > 1 ? ` · ${play?.streak} solved in a row` : ''}
          </p>
          <StreakBadge uid={member.uid} />
          <button className="primary" onClick={share} disabled={shared}>
            {shared ? 'Shared to chat ✓' : 'Share my result in the chat'}
          </button>
          <p className="hint">Sharing shows only the colored squares, not your letters.</p>
        </div>
      ) : (
        <div className="dw-keys" aria-label="Keyboard">
          {ROWS.map((row, i) => (
            <div key={row} className="dw-keyrow">
              {i === 2 && (
                <button className={`dw-key wide ${filled ? 'go' : ''}`} onClick={() => press('enter')} disabled={busy}>
                  {busy ? 'Checking…' : 'Enter'}
                </button>
              )}
              {[...row].map((k) => (
                <button key={k} className={`dw-key ${keyMarks[k] ?? ''}`} onClick={() => press(k)}>
                  {k}
                </button>
              ))}
              {i === 2 && <button className="dw-key wide" onClick={() => press('back')} aria-label="Delete">⌫</button>}
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <h3>Today's scores</h3>
        {!scores.length ? (
          <p className="hint">Nobody has finished yet. Be the first!</p>
        ) : (
          <>
            <ol className="lg-standings dw-scores">
              {[...scores]
                .sort((a, b) => b.points - a.points || Number(b.solved) - Number(a.solved) || a.guesses - b.guesses)
                .map((s, i, all) => (
                  <li key={s.uid} className={s.uid === member.uid ? 'me' : ''}>
                    <span className="place">{i > 0 && all[i - 1].points === s.points ? '' : `${i + 1}.`}</span>
                    <span className="who">
                      {s.uid === member.uid ? 'You' : s.name}{' '}
                      <small className="hint">
                        {s.solved ? `${s.guesses}/${MAX}` : 'X'}
                        {s.streak && s.streak > 1 ? ` · 🔥${s.streak}` : ''}
                      </small>
                      {done && <span className="dw-mini">{s.pattern.map((m) => [...m].map((c) => EMOJI[c]).join('')).join('\n')}</span>}
                    </span>
                    <span className="pts">+{s.points}</span>
                  </li>
                ))}
            </ol>
            {!done && <p className="hint">Finish today's word to see everyone's guess patterns.</p>}
          </>
        )}
      </div>
    </section>
  );
}
