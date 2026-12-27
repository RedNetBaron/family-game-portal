import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cue, padTone } from '../../lib/feedback';
import { answerMs, GAP_MS, IDLE_MS, LEAD_MS, MAX_TRAIL, PADS, roundAt, roundOffset, stepMs, watchMs, type Speed } from './logic';
import { Shape, TrailDots } from './Trail';

type Phase = 'ready' | 'watch' | 'turn' | 'got' | 'over';

/** Share of each step the light stays on, so two of the same in a row still blink. */
const ON = 0.68;
const TAP_LIGHT_MS = 200;
const READY_MS = 1500;
const OVER_MS = 2200;

/**
 * Plays a trail round by round until a miss.
 * liveStart: when everyone's round 1 began. Rounds then follow the clock, so every phone stays in step.
 * Without it (take turns, practice) each round starts when the last one is done.
 */
export function TrailRunner({ trail, speed, liveStart, resume = 0, won = false, onScore, onOver, onClose, children }: {
  trail: number[];
  speed: Speed;
  liveStart?: number;
  /** Longest trail already finished (a live player who reloaded the page). */
  resume?: number;
  /** Live: everyone else is out. */
  won?: boolean;
  onScore: (score: number) => void;
  /** Called at once when the try ends. */
  onOver: (score: number) => void;
  /** Called after the ending has been on screen for a moment. */
  onClose: () => void;
  children?: ReactNode;
}) {
  const g = useRef<{ phase: Phase; n: number; t0: number; score: number; taps: number[]; lastTap: number; at: number; sounded: number; tapPad: number; tapUntil: number; title: string; answer: number } | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ phase: 'ready' as Phase, n: 1, lit: -1, shown: 0, taps: 0, title: '', answer: -1 });
  const cb = useRef({ onScore, onOver, onClose, won });
  cb.current = { onScore, onOver, onClose, won };
  const closed = useRef(false);

  if (!g.current) {
    const now = Date.now();
    const n = liveStart === undefined ? 1 : roundAt(speed, now - liveStart);
    g.current = {
      phase: 'ready', n, score: resume, taps: [], lastTap: 0, at: now, sounded: -1, tapPad: -1, tapUntil: 0, title: '', answer: -1,
      t0: liveStart === undefined ? now + READY_MS : liveStart + roundOffset(speed, n),
    };
  }

  function end(title: string, answer = -1) {
    const s = g.current!;
    if (s.phase === 'over') return;
    s.phase = 'over';
    s.at = Date.now();
    s.title = title;
    s.answer = answer;
    cue(answer >= 0 ? 'bad' : 'good');
    cb.current.onOver(s.score);
  }

  function tap(pad: number) {
    const s = g.current!;
    if (s.phase !== 'turn') return;
    const now = Date.now();
    // The loop below may not have run yet after the phone was locked.
    if (now > s.lastTap + IDLE_MS || (liveStart !== undefined && now > s.t0 + watchMs(speed, s.n) + answerMs(s.n))) return;
    s.lastTap = now;
    s.tapPad = pad;
    s.tapUntil = now + TAP_LIGHT_MS;
    const want = trail[s.taps.length];
    if (pad !== want) {
      end('Out!', want);
      return;
    }
    padTone(pad, 260, true);
    s.taps = [...s.taps, pad];
    if (s.taps.length === s.n) {
      s.score = s.n;
      s.phase = 'got';
      s.at = now;
      cb.current.onScore(s.score);
      if (s.n >= MAX_TRAIL) end('You did the whole trail!');
    }
  }

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const s = g.current!;
      const now = Date.now();
      let lit = -1;
      let left = 1;

      // A live player who missed a whole round (locked phone, slow reload) can't catch up.
      if (liveStart !== undefined && s.phase !== 'over' && s.score < roundAt(speed, now - liveStart) - 1) {
        end('Out!', trail[s.taps.length]);
      }
      if (cb.current.won && s.phase !== 'over') end('Last one standing!');

      if (s.phase === 'ready' && now >= s.t0) s.phase = s.score >= s.n ? 'got' : 'watch';
      if (s.phase === 'got') {
        const next = liveStart === undefined ? s.at + GAP_MS : liveStart + roundOffset(speed, s.n + 1);
        if (now >= next) Object.assign(s, { phase: 'watch', n: s.n + 1, t0: next, taps: [], sounded: -1 });
      }
      if (s.phase === 'watch') {
        const step = stepMs(speed, s.n);
        const into = now - s.t0 - LEAD_MS;
        const k = Math.floor(into / step);
        if (k >= s.n) {
          s.phase = 'turn';
          s.lastTap = now;
        } else if (k >= 0) {
          if (into - k * step < step * ON) lit = trail[k];
          if (k !== s.sounded) {
            s.sounded = k;
            padTone(trail[k], step * ON);
          }
        }
      }
      if (s.phase === 'turn') {
        left = (s.lastTap + IDLE_MS - now) / IDLE_MS;
        if (liveStart !== undefined) left = Math.min(left, (s.t0 + watchMs(speed, s.n) + answerMs(s.n) - now) / IDLE_MS);
        if (left <= 0) end('Too slow!', trail[s.taps.length]);
      }
      if (s.phase === 'over') {
        lit = s.answer;
        if (now > s.at + OVER_MS && !closed.current) {
          closed.current = true;
          cb.current.onClose();
        }
      } else if (now < s.tapUntil && s.phase !== 'watch') lit = s.tapPad;

      if (bar.current) {
        bar.current.style.width = `${Math.max(0, Math.min(1, left)) * 100}%`;
        bar.current.classList.toggle('urgent', left < 0.35);
      }
      const next = { phase: s.phase, n: s.n, lit, shown: s.phase === 'watch' ? s.sounded + 1 : 0, taps: s.taps.length, title: s.title, answer: s.answer };
      setView((v) => ((Object.keys(next) as (keyof typeof next)[]).every((k) => v[k] === next[k]) ? v : next));
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // Everything that changes is read through refs; a game's trail, speed and start never change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { phase, n } = view;
  const title = phase === 'ready' ? 'Get ready' : phase === 'watch' ? 'Watch' : phase === 'turn' ? 'Your turn' : phase === 'got' ? 'Got it!' : view.title;
  const note = phase === 'over' && view.answer >= 0 ? `It was the ${PADS[view.answer].toLowerCase()}` : phase === 'got' ? `${n} in a row` : `Trail of ${n}`;
  return (
    <div className="lt-play">
      <div className={`lt-say ${phase === 'turn' || phase === 'got' ? 'go' : ''}`} role="status">
        <strong>{title}</strong>
        <span>{note}</span>
      </div>
      <div className="tq-bar" aria-hidden="true"><div ref={bar} /></div>
      <TrailDots length={n} lit={view.shown} pads={phase === 'watch' || phase === 'ready' ? [] : g.current.taps.slice(0, view.taps)} />
      <div className="lt-pads">
        {PADS.map((name, i) => (
          <button
            key={name}
            type="button"
            className={`lt-pad p${i} ${view.lit === i ? 'lit' : ''}`}
            aria-label={name}
            onPointerDown={() => tap(i)}
            // Keyboards and screen readers send a click with no pointer.
            onClick={(e) => { if (e.detail === 0) tap(i); }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <Shape pad={i} />
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
