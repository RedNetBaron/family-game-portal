// Cube Count: settings and scoring (no Firebase, no React).
import { countCubes, roundPoints, type CubeLevel } from '../../../functions/shared/cubes.js';

export type { CubeLevel };
export const LEVEL_INFO: { id: CubeLevel; label: string; blurb: string }[] = [
  { id: 'easy', label: 'Easy', blurb: 'Small piles. Every cube can be seen' },
  { id: 'medium', label: 'Medium', blurb: 'Up to 25 cubes. Some are buried under others' },
  { id: 'hard', label: 'Hard', blurb: 'Bigger piles with taller towers and more buried cubes' },
];
export const ROUND_COUNTS = [1, 3, 5];
export const PER_ROUND_PRESETS = [20, 30, 60];
export const MIN_PER_ROUND = 10;
export const MAX_PER_ROUND = 120;
/** Pause after each pile to show the answer and the buried cubes. */
export const REVEAL_SECONDS = 6;

export function roundSeconds(rounds: number, perRound: number): number {
  // Games must run at least 30 seconds.
  return Math.max(30, rounds * (perRound + REVEAL_SECONDS));
}

export const perRoundLabel = (s: number) => (s < 60 || s % 60 ? `${s}s` : `${s / 60} min`);

/** A round is stored as "guess:ms" (ms from the pile showing to the guess), or "" when time ran out. */
export function encodeRound(guess: number | null, ms: number): string {
  return guess === null ? '' : `${guess}:${Math.max(0, Math.round(ms))}`;
}
export function decodeRound(s: string | undefined): { guess: number | null; ms: number } {
  if (!s) return { guess: null, ms: 0 };
  const [g, m] = s.split(':');
  const guess = parseInt(g, 10);
  return { guess: Number.isNaN(guess) ? null : guess, ms: parseInt(m, 10) || 0 };
}

export function roundResult(pile: string, entry: string | undefined, perRound: number) {
  const answer = countCubes(pile);
  const { guess, ms } = decodeRound(entry);
  const off = guess === null ? null : Math.abs(guess - answer);
  return { answer, guess, ms, off, points: entry === undefined ? 0 : roundPoints(guess, answer, ms, perRound) };
}

export function offText(off: number | null, ms: number): string {
  if (off === null) return 'no guess';
  if (off === 0) return `exact ${Math.max(1, Math.round(ms / 1000))}s`;
  return `off by ${off}`;
}

export function scoreCubeCount(piles: string[], perRound: number, plays: { uid: string; name: string; rounds: string[] }[]) {
  return plays
    .map((p) => {
      let score = 0;
      let exact = 0;
      piles.forEach((pile, i) => {
        const r = roundResult(pile, p.rounds[i], perRound);
        score += r.points;
        if (r.off === 0) exact++;
      });
      return { uid: p.uid, name: p.name, score, exact };
    })
    .sort((a, b) => b.score - a.score);
}
