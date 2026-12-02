// Play counts per game, so the admin can see which games get played and which
// could be retired. A "play" is one person playing one game (or one daily
// puzzle). A "game" is one game session (or one day of a daily puzzle).
//
// Data: usage/{type} holds the totals. usage/{type}/counted/{key} marks each
// play and game already counted, so a trigger that fires twice or the one-time
// backfill never counts anything twice.
import { dailyGameOf, familyMonth } from './shared/scoring.js';

export const ADMIN_NAME = 'GameMaster';

const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : null);

/** A play from games/{gameId}/plays/{uid}. Null if the game doc is missing or odd. */
export function gamePlayEvent(gameId, uid, game, play) {
  if (!game || typeof game.type !== 'string' || !game.type) return null;
  const at = ms(play?.startedAt) ?? ms(game.startAt) ?? ms(game.createdAt) ?? Date.now();
  return {
    type: game.type,
    mode: game.mode === 'turns' || game.mode === 'solo' ? game.mode : 'live',
    gameKey: gameId,
    playKey: `${gameId}_${uid}`,
    uid,
    at,
    month: familyMonth(at),
  };
}

/** A play from dailyScores/{id} (written when someone finishes a daily puzzle). */
export function dailyPlayEvent(id, score) {
  if (!score || typeof score.day !== 'string' || typeof score.uid !== 'string') return null;
  const at = ms(score.finishedAt) ?? Date.parse(`${score.day}T12:00:00-06:00`);
  return {
    type: dailyGameOf(score),
    mode: 'daily',
    gameKey: score.day,
    playKey: id,
    uid: score.uid,
    at,
    month: score.day.slice(0, 7),
  };
}

/** The merge-update for one new play. newGame: this is the game's first counted play. */
export function usageUpdate(ev, current, newGame, increment) {
  const first = current?.firstAt ?? null;
  const last = current?.lastAt ?? null;
  const update = {
    type: ev.type,
    plays: increment(1),
    modes: { [ev.mode]: increment(1) },
    months: { [ev.month]: increment(1) },
    players: { [ev.uid]: increment(1) },
    firstAt: first == null || ev.at < first ? ev.at : first,
    lastAt: last == null || ev.at > last ? ev.at : last,
  };
  if (newGame) {
    update.games = increment(1);
    update.gameModes = { [ev.mode]: increment(1) };
  }
  return update;
}

/** Counts one play (once). Returns true if it was new. */
export async function recordPlay(db, FieldValue, ev) {
  if (!ev) return false;
  const ref = db.collection('usage').doc(ev.type);
  const playMark = ref.collection('counted').doc(`p_${ev.playKey}`);
  const gameMark = ref.collection('counted').doc(`g_${ev.gameKey}`);
  return db.runTransaction(async (tx) => {
    const [cur, p, g] = await Promise.all([tx.get(ref), tx.get(playMark), tx.get(gameMark)]);
    if (p.exists) return false;
    const newGame = !g.exists;
    tx.set(ref, usageUpdate(ev, cur.exists ? cur.data() : null, newGame, FieldValue.increment), { merge: true });
    tx.set(playMark, { at: ev.at });
    if (newGame) tx.set(gameMark, { at: ev.at });
    return true;
  });
}

/** Admins: meta/admins.uids once that exists, otherwise the member named GameMaster. */
export async function isAdmin(db, uid) {
  const [admins, member] = await Promise.all([db.collection('meta').doc('admins').get(), db.collection('members').doc(uid).get()]);
  if (!member.exists) return false;
  if (admins.exists) return (admins.get('uids') || []).includes(uid);
  return member.get('name') === ADMIN_NAME;
}

/** Plain rows for the admin view. */
export function usageRows(docs) {
  return docs.map((d) => ({
    type: d.type,
    plays: d.plays || 0,
    games: d.games || 0,
    players: Object.keys(d.players || {}).length,
    modes: d.modes || {},
    gameModes: d.gameModes || {},
    months: d.months || {},
    firstAt: d.firstAt ?? null,
    lastAt: d.lastAt ?? null,
  }));
}

/** Counts everything already in the database. Safe to run more than once. */
export async function backfill(db, FieldValue) {
  let added = 0;
  const games = await db.collection('games').get();
  for (const g of games.docs) {
    const plays = await g.ref.collection('plays').get();
    for (const p of plays.docs) {
      if (await recordPlay(db, FieldValue, gamePlayEvent(g.id, p.id, g.data(), p.data()))) added++;
    }
  }
  const daily = await db.collection('dailyScores').get();
  for (const d of daily.docs) {
    if (await recordPlay(db, FieldValue, dailyPlayEvent(d.id, d.data()))) added++;
  }
  return { games: games.size, daily: daily.size, added };
}
