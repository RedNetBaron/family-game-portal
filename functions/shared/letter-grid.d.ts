export const MIN_WORD: number;
export const SIZES: readonly number[];
export const DEFAULT_SIZE: number;
export const TIMER_PRESETS: number[];
export const MIN_SECONDS: number;
export const MAX_SECONDS: number;
export type PlayerResult = {
  uid: string;
  name: string;
  score: number;
  words: { word: string; points: number; shared: boolean }[];
};
export function sizeOf(grid: string[]): number;
export function formatDuration(seconds: number): string;
export function makeGrid(size?: number, rand?: () => number): string[];
export function neighbors(i: number, size?: number): number[];
export function isAdjacent(a: number, b: number, size?: number): boolean;
export function pathToWord(grid: string[], path: number[]): string;
/** Returns a path of tiles spelling the word, or null if it can't be made. */
export function findPath(grid: string[], word: string): number[] | null;
export function wordPoints(word: string): number;
/** Words found by more than one player score nothing. */
export function scoreRound(plays: { uid: string; name: string; words: string[] }[]): PlayerResult[];
/** Every dictionary word that can be made on the grid. */
export function solve(grid: string[], dict: Set<string>, prefixes: Set<string>): string[];
export function wordsOnGrid(grid: string[], list: string[]): string[];
