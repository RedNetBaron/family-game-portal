// Family-wide "already played" history for Family Trivia and Mini Crossword, so the same
// questions and words don't keep coming back. Kept in contentHistory/{trivia|crossword}
// as { used: { key: millis } }. Written by the app (anytime games) and the server (Dailies).

export const HISTORY_KINDS = ['trivia', 'crossword'];

/**
 * Crossword words rest after they're played: ideally 3 weeks, at least 1 week, and at the
 * very least 2 days if the word list runs thin.
 */
export const CROSSWORD_REST_DAYS = [21, 7, 2];
const DAY_MS = 86400000;

/** A short stable key for a trivia question (FNV-1a of its text, base 36). */
export function questionKey(question) {
  let h = 0x811c9dc5;
  for (let i = 0; i < question.length; i++) {
    h ^= question.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** The crossword words still resting, strictest first: one Set per CROSSWORD_REST_DAYS entry. */
export function restingWords(used, now = Date.now()) {
  const entries = Object.entries(used || {});
  return CROSSWORD_REST_DAYS.map((days) => new Set(entries.filter(([, t]) => t > now - days * DAY_MS).map(([w]) => w)));
}

/** The history update for these keys: { key: now }. */
export function stamp(keys, now = Date.now()) {
  return Object.fromEntries(keys.map((k) => [k, now]));
}

/** Every word in a crossword grid. */
export function gridWords(grid) {
  const words = [];
  const rows = grid;
  const cols = Array.from({ length: rows[0].length }, (_, c) => rows.map((r) => r[c]).join(''));
  for (const line of [...rows, ...cols]) for (const w of line.split('#')) if (w.length >= 3) words.push(w);
  return words;
}
