// Daily Winner: whoever has the most points across a day's Dailies, all three added up.
// The server picks yesterday's just after midnight Central, once the last puzzles
// started before midnight have run out of time.
import { DAILY_GAMES, dailyGameOf, GAME_LABELS } from './shared/scoring.js';
import { weekday, WEEKDAYS } from './shared/schedule.js';

/**
 * scores: that day's dailyScores docs. Returns null when nobody played, otherwise
 * { points, winners: [{ uid, name, games: [{ game, points }] }] }. Ties share the win.
 */
export function pickDailyWinners(scores) {
  const people = new Map();
  for (const s of scores) {
    const p = people.get(s.uid) ?? { uid: s.uid, name: s.name, points: 0, games: [] };
    p.points += s.points;
    p.games.push({ game: dailyGameOf(s), points: s.points });
    people.set(s.uid, p);
  }
  if (!people.size) return null;
  const points = Math.max(...[...people.values()].map((p) => p.points));
  const winners = [...people.values()]
    .filter((p) => p.points === points)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ uid, name, games }) => ({
      uid,
      name,
      games: games.sort((a, b) => DAILY_GAMES.indexOf(a.game) - DAILY_GAMES.indexOf(b.game)),
    }));
  return { points, winners };
}

/** The chat post. Plain text: the chat doesn't show bold. */
export function dailyWinnerText(day, { points, winners }) {
  const when = WEEKDAYS[weekday(day)];
  const pts = `${points} ${points === 1 ? 'point' : 'points'}`;
  if (winners.length > 1) {
    const names = winners.map((w) => w.name);
    const list = `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    return `🌟 ${when}'s Daily Winners: ${list}, tied with ${pts} each! New Dailies are up. Good luck!`;
  }
  const [w] = winners;
  const games = w.games.map((g) => `${GAME_LABELS[g.game]} ${g.points}`).join(', ');
  return `🌟 ${when}'s Daily Winner: ${w.name} with ${pts}! (${games}) New Dailies are up. Good luck!`;
}

/** Saves a day's Daily Winner and posts it to the chat, together and only once. Returns the winners or null. */
export async function postDailyWinner(db, FieldValue, day) {
  const snap = await db.collection('dailyScores').where('day', '==', day).get();
  const result = pickDailyWinners(snap.docs.map((d) => d.data()));
  if (!result) return null;
  const ref = db.collection('dailyWinners').doc(day);
  return db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) return null;
    tx.set(ref, { day, uids: result.winners.map((w) => w.uid), ...result, createdAt: FieldValue.serverTimestamp() });
    tx.set(db.collection('messages').doc(), {
      uid: 'family-games',
      name: 'Family Games',
      text: dailyWinnerText(day, result),
      createdAt: FieldValue.serverTimestamp(),
    });
    return result;
  });
}
