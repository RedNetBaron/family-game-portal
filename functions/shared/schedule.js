// The weekly schedule (Brian's call, Dec 2026): 3 Dailies a day, and 6 other games on the
// Games tab (the rest sit under "More games"). Days follow the family's day (midnight Central).
// Shared by the website and the server, which refuses a Daily that isn't on today's list.

/** Dailies by weekday, Sunday first. */
export const DAILY_WEEK = [
  ['dailyWord', 'dailyLadder', 'dailyCrossword'],
  ['dailyTarget', 'dailyTrivia', 'dailyDash'],
  ['dailyWord', 'dailyCrossword', 'dailySprint'],
  ['dailyLadder', 'dailyTarget', 'dailyPoker'],
  ['dailyCrossword', 'dailyCubes', 'dailyTrivia'],
  ['dailyWord', 'dailyLadder', 'dailyDash'],
  ['dailySprint', 'dailyCubes', 'dailyPoker'],
];

/** Every game you can start anytime, in Games tab order. */
export const ANYTIME_GAMES = [
  'wordGuess',
  'miniCrossword',
  'letterGrid',
  'categoryDash',
  'wordLadder',
  'trivia',
  'mathSprint',
  'numberTarget',
  'memoryPoker',
  'cubeCount',
  'lightTrail',
];

/**
 * The 6 games on the Games tab each weekday: never a game whose Daily is on today
 * (Daily Target goes with Number Target). Letter Grid has no Daily, so it shows every day.
 */
export const GAMES_WEEK = [
  ['letterGrid', 'categoryDash', 'trivia', 'lightTrail', 'memoryPoker', 'cubeCount'],
  ['wordGuess', 'miniCrossword', 'letterGrid', 'wordLadder', 'mathSprint', 'cubeCount'],
  ['letterGrid', 'categoryDash', 'wordLadder', 'trivia', 'numberTarget', 'memoryPoker'],
  ['wordGuess', 'miniCrossword', 'letterGrid', 'lightTrail', 'trivia', 'cubeCount'],
  ['wordGuess', 'letterGrid', 'wordLadder', 'mathSprint', 'numberTarget', 'memoryPoker'],
  ['miniCrossword', 'letterGrid', 'mathSprint', 'numberTarget', 'memoryPoker', 'cubeCount'],
  ['wordGuess', 'miniCrossword', 'letterGrid', 'categoryDash', 'lightTrail', 'numberTarget'],
];

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** 0 = Sunday for a 'YYYY-MM-DD' family day. */
export function weekday(day) {
  return new Date(`${day}T12:00:00Z`).getUTCDay();
}

export function dailiesFor(day) {
  return DAILY_WEEK[weekday(day)];
}

export function isDailyOn(game, day) {
  return dailiesFor(day).includes(game);
}

export function gamesFor(day) {
  return GAMES_WEEK[weekday(day)];
}

/** The next day (after `day`) a Daily is on, as a weekday name, e.g. 'Thursday'. */
export function nextDailyDay(game, day) {
  const w = weekday(day);
  for (let i = 1; i <= 7; i++) {
    if (DAILY_WEEK[(w + i) % 7].includes(game)) return i === 1 ? 'tomorrow' : WEEKDAYS[(w + i) % 7];
  }
  return null;
}
