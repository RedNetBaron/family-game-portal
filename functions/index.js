import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { createRequire } from 'node:module';
import { cleanGuess, markGuess, MAX_GUESSES, WORD_LENGTH } from './shared/dailyword.js';
import { DAILY_GRACE_SECONDS, DAILY_SECONDS, makePuzzle, replay, dailyTargetPoints } from './shared/numbers.js';
import { PLAY_POINTS, dailyWordPoints, familyDay, familyMonth, monthName, previousDay, previousMonth, standings, familyStandings } from './shared/scoring.js';
import { byPrefs, DEAD_TOKEN_CODES, inviteMessage, dueForReminder, dueForResults, mentionMessage, newGameMessage, replyMessage, recipients, reminderMessage, resultsMessage, REMIND_HOURS_BEFORE } from './notify.js';
import { DAILY_GRACE_SECONDS as CUBES_GRACE, DAILY_LEVEL as CUBES_LEVEL, DAILY_SECONDS as CUBES_SECONDS, countCubes, dailyCubesPoints, makePile } from './shared/cubes.js';
import { DAILY_GRACE_SECONDS as LADDER_GRACE, DAILY_LENGTH as LADDER_LENGTH, DAILY_SECONDS as LADDER_SECONDS, dailyLadderPoints, makeLadder, replayLadder, wordLists } from './shared/ladder.js';

initializeApp();
// Small family app: keep it to one instance so it can never fan out cost.
setGlobalOptions({ region: 'us-central1', maxInstances: 1, memory: '256MiB' });

const db = getFirestore();
const require = createRequire(import.meta.url);
const VALID = new Set(require('./shared/dailyword-valid.json'));
const ANSWERS = require('./shared/dailyword-answers.json');
let ladderLists = null;
const LADDER = () => (ladderLists ??= wordLists(require('./shared/ladder-words.json')));

/**
 * Every phone's push token. With a kind ('games', 'reminders', 'results', 'chat'),
 * leaves out people who switched that kind off in Settings.
 */
async function allTokens(kind) {
  const [snap, prefs] = await Promise.all([
    db.collection('pushTokens').get(),
    kind ? db.collection('notifyPrefs').get() : null,
  ]);
  const tokens = snap.docs.map((d) => ({ token: d.id, uid: d.get('uid') }));
  if (!kind) return tokens;
  return byPrefs(tokens, Object.fromEntries(prefs.docs.map((d) => [d.id, d.data()])), kind);
}

/** Sends a data-only push (the site's service worker shows it) and deletes dead tokens. */
async function send(tokens, msg) {
  if (!tokens.length) return 0;
  const res = await getMessaging().sendEachForMulticast({
    tokens,
    data: { title: msg.title, body: msg.body, link: msg.link, tag: msg.tag || '' },
    webpush: { headers: { Urgency: 'high', TTL: '3600' } },
  });
  const dead = [];
  res.responses.forEach((r, i) => {
    if (!r.success && DEAD_TOKEN_CODES.has(r.error?.code)) dead.push(tokens[i]);
  });
  await Promise.all(dead.map((t) => db.collection('pushTokens').doc(t).delete().catch(() => undefined)));
  return res.successCount;
}

/** A new game: tell everyone except the person who started it. */
export const notifyNewGame = onDocumentCreated('games/{gameId}', async (event) => {
  const game = event.data?.data();
  if (!game) return;
  const msg = newGameMessage(event.params.gameId, game);
  if (!msg) return;
  const exclude = new Set([game.createdBy, ...Object.keys(game.players || {})]);
  const sent = await send(recipients(await allTokens('games'), exclude), msg);
  console.log(`new ${game.type} ${game.mode} game ${event.params.gameId}: ${sent} sent`);
});

