import { useEffect, useState } from 'react';
import { auth } from '../../lib/firebase';
import { cue } from '../../lib/feedback';
import { markSeen, seen } from '../../lib/prefs';

/** detail: what to show under the winner instead of "N points" (Memory Poker shows the hand). */
type Row = { uid: string; name: string; score: number; detail?: string };

/**
 * Trophy banner for the winner on a final results screen, with a burst of
 * confetti and a fanfare the first time this phone sees that game's result.
 */
export function Celebrate({ gameId, over, rows }: { gameId: string; over: boolean; rows: Row[] }) {
  const top = rows.length ? Math.max(...rows.map((r) => r.score)) : 0;
  const winners = rows.filter((r) => r.score === top);
  const show = over && rows.length > 0 && top > 0;
  const me = auth.currentUser?.uid;
  const iWon = winners.some((w) => w.uid === me);
  const [burst, setBurst] = useState(false);

  useEffect(() => {
    if (!show || seen(`win-${gameId}`)) return;
    markSeen(`win-${gameId}`);
    setBurst(true);
    cue(iWon ? 'win' : 'done');
    const t = setTimeout(() => setBurst(false), 4500);
    return () => clearTimeout(t);
  }, [show, gameId, iWon]);

  if (!show) return null;
  const others = winners.filter((w) => w.uid !== me).map((w) => w.name);
  const title =
    winners.length > 1
      ? iWon
        ? `You tied for the win with ${listNames(others)}!`
        : `${listNames(winners.map((w) => w.name))} tie for the win!`
      : iWon
        ? 'You won!'
        : `${winners[0].name} wins!`;

  return (
    <>
      <div className={iWon ? 'card celebrate mine' : 'card celebrate'} role="status">
        <span className="trophy" aria-hidden="true">🏆</span>
        <div>
          <strong>{title}</strong>
          <small>
            {winners[0].detail ?? `${top} ${top === 1 ? 'point' : 'points'}`}
            {iWon ? ' · nice game!' : ''}
          </small>
        </div>
      </div>
      {burst && <Confetti />}
    </>
  );
}

/** "A", "A and B", "A, B and C" */
export function listNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

const COLORS = ['#f5b544', '#e2672a', '#ffd88a', '#fff3dc', '#c94f1c'];

/** Full-screen confetti that falls for a few seconds and then clears itself. */
export function Confetti({ colors = COLORS }: { colors?: string[] }) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const g = canvas.getContext('2d');
    if (!g) return;
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    g.scale(dpr, dpr);
    const bits = Array.from({ length: 140 }, (_, i) => ({
      x: w / 2 + (Math.random() - 0.5) * w * 0.3,
      y: h * 0.35,
      vx: (Math.random() - 0.5) * 9,
      vy: -6 - Math.random() * 9,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      size: 6 + Math.random() * 6,
      color: colors[i % colors.length],
    }));
    let frame = 0;
    let raf = 0;
    const step = () => {
      frame++;
      g.clearRect(0, 0, w, h);
      for (const b of bits) {
        b.vy += 0.22;
        b.vx *= 0.99;
        b.x += b.vx;
        b.y += b.vy;
        b.r += b.vr;
        g.save();
        g.translate(b.x, b.y);
        g.rotate(b.r);
        g.globalAlpha = Math.max(0, 1 - frame / 240);
        g.fillStyle = b.color;
        g.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
        g.restore();
      }
      if (frame < 240) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [canvas, colors]);
  return <canvas ref={setCanvas} className="confetti" aria-hidden="true" />;
}
