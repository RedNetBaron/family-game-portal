export const TRIVIA_COUNT: number;
export const TRIVIA_PER_QUESTION: number;
export const TRIVIA_REVEAL: number;
export const SPRINT_SECONDS: number;
export const SPRINT_LEVEL: 'easy' | 'medium' | 'hard';
export const POKER_LOOK: number;
export const POKER_PICK: number;
export const DASH_COUNT: number;
export const DASH_SECONDS: number;
export const NEW_DAILIES: Record<string, { prefix: string; seconds: number; grace: number; name: string; href: string }>;
export function dailyTriviaPoints(right: number): number;
export function dailySprintPoints(right: number): number;
export function dailyPokerResult(cards: string[], community: string[], picks: number[] | undefined): {
  picks: number[]; hand: string; category: number; best: string; bestPicks: number[]; points: number;
};
export function dashMarks(letter: string, answers: string[]): boolean[];
export function dailyDashPoints(marks: boolean[]): number;
