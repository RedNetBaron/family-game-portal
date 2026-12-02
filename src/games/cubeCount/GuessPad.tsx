import { useState } from 'react';
import { cue } from '../../lib/feedback';

/** "How many cubes?" box with a number pad and a Guess button. One guess per pile. */
export function GuessPad({ onGuess, disabled = false }: { onGuess: (n: number) => void; disabled?: boolean }) {
  const [value, setValue] = useState('');
  const press = (d: string) => {
    if (disabled) return;
    cue('tap');
    setValue((v) => (v.length >= 3 ? v : v === '0' ? d : v + d));
  };
  return (
    <>
      <div className="cc-guess">
        <label htmlFor="cc-val">How many cubes?</label>
        <output id="cc-val" className="cc-val" aria-live="polite">{value || ' '}</output>
      </div>
      <div className="cc-pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => (
          <button key={d} type="button" onClick={() => press(d)} disabled={disabled}>
            {d}
          </button>
        ))}
        <button type="button" className="del" aria-label="Delete" disabled={disabled} onClick={() => setValue((v) => v.slice(0, -1))}>
          ⌫
        </button>
        <button type="button" className="go" disabled={disabled || !value} onClick={() => onGuess(parseInt(value, 10))}>
          Guess
        </button>
      </div>
    </>
  );
}
