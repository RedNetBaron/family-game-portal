export type HistoryKind = 'trivia' | 'crossword';
export type Used = Record<string, number>;
export const HISTORY_KINDS: HistoryKind[];
export const CROSSWORD_REST_DAYS: number[];
export function questionKey(question: string): string;
export function restingWords(used: Used | undefined, now?: number): Set<string>[];
export function stamp(keys: string[], now?: number): Used;
export function gridWords(grid: string[]): string[];
