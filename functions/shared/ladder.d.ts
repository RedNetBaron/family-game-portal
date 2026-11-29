export type WordLists = { all: Record<string, Set<string>>; common: Record<string, Set<string>> };
export type Ladder = { start: string; end: string; par: number };

export const LENGTHS: number[];
export const PAR_RANGE: Record<number, [number, number]>;
export const ROUND_COUNTS: number[];
export const PER_ROUND_PRESETS: number[];
export const MIN_PER_ROUND: number;
export const MAX_PER_ROUND: number;
export const REVEAL_SECONDS: number;
export const MAX_STEPS: number;
export const DAILY_LENGTH: number;
export const DAILY_SECONDS: number;
export const DAILY_GRACE_SECONDS: number;

export function wordLists(json: { all: Record<string, string>; common: Record<string, string> }): WordLists;
export function oneApart(a: string, b: string): boolean;
export function graphOf(set: Set<string>): Map<string, string[]>;
export function parOf(lists: WordLists, start: string, end: string): number | null;
export function shortestLadder(lists: WordLists, start: string, end: string): string[] | null;
export function makeLadder(lists: WordLists, length?: number, rand?: () => number): Ladder;
export function encodeRound(words: string[], solvedMs?: number | null): string;
export function decodeRound(s: string | undefined): { words: string[]; ms: number | null };
export function replayLadder(lists: WordLists, start: string, end: string, words: string[]): { words: string[]; solved: boolean; steps: number };
export function roundPoints(solved: boolean, steps: number, par: number, ms: number | null, perRound: number): number;
export function dailyLadderPoints(solved: boolean, steps: number, par: number): number;
