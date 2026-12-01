// Word Ladder: game settings and scoring (no Firebase, no React).
import { decodeRound, REVEAL_SECONDS, replayLadder, roundPoints, type Ladder, type WordLists } from '../../../functions/shared/ladder.js';

export function roundSeconds(rounds: number, perRound: number): number {
  return rounds * (perRound + REVEAL_SECONDS);
}

export const lengthLabel = (n: number) => `${n} letters`;

export function roundResult(lists: WordLists, p: Ladder, entry: string | undefined, perRound: number) {
  const { words, ms } = decodeRound(entry);
  const r = replayLadder(lists, p.start, p.end, words);
  return { ...r, ms, points: entry === undefined ? 0 : roundPoints(r.solved, r.steps, p.par, ms, perRound) };
}

export function scoreWordLadder(lists: WordLists, puzzles: Ladder[], perRound: number, plays: { uid: string; name: string; rounds: string[] }[]) {
  return plays
    .map((p) => {
      let score = 0;
      let solved = 0;
      let atPar = 0;
      puzzles.forEach((pz, i) => {
        const r = roundResult(lists, pz, p.rounds[i], perRound);
        score += r.points;
        if (r.solved) solved++;
        if (r.solved && r.steps <= pz.par) atPar++;
      });
      return { uid: p.uid, name: p.name, score, solved, atPar };
    })
    .sort((a, b) => b.score - a.score);
}