/** Hourly: remind people who haven't played a take-turns game that closes in about 3 hours. */
export const remindTurns = onSchedule({ schedule: 'every 60 minutes', timeZone: 'America/Chicago' }, async () => {
  const now = Date.now();
  const windowMs = 3600_000;
  const from = Timestamp.fromMillis(now + REMIND_HOURS_BEFORE * 3600_000);
  const to = Timestamp.fromMillis(now + REMIND_HOURS_BEFORE * 3600_000 + windowMs);
  const snap = await db.collection('games').where('endsAt', '>=', from).where('endsAt', '<', to).get();
  if (!snap.empty) {
    const tokens = await allTokens('reminders');
    for (const d of snap.docs) {
      const game = d.data();
      if (!dueForReminder({ ...game, endsAtMs: game.endsAt?.toMillis() }, now, windowMs)) continue;
      const sent = await send(recipients(tokens, game.players || {}), reminderMessage(d.id, game, REMIND_HOURS_BEFORE));
      console.log(`reminder for ${d.id}: ${sent} sent`);
    }
  }
});

/** Every 5 minutes, so players hear about a closed game while there's still time to challenge its answers. */
export const announceResults = onSchedule({ schedule: 'every 5 minutes', timeZone: 'America/Chicago' }, () => notifyResults(Date.now()));

/** Take-turns games that closed lately: tell everyone who played that the results are in (once). */
async function notifyResults(now) {
  const lookbackMs = 3 * 3600_000;
  const snap = await db.collection('games').where('endsAt', '>', Timestamp.fromMillis(now - lookbackMs)).where('endsAt', '<=', Timestamp.fromMillis(now)).get();
  let tokens = null;
  for (const d of snap.docs) {
    const game = { ...d.data(), endsAtMs: d.get('endsAt')?.toMillis() };
    if (!dueForResults({ ...game, resultsSent: !!game.resultsSentAt }, now, lookbackMs)) continue;
    const msg = resultsMessage(d.id, game, now);
    await d.ref.update({ resultsSentAt: FieldValue.serverTimestamp() });
    if (!msg) continue;
    tokens ??= await allTokens('results');
    const sent = await send(tokens.filter((t) => msg.uids.includes(t.uid)).map((t) => t.token), msg);
    console.log(`results for ${d.id}: ${sent} sent`);
  }
}

// Play counts (see usage.js). Kept in one block (import included) so other changes to this file merge cleanly.
import { backfill, dailyPlayEvent, gamePlayEvent, isAdmin, recordPlay, usageRows } from './usage.js';

/** Play counts: someone started a round of a game. */
export const countGamePlay = onDocumentCreated('games/{gameId}/plays/{uid}', async (event) => {
  const game = await db.collection('games').doc(event.params.gameId).get();
  await recordPlay(db, FieldValue, gamePlayEvent(event.params.gameId, event.params.uid, game.data(), event.data?.data()));
});

/** Play counts: someone finished a daily puzzle. */
export const countDailyPlay = onDocumentCreated('dailyScores/{id}', async (event) => {
  await recordPlay(db, FieldValue, dailyPlayEvent(event.params.id, event.data?.data()));
});

/**
 * Play counts for the admin. The first call also counts every game and daily
 * puzzle already in the database (from before counting started).
 */
export const playCounts = onCall({ timeoutSeconds: 300 }, async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (!(await isAdmin(db, uid))) throw new HttpsError('permission-denied', 'Admins only.');
  const meta = db.collection('meta').doc('usage');
  if (!(await meta.get()).exists) {
    const r = await backfill(db, FieldValue);
    await meta.set({ backfilledAt: FieldValue.serverTimestamp(), ...r });
    console.log(`play counts backfill: ${r.added} plays from ${r.games} games and ${r.daily} daily scores`);
  }
  const [usage, m] = await Promise.all([db.collection('usage').get(), meta.get()]);
  return { rows: usageRows(usage.docs.map((d) => d.data())), since: m.get('backfilledAt')?.toMillis() ?? null };
});

/** Today's secret word, picked at random the first time anyone guesses. Never readable by the app. */
async function secretFor(day) {
  const ref = db.collection('dailySecrets').doc(day);
  const meta = db.collection('dailySecrets').doc('_used');
  return db.runTransaction(async (tx) => {
    const [snap, used] = await Promise.all([tx.get(ref), tx.get(meta)]);
    if (snap.exists) return snap.get('word');
    const seen = new Set(used.exists ? used.get('words') : []);
    let pool = ANSWERS.filter((w) => !seen.has(w));
    if (!pool.length) pool = ANSWERS;
    const word = pool[Math.floor(Math.random() * pool.length)];
    tx.set(ref, { word, createdAt: FieldValue.serverTimestamp() });
    tx.set(meta, { words: FieldValue.arrayUnion(word) }, { merge: true });
    return word;
  });
}

