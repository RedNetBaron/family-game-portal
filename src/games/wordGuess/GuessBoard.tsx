import { useEffect, useMemo, useState } from 'react';
import { markGuess, MAX_GUESSES, WORD_LENGTH } from '../../../functions/shared/wordguess.js';

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/** Rows of colored tiles for finished guesses (also used on the results screen). */
export function GuessTiles({ guesses, marks, small }: { guesses: string[]; marks: string[]; small?: boolean }) {
  return (
    <div className={`dw-grid${small ? ' wg-small' : ''}`}>
      {guesses.map((g, i) => (
        <div key={i} className="dw-row">
          {[...g].map((ch, j) => (
            <span key={j} className={`dw-tile ${marks[i]?.[j] ?? ''}`}>
              {ch}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

type Props = {
  valid: Set<string>;
  answer: string;
  /** Called after every accepted guess. */
  onGuess: (guesses: string[]) => void;
  /** Called once when the word is found or the guesses run out. */
  onDone: (guesses: string[], solved: boolean) => void;
};

/** One round of Word Guess: the Daily Word board, checked right here on the phone. */
export function GuessBoard({ valid, answer, onGuess, onDone }: Props) {
  const [guesses, setGuesses] = useState<string[]>([]);
  const [slots, setSlots] = useState<string[]>(() => Array(WORD_LENGTH).fill(''));
  const [cursor, setCursor] = useState(0);
  const [error, setError] = useState('');

  const marks = useMemo(() => guesses.map((g) => markGuess(g, answer)), [guesses, answer]);
  const done = guesses[guesses.length - 1] === answer || guesses.length >= MAX_GUESSES;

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

  function submit() {
    if (done) return;
    if (!filled) {
      setError('Five letters, please.');
      return;
    }
    if (!valid.has(typed) && typed !== answer) {
      setError('Not in the word list.');
      return;
    }
    const next = [...guesses, typed];
    setGuesses(next);
    setSlots(Array(WORD_LENGTH).fill(''));
    setCursor(0);
    onGuess(next);
    if (typed === answer || next.length >= MAX_GUESSES) onDone(next, typed === answer);
  }

  function press(key: string) {
    if (done) return;
    setError('');
    if (key === 'enter') submit();
    else if (key === 'back') {
      const at = slots[cursor] || cursor === 0 ? cursor : cursor - 1;
      setSlots((s) => s.map((c, j) => (j === at ? '' : c)));
      setCursor(at);
    } else if (key === 'left') setCursor((c) => Math.max(0, c - 1));
    else if (key === 'right') setCursor((c) => Math.min(WORD_LENGTH - 1, c + 1));
    else if (/^[a-z]$/.test(key)) {
      const next = slots.map((c, j) => (j === cursor ? key : c));
      setSlots(next);
      for (let k = 1; k < WORD_LENGTH; k++) {
        const j = (cursor + k) % WORD_LENGTH;
        if (!next[j]) {
          setCursor(j);
          return;
        }
      }
    }
  }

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

  const rows = Array.from({ length: MAX_GUESSES }, (_, i) => {
    if (i < guesses.length) return { letters: guesses[i], marks: marks[i] };
    if (i === guesses.length && !done) return { letters: '', marks: '', current: true };
    return { letters: '', marks: '' };
  });

  return (
    <>
      <div className="dw-grid" aria-label="Your guesses">
        {rows.map((r, i) => (
          <div key={i} className="dw-row">
            {'current' in r
              ? slots.map((ch, j) => (
                  <button
                    key={j}
                    type="button"
                    className={`dw-tile pick ${ch ? 'typed' : ''} ${j === cursor ? 'sel' : ''}`}
                    onClick={() => setCursor(j)}
                    aria-label={`Box ${j + 1}${ch ? `, ${ch.toUpperCase()}` : ', empty'}`}
                    aria-pressed={j === cursor}
                  >
                    {ch}
                  </button>
                ))
              : Array.from({ length: WORD_LENGTH }, (_, j) => (
                  <span key={j} className={`dw-tile ${r.marks[j] ?? ''}`}>
                    {r.letters[j] ?? ''}
                  </span>
                ))}
          </div>
        ))}
      </div>
      {error ? <p className="error center-text">{error}</p> : filled && !done ? <p className="hint center-text">Tap Enter to check your word.</p> : null}
      <div className="dw-keys" aria-label="Keyboard">
        {ROWS.map((row, i) => (
          <div key={row} className="dw-keyrow">
            {i === 2 && (
              <button className={`dw-key wide ${filled ? 'go' : ''}`} onClick={() => press('enter')}>
                Enter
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
    </>
  );
}
