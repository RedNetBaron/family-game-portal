import { useEffect, useMemo, useState } from 'react';
import { cellsOf, layout, type Entry } from '../../../functions/shared/crossword.js';

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/** Rows of the fill with one square changed. */
function setCell(fill: string[], r: number, c: number, ch: string): string[] {
  return fill.map((row, i) => (i === r ? row.slice(0, c) + ch + row.slice(c + 1) : row));
}

/**
 * A 5x5 mini crossword you fill in with the on-screen keyboard. Tap a square to pick it,
 * tap it again to switch between across and down. `answer` (after the puzzle) marks wrong letters.
 */
export function CrosswordBoard({
  pattern,
  clues,
  fill,
  onChange,
  disabled = false,
  answer,
}: {
  pattern: string[];
  clues: string[];
  fill: string[];
  onChange?: (fill: string[]) => void;
  disabled?: boolean;
  answer?: string[];
}) {
  const { numbers, entries } = useMemo(() => layout(pattern), [pattern]);
  const [sel, setSel] = useState<{ r: number; c: number; dir: 'a' | 'd' }>(() => {
    const e = entries[0];
    return { r: e.row, c: e.col, dir: e.dir };
  });
  const entryAt = (r: number, c: number, dir: 'a' | 'd') =>
    entries.find((e) => e.dir === dir && cellsOf(e).some(([er, ec]) => er === r && ec === c));
  const current: Entry = entryAt(sel.r, sel.c, sel.dir) ?? entryAt(sel.r, sel.c, sel.dir === 'a' ? 'd' : 'a') ?? entries[0];
  const currentCells = cellsOf(current);
  const clueIndex = entries.indexOf(current);
  const full = fill.every((row, r) => [...row].every((ch, c) => pattern[r][c] === '#' || ch !== ' '));

  function pick(r: number, c: number) {
    if (disabled || pattern[r][c] === '#') return;
    if (r === sel.r && c === sel.c) {
      const other = sel.dir === 'a' ? 'd' : 'a';
      if (entryAt(r, c, other)) setSel({ r, c, dir: other });
      return;
    }
    setSel({ r, c, dir: entryAt(r, c, sel.dir) ? sel.dir : sel.dir === 'a' ? 'd' : 'a' });
  }

  function goEntry(step: number) {
    const e = entries[(clueIndex + step + entries.length) % entries.length];
    const cells = cellsOf(e);
    const empty = cells.find(([r, c]) => fill[r][c] === ' ') ?? cells[0];
    setSel({ r: empty[0], c: empty[1], dir: e.dir });
  }

  function press(key: string) {
    if (disabled || !onChange) return;
    const i = currentCells.findIndex(([r, c]) => r === sel.r && c === sel.c);
    if (key === 'back') {
      if (fill[sel.r][sel.c] !== ' ') {
        onChange(setCell(fill, sel.r, sel.c, ' '));
      } else if (i > 0) {
        const [r, c] = currentCells[i - 1];
        onChange(setCell(fill, r, c, ' '));
        setSel({ ...sel, r, c });
      }
      return;
    }
    const next = setCell(fill, sel.r, sel.c, key);
    onChange(next);
    // Next empty square in this word, else the next word with a gap.
    const rest = currentCells.slice(i + 1).find(([r, c]) => next[r][c] === ' ');
    if (rest) return setSel({ ...sel, r: rest[0], c: rest[1] });
    for (let k = 1; k <= entries.length; k++) {
      const e = entries[(clueIndex + k) % entries.length];
      const gap = cellsOf(e).find(([r, c]) => next[r][c] === ' ');
      if (gap) return setSel({ r: gap[0], c: gap[1], dir: e.dir });
    }
    if (i < currentCells.length - 1) setSel({ ...sel, r: currentCells[i + 1][0], c: currentCells[i + 1][1] });
  }

  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Backspace') press('back');
      else if (e.key === 'Tab') {
        e.preventDefault();
        goEntry(e.shiftKey ? -1 : 1);
      } else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const across = entries.filter((e) => e.dir === 'a');
  const down = entries.filter((e) => e.dir === 'd');

  return (
    <div className="xw">
      {!answer && (
        <div className="xw-clue" aria-live="polite">
          <button type="button" className="xw-step" onClick={() => goEntry(-1)} aria-label="Previous clue" disabled={disabled}>‹</button>
          <span>
            <b>{current.num}{current.dir === 'a' ? 'A' : 'D'}</b> {clues[clueIndex]}
          </span>
          <button type="button" className="xw-step" onClick={() => goEntry(1)} aria-label="Next clue" disabled={disabled}>›</button>
        </div>
      )}
      <div className="xw-grid" role="grid" aria-label="Crossword">
        {pattern.map((row, r) =>
          [...row].map((p, c) => {
            if (p === '#') return <span key={`${r}${c}`} className="xw-cell black" aria-hidden="true" />;
            const ch = fill[r]?.[c] ?? ' ';
            const inWord = !answer && currentCells.some(([er, ec]) => er === r && ec === c);
            const isSel = !answer && r === sel.r && c === sel.c;
            const wrong = answer && ch !== answer[r][c];
            return (
              <button
                key={`${r}${c}`}
                type="button"
                className={`xw-cell${inWord ? ' word' : ''}${isSel ? ' sel' : ''}${wrong ? ' wrong' : ''}${answer && !wrong ? ' right' : ''}`}
                onClick={() => pick(r, c)}
                aria-label={`Row ${r + 1}, column ${c + 1}${ch !== ' ' ? `, ${ch.toUpperCase()}` : ', empty'}`}
              >
                {numbers[r][c] > 0 && <small>{numbers[r][c]}</small>}
                {answer && wrong ? answer[r][c] : ch.trim()}
              </button>
            );
          }),
        )}
      </div>

      {!answer && !disabled && (
        <div className="dw-keys" aria-label="Keyboard">
          {ROWS.map((row, i) => (
            <div key={row} className="dw-keyrow">
              {[...row].map((k) => (
                <button key={k} type="button" className="dw-key" onClick={() => press(k)}>
                  {k}
                </button>
              ))}
              {i === 2 && (
                <button type="button" className="dw-key wide" onClick={() => press('back')} aria-label="Delete">⌫</button>
              )}
            </div>
          ))}
        </div>
      )}
      {!answer && full && !disabled && <p className="hint center-text">Every square is filled. If it isn't solved yet, something's off. Keep going!</p>}

      <div className="xw-lists">
        {[['Across', across], ['Down', down]].map(([title, list]) => (
          <div key={title as string}>
            <h4>{title as string}</h4>
            <ol>
              {(list as Entry[]).map((e) => {
                const k = entries.indexOf(e);
                const on = !answer && e === current;
                return (
                  <li key={k} className={on ? 'on' : ''}>
                    <button type="button" className="link" disabled={disabled || !!answer} onClick={() => setSel({ r: e.row, c: e.col, dir: e.dir })}>
                      <b>{e.num}</b> {clues[k]}
                      {answer && <em> {cellsOf(e).map(([r, c]) => answer[r][c]).join('').toUpperCase()}</em>}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}

/** An empty fill for a pattern. */
export function emptyFill(pattern: string[]): string[] {
  return pattern.map((row) => row.replace(/./g, ' '));
}