/** One Daily Word guess. Checks it on the server so the answer never reaches anyone's phone early. */
export const dailyGuess = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const member = await db.collection('members').doc(uid).get();
  if (!member.exists) throw new HttpsError('permission-denied', 'Family members only.');
  const guess = cleanGuess(req.data?.guess);
  if (guess.length !== WORD_LENGTH || !/^[a-z]+$/.test(guess)) throw new HttpsError('invalid-argument', 'Five letters, please.');
  if (!VALID.has(guess)) throw new HttpsError('invalid-argument', 'Not in the word list.');

  const now = Date.now();
  const day = familyDay(now);
  const answer = await secretFor(day);
  const name = member.get('name');
  const playRef = db.collection('dailyPlays').doc(`${day}_${uid}`);
  const scoreRef = db.collection('dailyScores').doc(`${day}_${uid}`);
  const yesterdayRef = db.collection('dailyScores').doc(`${previousDay(day)}_${uid}`);

  return db.runTransaction(async (tx) => {
    const [play, yesterday] = await Promise.all([tx.get(playRef), tx.get(yesterdayRef)]);
    const guesses = play.exists ? play.get('guesses') : [];
    const marks = play.exists ? play.get('marks') : [];
    if (play.exists && play.get('done')) throw new HttpsError('failed-precondition', 'You already finished today.');
    if (!play.exists) onToday('dailyWord', day);
    guesses.push(guess);
    marks.push(markGuess(guess, answer));
    const solved = guess === answer;
    const done = solved || guesses.length >= MAX_GUESSES;
    const data = { uid, name, day, guesses, marks, solved, done, updatedAt: FieldValue.serverTimestamp() };
    if (done) {
      data.answer = answer;
      const streak = solved ? (yesterday.exists && yesterday.get('solved') ? yesterday.get('streak') || 1 : 0) + 1 : 0;
      const points = dailyWordPoints(solved, guesses.length);
      data.points = points;
      data.streak = streak;
      tx.set(scoreRef, { uid, name, day, month: familyMonth(now), solved, guesses: guesses.length, points, streak, pattern: marks, finishedAt: FieldValue.serverTimestamp() });
    }
    tx.set(playRef, data);
    return { guesses, marks, solved, done, answer: done ? answer : null, points: data.points ?? null, streak: data.streak ?? null };
  });
});

// Its own line so it doesn't touch the shared import block other changes edit.
import { keepSaved } from './shared/numbers.js';

