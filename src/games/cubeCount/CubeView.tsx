import { useEffect, useRef, useState } from 'react';
import { hiddenCubes, parsePile } from '../../../functions/shared/cubes.js';

const START_YAW = 0.6;
const START_PITCH = 0.62;
const MIN_PITCH = 0.25;
const MAX_PITCH = 1.45;

type Vec = [number, number, number];
const FACES: { n: Vec; q: Vec[] }[] = [
  { n: [0, 0, 1], q: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [1, 0, 0], q: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { n: [-1, 0, 0], q: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], q: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
  { n: [0, -1, 0], q: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, -1], q: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
];

function mix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
}

/** Draws the pile on a canvas. reveal: hidden cubes solid teal, the rest as gold outlines. */
export function drawPile(canvas: HTMLCanvasElement, pile: string, yaw: number, pitch: number, reveal: boolean, pad = 22) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  if (!W || !H) return;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  const h = parsePile(pile);
  const cubes: Vec[] = [];
  h.forEach((row, r) => row.forEach((ht, c) => { for (let z = 0; z < ht; z++) cubes.push([c, r, z]); }));
  if (!cubes.length) return;
  const filled = new Set(cubes.map(([x, y, z]) => `${x},${y},${z}`));
  // hiddenCubes uses row,col,z; here x = col, y = row.
  const hid = new Set(hiddenCubes(h).map((k) => { const [r, c, z] = k.split(','); return `${c},${r},${z}`; }));

  const cx = h[0].length / 2;
  const cy = h.length / 2;
  const cY = Math.cos(yaw), sY = Math.sin(yaw), cP = Math.cos(pitch), sP = Math.sin(pitch);
  // Screen x, screen y (up), depth (bigger = farther).
  const rot = (x: number, y: number, z: number): Vec => {
    const x1 = x * cY - y * sY;
    const y1 = x * sY + y * cY;
    return [x1, y1 * sP + z * cP, y1 * cP - z * sP];
  };
  const rotN = (n: Vec): Vec => [n[0] * cY - n[1] * sY, n[0] * sY + n[1] * cY, n[2]];

  type Face = { pts: Vec[]; n: Vec; nr: Vec; hidden: boolean };
  const order = cubes
    .map((c) => ({ c, d: rot(c[0] + 0.5 - cx, c[1] + 0.5 - cy, c[2] + 0.5)[2] }))
    .sort((a, b) => b.d - a.d);
  const faces: Face[] = [];
  for (const { c } of order) {
    const [x, y, z] = c;
    const isHid = hid.has(`${x},${y},${z}`);
    for (const f of FACES) {
      const nb = `${x + f.n[0]},${y + f.n[1]},${z + f.n[2]}`;
      if (reveal) {
        // Ghost cubes show all their outer edges; hidden ones are drawn whole.
        if (!isHid && filled.has(nb) && !hid.has(nb)) continue;
      } else {
        if (filled.has(nb)) continue;
        if (f.n[2] === -1) continue;
      }
      const nr = rotN(f.n);
      if (nr[1] * cP - nr[2] * sP >= 0) continue; // facing away
      faces.push({ pts: f.q.map((p) => rot(x + p[0] - cx, y + p[1] - cy, z + p[2])), n: f.n, nr, hidden: isHid });
    }
  }

  // Fit pile and turntable in the canvas.
  const R = Math.hypot(cx, cy) + 0.9;
  const disc: Vec[] = Array.from({ length: 48 }, (_, i) => rot(Math.cos((i / 48) * Math.PI * 2) * R, Math.sin((i / 48) * Math.PI * 2) * R, 0));
  const top = Math.max(...h.flat());
  const fit = disc.concat(disc.map((p, i) => rot(Math.cos((i / 48) * Math.PI * 2) * R * 0.75, Math.sin((i / 48) * Math.PI * 2) * R * 0.75, top)));
  const xs = fit.map((p) => p[0]);
  const ys = fit.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const sc = Math.min((W - pad * 2) / (maxX - minX), (H - pad * 2) / (maxY - minY));
  const ox = W / 2 - ((minX + maxX) / 2) * sc;
  const oy = H / 2 + ((minY + maxY) / 2) * sc;
  const P = (p: Vec) => [ox + p[0] * sc, oy - p[1] * sc] as const;
  const path = (pts: Vec[]) => {
    ctx.beginPath();
    pts.forEach((p, i) => { const [a, b] = P(p); if (i) ctx.lineTo(a, b); else ctx.moveTo(a, b); });
    ctx.closePath();
  };

  path(disc);
  ctx.fillStyle = '#2a1f15';
  ctx.fill();
  ctx.strokeStyle = '#4a3825';
  ctx.lineWidth = 2;
  ctx.stroke();

  const light: Vec = [-0.45, -0.55, 0.7];
  ctx.lineJoin = 'round';
  const draw = (f: Face) => {
    path(f.pts);
    const lit = Math.max(0, f.nr[0] * light[0] + f.nr[1] * light[1] + f.nr[2] * light[2]);
    let fill = f.n[2] === 1 ? mix('#c98a2a', '#ffd27a', lit) : mix('#8a3612', '#f0823f', lit);
    let stroke = '#1a0f05';
    let lw = 1.6;
    if (reveal && !f.hidden) { fill = 'rgba(245,181,68,0.07)'; stroke = 'rgba(245,181,68,0.5)'; lw = 1.1; }
    if (reveal && f.hidden) { fill = f.n[2] === 1 ? mix('#4fb3c9', '#bff3ff', lit) : mix('#1d6f86', '#62cde6', lit); stroke = '#0c2a33'; }
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  };
  if (reveal) {
    // Teal (hidden) cubes first, then the see-through gold outlines over them.
    faces.filter((f) => f.hidden).forEach(draw);
    faces.filter((f) => !f.hidden).forEach(draw);
  } else {
    faces.forEach(draw);
  }
}

