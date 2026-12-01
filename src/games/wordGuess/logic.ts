// Word Guess: game settings and scoring (no Firebase, no React).
import { decodeRound, REVEAL_SECONDS, replayRound, roundPoints } from '../../../functions/shared/wordguess.js';

export function roundSeconds(rounds: number, perRound: number): number {
  return rounds * (perRound + REVEAL_SECONDS);
}

export const perRoundLabel = (s: number) => (s % 60 ? `${s} sec` : `${s / 60} min`);

export function roundResult(valid: Set<string>, answer: string, entry: string | undefined, perRound: number) {
  const { guesses, ms } = decodeRound(entry);
  const r = replayRound(valid, answer, guesses);
  return { ...r, ms, points: entry === undefined ? 0 : roundPoints(r.solved, r.guesses.length, ms, perRound) };
}

export function scoreWordGuess(valid: Set<string>, words: string[], perRound: number, plays: { uid: string; name: string; rounds: string[] }[]) {
  return plays
    .map((p) => {
      let score = 0;
      let solved = 0;
      let guesses = 0;
      words.forEach((w, i) => {
        const r = roundResult(valid, w, p.rounds[i], perRound);
        score += r.points;
        if (r.solved) {
          solved++;
          guesses += r.guesses.length;
        }
      });
      return { uid: p.uid, name: p.name, score, solved, guesses };
    })
    .sort((a, b) => b.score - a.score);
}