/** Today's Daily Target numbers, picked the first time anyone starts. Never readable by the app. */
async function targetFor(day) {
  const ref = db.collection('dailySecrets').doc(`nt_${day}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) return { numbers: snap.get('numbers'), target: snap.get('target') };
    const p = makePuzzle('mix');
    tx.set(ref, { ...p, createdAt: FieldValue.serverTimestamp() });
    return p;
  });
}

/**
 * Daily Target. action 'start' starts your 2-minute clock and returns today's numbers;
 * action 'submit' checks your steps on the server and records your score.
 */
export const dailyTarget = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const member = await db.collection('members').doc(uid).get();
  if (!member.exists) throw new HttpsError('permission-denied', 'Family members only.');
  const now = Date.now();
  const today = familyDay(now);
  const name = member.get('name');

  if (req.data?.action === 'start') {
    const puzzle = await targetFor(today);
    const playRef = db.collection('dailyPlays').doc(`dt_${today}_${uid}`);
    return db.runTransaction(async (tx) => {
      const play = await tx.get(playRef);
      if (play.exists) {
        return { day: today, numbers: play.get('numbers'), target: play.get('target'), startedAt: play.get('startedAt').toMillis(), serverNow: now, done: !!play.get('done') };
      }
      onToday('dailyTarget', today);
      tx.set(playRef, { uid, name, day: today, game: 'dailyTarget', ...puzzle, startedAt: Timestamp.fromMillis(now), done: false });
      return { day: today, ...puzzle, startedAt: now, serverNow: now, done: false };
    });
  }

  // A round started just before midnight can finish just after it.
  const day = req.data?.day === previousDay(today) ? previousDay(today) : today;
  const steps = Array.isArray(req.data?.steps) ? req.data.steps.slice(0, 10).map(String) : [];
  const playRef = db.collection('dailyPlays').doc(`dt_${day}_${uid}`);

  if (req.data?.action === 'save') {
    // Save my best so far and keep trying. Only a closer answer replaces it.
    return db.runTransaction(async (tx) => {
      const play = await tx.get(playRef);
      if (!play.exists) throw new HttpsError('failed-precondition', 'Start the puzzle first.');
      if (play.get('done')) throw new HttpsError('failed-precondition', 'You already finished today.');
      const startedAt = play.get('startedAt').toMillis();
      if (now > startedAt + (DAILY_SECONDS + DAILY_GRACE_SECONDS) * 1000) throw new HttpsError('failed-precondition', 'Time is up.');
      const r = replay(play.get('numbers'), play.get('target'), steps);
      const prev = play.get('saved');
      if (!r.steps.length || (prev && prev.distance <= r.distance)) return { saved: prev || null, replaced: false };
      const saved = {
        best: r.best,
        distance: r.distance,
        steps: r.steps.map((s) => `${s.a}${s.op}${s.b}`),
        seconds: Math.min(DAILY_SECONDS, Math.round((now - startedAt) / 1000)),
      };
      tx.update(playRef, { saved });
      return { saved, replaced: true };
    });
  }

  if (req.data?.action === 'submit') {
    const scoreRef = db.collection('dailyScores').doc(`dt_${day}_${uid}`);
    return db.runTransaction(async (tx) => {
      const play = await tx.get(playRef);
      if (!play.exists) throw new HttpsError('failed-precondition', 'Start the puzzle first.');
      if (play.get('done')) throw new HttpsError('failed-precondition', 'You already finished today.');
      const startedAt = play.get('startedAt').toMillis();
      const tooLate = now > startedAt + (DAILY_SECONDS + DAILY_GRACE_SECONDS) * 1000;
      const numbers = play.get('numbers');
      const target = play.get('target');
      const r = replay(numbers, target, tooLate ? [] : steps);
      // A saved best counts if it's at least as close, or if the final board came in too late.
      const saved = play.get('saved') || null;
      const fromSaved = keepSaved(r, saved, tooLate);
      const late = tooLate && !fromSaved;
      const best = fromSaved ? saved.best : r.best;
      const distance = fromSaved ? saved.distance : r.distance;
      const points = late ? PLAY_POINTS : dailyTargetPoints(distance);
      const seconds = fromSaved ? saved.seconds : Math.min(DAILY_SECONDS, Math.round((now - startedAt) / 1000));
      const kept = fromSaved ? saved.steps : r.steps.map((s) => `${s.a}${s.op}${s.b}`);
      const result = { best, distance, points, seconds, steps: kept, late, fromSaved };
      tx.set(playRef, { ...result, done: true, finishedAt: FieldValue.serverTimestamp() }, { merge: true });
      tx.set(scoreRef, { uid, name, day, month: day.slice(0, 7), game: 'dailyTarget', solved: distance === 0, best, distance, points, seconds, finishedAt: FieldValue.serverTimestamp() });
      return { ...result, numbers, target };
    });
  }

  throw new HttpsError('invalid-argument', 'Unknown action.');
});

/** 8 AM on the 1st: crown last month's champion, post the recap to the chat and ping everyone. */
export const crownChampion = onSchedule({ schedule: '0 8 1 * *', timeZone: 'America/Chicago' }, async () => {
  const month = previousMonth(familyMonth(Date.now()));
  await crown(month);
});

async function crown(month) {
  const [results, daily] = await Promise.all([
    db.collection('results').where('month', '==', month).get(),
    db.collection('dailyScores').where('month', '==', month).get(),
  ]);
  const rows = standings(results.docs.map((d) => d.data()), daily.docs.map((d) => d.data()));
  if (!rows.length) return null;
  const top = rows.slice(0, 3).map((r) => ({ uid: r.uid, name: r.name, points: r.points }));
  const families = familyStandings(rows, (await db.collection('meta').doc('families').get()).get('list') || []);
  // A family only wins outright: no family title on a tie or with one family playing.
  const famWin = families.length > 1 && families[0].players > 0 && families[1].place > 1 ? families[0] : null;
  const family = famWin ? { name: famWin.name, avg: famWin.avg, players: famWin.players } : null;
  await db.collection('champions').doc(month).set({ month, uid: top[0].uid, name: top[0].name, points: top[0].points, top, family, crownedAt: FieldValue.serverTimestamp() });
  const others = top.slice(1).map((r, i) => `${i ? '3rd' : '2nd'} ${r.name} (${r.points})`).join(', ');
  const famLine = family ? ` 👪 Family of the month: ${family.name}, averaging ${family.avg} points per player.` : '';
  const text = `🏆 ${monthName(month)} champion: ${top[0].name} with ${top[0].points} points!${others ? ` ${others}.` : ''}${famLine} New month, fresh start. Good luck!`;
  await db.collection('messages').add({ uid: 'family-games', name: 'Family Games', text, createdAt: FieldValue.serverTimestamp() });
  await send(recipients(await allTokens(), new Set()), { title: `${monthName(month)} champion: ${top[0].name}`, body: 'See the final standings in the Scores tab.', link: '/#/scores', tag: `champ-${month}` });
  return top;
}

/** Chat @mentions and replies: ping the tagged people (or the whole family for @everyone) and the replied-to author. */
export const notifyMention = onDocumentCreated('messages/{id}', async (event) => {
  const msg = event.data?.data();
  if (!msg) return;
  const push = mentionMessage(msg);
  const reply = replyMessage(msg);
  if (!push && !reply) return;
  const all = await allTokens('chat');
  if (push) {
    const tokens = all.filter((t) => t.uid !== msg.uid && (push.everyone || push.uids.includes(t.uid)));
    const sent = await send(tokens.map((t) => t.token), push);
    console.log(`mention in ${event.params.id}: ${sent} sent`);
  }
  if (reply) {
    const sent = await send(all.filter((t) => t.uid === reply.uid).map((t) => t.token), reply);
    console.log(`reply in ${event.params.id}: ${sent} sent`);
  }
});

/** "Come play" invite from the Who's online sheet: push to the invited person (if they get game pushes). */
export const notifyInvite = onDocumentWritten('pings/{uid}', async (event) => {
  const ping = event.data?.after?.data();
  if (!ping) return;
  const msg = inviteMessage(ping);
  if (!msg) return;
  const tokens = (await allTokens('games')).filter((t) => t.uid === event.params.uid);
  const sent = await send(tokens.map((t) => t.token), msg);
  console.log(`invite to ${event.params.uid}: ${sent} sent`);
});

/** Today's Daily Ladder (start, end, par), picked the first time anyone starts. Never readable by the app. */
async function ladderFor(day) {
  const ref = db.collection('dailySecrets').doc(`wl_${day}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) return { start: snap.get('start'), end: snap.get('end'), par: snap.get('par') };
    const p = makeLadder(LADDER(), LADDER_LENGTH);
    tx.set(ref, { ...p, createdAt: FieldValue.serverTimestamp() });
    return p;
  });
}