/** The pile on its turntable. Drag sideways to spin, up and down to tilt. */
export function CubeView({ pile, reveal = false, height = 300, hint = true }: { pile: string; reveal?: boolean; height?: number; hint?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ yaw: START_YAW, pitch: START_PITCH });
  const [moved, setMoved] = useState(false);
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (canvas.current) drawPile(canvas.current, pile, view.yaw, view.pitch, reveal);
  }, [pile, view, reveal, width, height]);

  // New pile: back to the starting view.
  useEffect(() => { setView({ yaw: START_YAW, pitch: START_PITCH }); setMoved(false); }, [pile]);

  return (
    <div className="cc-stage">
      <canvas
        ref={canvas}
        style={{ height }}
        aria-label="Pile of cubes. Drag to spin it."
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, ...view };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const yaw = d.yaw + (e.clientX - d.x) * 0.012;
          const pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, d.pitch + (e.clientY - d.y) * 0.008));
          setView({ yaw, pitch });
          setMoved(true);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      />
      {moved && (
        <button type="button" className="cc-reset" onClick={() => { setView({ yaw: START_YAW, pitch: START_PITCH }); setMoved(false); }}>
          ↺ Reset view
        </button>
      )}
      {hint && !moved && <div className="cc-hint">👆 Drag to spin the pile</div>}
    </div>
  );
}

/** "5 hidden cubes · 16 you could see" legend under a revealed pile. */
export function RevealLegend({ pile }: { pile: string }) {
  const hid = hiddenCubes(pile).length;
  const total = parsePile(pile).flat().reduce((a, b) => a + b, 0);
  return (
    <div className="cc-legend">
      <span><i className="teal" />{hid} hidden {hid === 1 ? 'cube' : 'cubes'}</span>
      <span><i className="ghost" />{total - hid} you could see</span>
    </div>
  );
}
