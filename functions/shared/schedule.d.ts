export const DAILY_WEEK: string[][];
export const ANYTIME_GAMES: string[];
export const GAMES_WEEK: string[][];
export const WEEKDAYS: string[];
export function weekday(day: string): number;
export function dailiesFor(day: string): string[];
export function isDailyOn(game: string, day: string): boolean;
export function gamesFor(day: string): string[];
export function nextDailyDay(game: string, day: string): string | null;