/**
 * Daily Ladder. action 'start' starts your 3-minute clock and returns today's start and end words;
 * action 'submit' checks your ladder on the server and records your score.
 */
export const dailyLadder = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const member = await db.collection('members').doc(uid).get();
  if (!member.exists) throw new HttpsError('permission-denied', 'Family members only.');
  const now = Date.now();
  const today = familyDay(now);
  const name = member.get('name');

  if (req.data?.action === 'start') {
    const puzzle = await ladderFor(today);
    const playRef = db.collection('dailyPlays').doc(`wl_${today}_${uid}`);
    return db.runTransaction(async (tx) => {
      const play = await tx.get(playRef);
      if (play.exists) {
        return { day: today, start: play.get('start'), end: play.get('end'), par: play.get('par'), startedAt: play.get('startedAt').toMillis(), serverNow: now, done: !!play.get('done') };
      }
      onToday('dailyLadder', today);
      tx.set(playRef, { uid, name, day: today, game: 'dailyLadder', ...puzzle, startedAt: Timestamp.fromMillis(now), done: false });
      return { day: today, ...puzzle, startedAt: now, serverNow: now, done: false };
    });
  }

  if (req.data?.action === 'submit') {
    // A round started just before midnight can finish just after it.
    const day = req.data?.day === previousDay(today) ? previousDay(today) : today;
    const words = Array.isArray(req.data?.words) ? req.data.words.slice(0, 50).map(String) : [];
    const playRef = db.collection('dailyPlays').doc(`wl_${day}_${uid}`);
    const scoreRef = db.collection('dailyScores').doc(`wl_${day}_${uid}`);
    return db.runTransaction(async (tx) => {
      const play = await tx.get(playRef);
      if (!play.exists) throw new HttpsError('failed-precondition', 'Start the puzzle first.');
      if (play.get('done')) throw new HttpsError('failed-precondition', 'You already finished today.');
      const startedAt = play.get('startedAt').toMillis();
      const late = now > startedAt + (LADDER_SECONDS + LADDER_GRACE) * 1000;
      const { start, end, par } = play.data();
      const r = replayLadder(LADDER(), start, end, late ? [] : words);
      const points = dailyLadderPoints(r.solved, r.steps, par);
      const seconds = Math.min(LADDER_SECONDS, Math.round((now - startedAt) / 1000));
      const result = { words: r.words, solved: r.solved, steps: r.steps, points, seconds, late };
      tx.set(playRef, { ...result, done: true, finishedAt: FieldValue.serverTimestamp() }, { merge: true });
      tx.set(scoreRef, { uid, name, day, month: day.slice(0, 7), game: 'dailyLadder', solved: r.solved, steps: r.steps, par, points, seconds, finishedAt: FieldValue.serverTimestamp() });
      return { ...result, start, end, par };
    });
  }

  throw new HttpsError('invalid-argument', 'Unknown action.');
});

