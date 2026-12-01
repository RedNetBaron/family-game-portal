import { useEffect, useRef, useState } from 'react';
import { oneApart, type WordLists } from '../../../functions/shared/ladder.js';

type Props = {
  lists: WordLists;
  start: string;
  end: string;
  par: number;
  /** When this ladder's clock started (ms), to time the solve. */
  startedAt: number;
  initial?: string[];
  onChange?: (words: string[]) => void;
  onSolved: (words: string[], ms: number) => void;
};

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
/** How many earlier words to show above the current one. */
const SHOW_EARLIER = 4;

/** Change one letter at a time to climb from the start word to the goal word. */
export function LadderBoard({ lists, start, end, par, startedAt, initial = [], onChange, onSolved }: Props) {
  const [words, setWords] = useState<string[]>(initial);
  const [sel, setSel] = useState(0);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const solved = useRef(false);
  const dict = lists.all[start.length];

  const chain = [start, ...words];
  const current = chain[chain.length - 1];
  const done = current === end;

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 1800);
    return () => clearTimeout(t);
  }, [msg]);

  function update(next: string[]) {
    setWords(next);
    onChange?.(next);
    if (next[next.length - 1] === end && !solved.current) {
      solved.current = true;
      onSolved(next, Date.now() - startedAt);
    }
  }

  function press(key: string) {
    if (done) return;
    if (key === 'undo') {
      if (words.length) update(words.slice(0, -1));
      return;
    }
    if (key === 'left' || key === 'right') {
      setSel((s) => (s + (key === 'left' ? start.length - 1 : 1)) % start.length);
      return;
    }
    if (current[sel] === key) return;
    const next = current.slice(0, sel) + key + current.slice(sel + 1);
    if (!dict.has(next) || !oneApart(current, next)) {
      setMsg({ text: `${next.toUpperCase()} isn't in the word list`, bad: true });
      return;
    }
    // Landing on a word already in your ladder takes you back to it.
    const earlier = chain.indexOf(next);
    if (earlier >= 0) {
      update(words.slice(0, earlier));
      setMsg({ text: `Back to ${next.toUpperCase()}`, bad: false });
      return;
    }
    update([...words, next]);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toLowerCase());
      else if (e.key === 'Backspace') press('undo');
      else if (e.key === 'ArrowLeft') press('left');
      else if (e.key === 'ArrowRight') press('right');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const earlier = chain.slice(0, -1);
  const hidden = Math.max(0, earlier.length - SHOW_EARLIER);
  const shown = earlier.slice(hidden);

  return (
    <div className="wl-board">
      <div className="wl-goal">
        <small>Goal</small>
        <Word word={end} cls="goal" />
      </div>

      <ol className="wl-chain" aria-label="Your ladder so far">
        {hidden > 0 && <li className="hint wl-more">+{hidden} earlier</li>}
        {shown.map((w, i) => (
          <li key={hidden + i}>
            <Word word={w} end={end} prev={hidden + i > 0 ? chain[hidden + i - 1] : undefined} small />
          </li>
        ))}
      </ol>

      <div className={`wl-current ${done ? 'won' : ''}`} aria-label="Current word">
        {[...current].map((ch, i) => (
          <button
            key={i}
            type="button"
            className={`wl-tile pick ${ch === end[i] ? 'match' : ''} ${i === sel && !done ? 'sel' : ''}`}
            onClick={() => setSel(i)}
            aria-label={`Letter ${i + 1}, ${ch.toUpperCase()}`}
            aria-pressed={i === sel}
            disabled={done}
          >
            {ch}
          </button>
        ))}
      </div>

      <p className={`wl-status ${msg?.bad ? 'bad' : ''}`} aria-live="polite">
        {done
          ? `Made it in ${words.length} ${words.length === 1 ? 'step' : 'steps'}${words.length <= par ? ' 🎉' : ''}`
          : msg?.text ?? `Steps: ${words.length} · fewest possible: ${par}`}
      </p>

      {!done && (
        <div className="dw-keys wl-keys" aria-label="Keyboard">
          {ROWS.map((row, i) => (
            <div key={row} className="dw-keyrow">
              {[...row].map((k) => (
                <button key={k} className="dw-key" onClick={() => press(k)}>
                  {k}
                </button>
              ))}
              {i === 2 && (
                <button className="dw-key wide" onClick={() => press('undo')} disabled={!words.length} aria-label="Undo last step">
                  Undo
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** A word as a row of tiles. Letters already matching the goal are highlighted; the changed letter is outlined. */
export function Word({ word, end, prev, small, cls = '' }: { word: string; end?: string; prev?: string; small?: boolean; cls?: string }) {
  return (
    <span className={`wl-word ${small ? 'small' : ''} ${cls}`} aria-label={word.toUpperCase()}>
      {[...word].map((ch, i) => (
        <span key={i} className={`wl-tile ${end && ch === end[i] ? 'match' : ''} ${prev && prev[i] !== ch ? 'chg' : ''}`}>
          {ch}
        </span>
      ))}
    </span>
  );
}

/** A finished ladder in one line: COLD › CORD › CARD. */
export function ladderText(words: string[]) {
  return words.map((w) => w.toUpperCase()).join(' › ');
}
