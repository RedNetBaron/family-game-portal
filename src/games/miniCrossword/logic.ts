// Mini Crossword: settings and scoring (no Firebase, no React).
import { cleanFill, isSolved, rightWords, roundPoints, layout, type Crossword } from '../../../functions/shared/crossword.js';

export type { Crossword };
export const ROUND_COUNTS = [1, 2, 3];
export const PER_ROUND_PRESETS = [120, 180, 300];
export const MIN_PER_ROUND = 60;
export const MAX_PER_ROUND = 600;
/** Pause after each puzzle to show the answers. */
export const REVEAL_SECONDS = 5;

export function roundSeconds(rounds: number, perRound: number): number {
  return rounds * (perRound + REVEAL_SECONDS);
}

export const perRoundLabel = (s: number) => (s % 60 ? `${s}s` : `${s / 60} min`);

/** A round is stored as "rows|ms": the fill (rows joined by '/', spaces for empty squares) and ms to solve ('' if not solved). */
export function encodeRound(fill: string[], solvedMs: number | null): string {
  return `${cleanFill(fill).join('/')}|${solvedMs === null ? '' : Math.max(0, Math.round(solvedMs))}`;
}
export function decodeRound(s: string | undefined): { fill: string[]; ms: number | null } {
  if (!s) return { fill: cleanFill([]), ms: null };
  const [rows, m] = s.split('|');
  const ms = m ? parseInt(m, 10) : NaN;
  return { fill: cleanFill(rows.split('/')), ms: Number.isNaN(ms) ? null : ms };
}

export function roundResult(p: Crossword, entry: string | undefined, perRound: number) {
  const { fill, ms } = decodeRound(entry);
  const solved = isSolved(p.grid, fill) && ms !== null;
  const words = rightWords(p.grid, fill);
  const total = layout(p.grid).entries.length;
  const points = entry === undefined ? 0 : solved ? roundPoints(p.grid, fill, ms!, perRound) : Math.min(5, words);
  return { fill, ms, solved, words, total, points };
}

export function scoreMiniCrossword(puzzles: Crossword[], perRound: number, plays: { uid: string; name: string; rounds: string[] }[]) {
  return plays
    .map((p) => {
      let score = 0;
      let solved = 0;
      puzzles.forEach((pz, i) => {
        const r = roundResult(pz, p.rounds[i], perRound);
        score += r.points;
        if (r.solved) solved++;
      });
      return { uid: p.uid, name: p.name, score, solved };
    })
    .sort((a, b) => b.score - a.score);
}

export const timeText = (ms: number) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