/** Today's Daily Cubes pile, picked the first time anyone starts. Never readable by the app. */
async function cubesFor(day) {
  const ref = db.collection('dailySecrets').doc(`cc_${day}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) return snap.get('pile');
    const pile = makePile(CUBES_LEVEL);
    tx.set(ref, { pile, createdAt: FieldValue.serverTimestamp() });
    return pile;
  });
}

/**
 * Daily Cubes. action 'start' starts your 60-second clock and returns today's pile;
 * action 'submit' takes your one guess and records your score.
 */
export const dailyCubes = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const member = await db.collection('members').doc(uid).get();
  if (!member.exists) throw new HttpsError('permission-denied', 'Family members only.');
  const now = Date.now();
  const today = familyDay(now);
  const name = member.get('name');

  if (req.data?.action === 'start') {
    const pile = await cubesFor(today);
    const playRef = db.collection('dailyPlays').doc(`cc_${today}_${uid}`);
    return db.runTransaction(async (tx) => {
      const play = await tx.get(playRef);
      if (play.exists) return { day: today, pile: play.get('pile'), startedAt: play.get('startedAt').toMillis(), serverNow: now, done: !!play.get('done') };
      onToday('dailyCubes', today);
      tx.set(playRef, { uid, name, day: today, game: 'dailyCubes', pile, startedAt: Timestamp.fromMillis(now), done: false });
      return { day: today, pile, startedAt: now, serverNow: now, done: false };
    });
  }

  if (req.data?.action === 'submit') {
    // A pile started just before midnight can be guessed just after it.
    const day = req.data?.day === previousDay(today) ? previousDay(today) : today;
    const raw = Number(req.data?.guess);
    const guess = Number.isInteger(raw) && raw >= 0 && raw < 1000 ? raw : null;
    const playRef = db.collection('dailyPlays').doc(`cc_${day}_${uid}`);
    const scoreRef = db.collection('dailyScores').doc(`cc_${day}_${uid}`);
    return db.runTransaction(async (tx) => {
      const play = await tx.get(playRef);
      if (!play.exists) throw new HttpsError('failed-precondition', 'Start the pile first.');
      if (play.get('done')) throw new HttpsError('failed-precondition', 'You already guessed today.');
      const startedAt = play.get('startedAt').toMillis();
      const late = now > startedAt + (CUBES_SECONDS + CUBES_GRACE) * 1000;
      const pile = play.get('pile');
      const answer = countCubes(pile);
      const counted = late ? null : guess;
      const off = counted === null ? null : Math.abs(counted - answer);
      const points = dailyCubesPoints(counted, answer);
      const seconds = Math.max(1, Math.min(CUBES_SECONDS, Math.round((now - startedAt) / 1000)));
      const result = { guess: counted, answer, off, points, seconds, late };
      tx.set(playRef, { ...result, done: true, finishedAt: FieldValue.serverTimestamp() }, { merge: true });
      tx.set(scoreRef, { uid, name, day, month: day.slice(0, 7), game: 'dailyCubes', solved: off === 0, guess: counted, answer, off, points, seconds, finishedAt: FieldValue.serverTimestamp() });
      return { ...result, pile };
    });
  }

  throw new HttpsError('invalid-argument', 'Unknown action.');
});

// Dailies added Dec 2026 (Crossword, Trivia, Sprint, Poker, Dash). Kept in one block so other changes merge cleanly.
import { dailyPuzzle as handleDailyPuzzle } from './daily-puzzles.js';
import { isDailyOn, nextDailyDay } from './shared/schedule.js';

export const dailyPuzzle = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const member = await db.collection('members').doc(uid).get();
  if (!member.exists) throw new HttpsError('permission-denied', 'Family members only.');
  return handleDailyPuzzle(db, { FieldValue, Timestamp }, uid, member.get('name'), req.data);
});

/** The weekly schedule: a Daily can only be started on its days. */
function onToday(game, day) {
  if (!isDailyOn(game, day)) throw new HttpsError('failed-precondition', `Not today. It's back ${nextDailyDay(game, day)}.`);
}

// Password reset (see reset.js). Kept in one block (imports included) so other changes to this file merge cleanly.
import { getAuth } from 'firebase-admin/auth';
import { checkCode, CODE_HOURS, hashCode, loginEmail, makeCode, MAX_TRIES, REQUEST_EVERY_MINUTES, requestMessage } from './reset.js';

/** The member a sign-in name belongs to, or null. */
async function memberByName(name) {
  const user = await getAuth().getUserByEmail(loginEmail(name)).catch(() => null);
  if (!user) return null;
  const member = await db.collection('members').doc(user.uid).get();
  return member.exists ? { uid: user.uid, name: member.get('name') } : null;
}

async function adminUids() {
  const admins = await db.collection('meta').doc('admins').get();
  if (admins.exists) return admins.get('uids') || [];
  const snap = await db.collection('members').where('name', '==', 'GameMaster').get();
  return snap.docs.map((d) => d.id);
}

/**
 * Sign-in page, no account needed.
 * { action: 'request', name }: tells the admin this person needs a reset code.
 * { action: 'reset', name, code, password }: sets a new password with the admin's code.
 */
export const passwordReset = onCall(async (req) => {
  const action = req.data?.action;
  const member = await memberByName(req.data?.name);
  const now = Date.now();
  if (action === 'request') {
    // Same answer whether or not the name exists.
    if (!member) return { ok: true };
    const ref = db.collection('resetRequests').doc(member.uid);
    const last = await ref.get();
    if (last.exists && now - (last.get('requestedAt')?.toMillis() ?? 0) < REQUEST_EVERY_MINUTES * 60_000) return { ok: true };
    await ref.set({ name: member.name, requestedAt: FieldValue.serverTimestamp() });
    const admins = new Set(await adminUids());
    const tokens = (await allTokens()).filter((t) => admins.has(t.uid)).map((t) => t.token);
    const sent = await send(tokens, requestMessage(member.name));
    console.log(`password help request from ${member.uid}: ${sent} sent`);
    return { ok: true };
  }
  if (action === 'reset') {
    const password = String(req.data?.password || '');
    if (password.length < 6) throw new HttpsError('invalid-argument', 'Please use a password of at least 6 characters.');
    if (!member) throw new HttpsError('not-found', "That code doesn't match. Check the name and code.");
    const ref = db.collection('resetCodes').doc(member.uid);
    const snap = await ref.get();
    const record = snap.exists ? { ...snap.data(), expiresAtMs: snap.get('expiresAt').toMillis() } : null;
    const result = checkCode(record, member.uid, req.data?.code, now);
    if (result === 'wrong') {
      await ref.update({ tries: FieldValue.increment(1) });
      const left = MAX_TRIES - (record.tries || 0) - 1;
      throw new HttpsError('permission-denied', left > 0 ? "That code doesn't match. Check the name and code." : 'Too many wrong tries. Ask for a new code.');
    }
    if (result === 'none' || result === 'expired') throw new HttpsError('failed-precondition', result === 'none' ? "That code doesn't match. Check the name and code." : 'That code has expired. Ask for a new one.');
    if (result === 'locked') throw new HttpsError('permission-denied', 'Too many wrong tries. Ask for a new code.');
    await getAuth().updateUser(member.uid, { password });
    await Promise.all([ref.delete(), db.collection('resetRequests').doc(member.uid).delete()]);
    console.log(`password reset for ${member.uid}`);
    return { ok: true };
  }
  throw new HttpsError('invalid-argument', 'Unknown action.');
});

/**
 * Admin only. { action: 'list' }: open requests and all members.
 * { action: 'code', uid }: a fresh one-time code for that member (replaces any older one).
 */
export const passwordHelp = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (!(await isAdmin(db, uid))) throw new HttpsError('permission-denied', 'Admins only.');
  if (req.data?.action === 'list') {
    const [requests, members] = await Promise.all([db.collection('resetRequests').get(), db.collection('members').get()]);
    return {
      requests: requests.docs.map((d) => ({ uid: d.id, name: d.get('name'), at: d.get('requestedAt')?.toMillis() ?? null })),
      members: members.docs.map((d) => ({ uid: d.id, name: d.get('name') })).sort((a, b) => a.name.localeCompare(b.name)),
    };
  }
  if (req.data?.action === 'code') {
    const target = String(req.data?.uid || '');
    const member = target && (await db.collection('members').doc(target).get());
    if (!member?.exists) throw new HttpsError('not-found', 'No such member.');
    const code = makeCode();
    const expiresAt = Timestamp.fromMillis(Date.now() + CODE_HOURS * 3600_000);
    await db.collection('resetCodes').doc(target).set({ hash: hashCode(target, code), expiresAt, tries: 0, by: uid, createdAt: FieldValue.serverTimestamp() });
    console.log(`reset code made for ${target} by ${uid}`);
    return { code, name: member.get('name'), expiresAt: expiresAt.toMillis() };
  }
  throw new HttpsError('invalid-argument', 'Unknown action.');
});

// Daily Winner (see daily-winner.js). Kept in one block (import included) so other changes to this file merge cleanly.
import { postDailyWinner } from './daily-winner.js';

/**
 * 12:15 AM Central: yesterday's Daily Winner. Late enough that a puzzle started just before
 * midnight has run out of time, early enough to be there when the winner wakes up. No push.
 */
export const dailyWinner = onSchedule({ schedule: '15 0 * * *', timeZone: 'America/Chicago', retryCount: 3 }, async () => {
  const day = previousDay(familyDay(Date.now()));
  const r = await postDailyWinner(db, FieldValue, day);
  console.log(`daily winner ${day}: ${r ? `${r.winners.map((w) => w.uid).join(', ')} (${r.points})` : 'nothing to post'}`);
});
