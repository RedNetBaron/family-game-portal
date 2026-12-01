export const WORD_LENGTH: number;
export const MAX_GUESSES: number;
export const ROUND_COUNTS: number[];
export const PER_ROUND_PRESETS: number[];
export const MIN_PER_ROUND: number;
export const MAX_PER_ROUND: number;
export const REVEAL_SECONDS: number;

export function markGuess(guess: string, answer: string): string;
export function pickWords(answers: string[], count: number, rand?: () => number): string[];
export function encodeRound(guesses: string[], solvedMs?: number | null): string;
export function decodeRound(s: string | undefined): { guesses: string[]; ms: number | null };
export function replayRound(valid: Set<string>, answer: string, guesses: string[]): { guesses: string[]; marks: string[]; solved: boolean };
export function guessPoints(n: number): number;
export function roundPoints(solved: boolean, guesses: number, ms: number | null, perRound: number): number;
