import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backfill, dailyPlayEvent, gamePlayEvent, recordPlay, usageRows } from './usage.js';

const ts = (ms) => ({ toMillis: () => ms });
const NOV = Date.parse('2026-11-20T18:00:00Z');
const DEC = Date.parse('2026-12-02T18:00:00Z');

// A tiny in-memory stand-in for Firestore: enough for recordPlay and backfill.
function fakeDb(seed = {}) {
  const store = new Map(Object.entries(seed));
  const INC = Symbol('inc');
  const FieldValue = { increment: (n) => ({ [INC]: n }) };
  const merge = (cur, upd) => {
    const out = { ...(cur || {}) };
    for (const [k, v] of Object.entries(upd)) {
      if (v && typeof v === 'object' && INC in v) out[k] = (out[k] || 0) + v[INC];
      else if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.toMillis !== 'function') out[k] = merge(out[k], v);
      else out[k] = v;
    }
    return out;
  };
  const snap = (path) => ({
    id: path.split('/').pop(),
    exists: store.has(path),
    data: () => store.get(path),
    get: (f) => store.get(path)?.[f],
    ref: docRef(path),
  });
  function docRef(path) {
    return { path, collection: (c) => colRef(`${path}/${c}`), get: async () => snap(path) };
  }
  function colRef(path) {
    return {
      doc: (id) => docRef(`${path}/${id}`),
      get: async () => {
        const docs = [...store.keys()].filter((k) => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes('/')).map(snap);
        return { docs, size: docs.length };
      },
    };
  }
  const db = {
    collection: colRef,
    runTransaction: async (fn) => fn({ get: async (r) => snap(r.path), set: (r, d, o) => store.set(r.path, o?.merge ? merge(store.get(r.path), d) : d) }),
  };
  return { db, FieldValue, store };
}

test('events from game plays and daily scores', () => {
  const ev = gamePlayEvent('g1', 'u1', { type: 'letterGrid', mode: 'turns' }, { startedAt: ts(NOV) });
  assert.deepEqual(ev, { type: 'letterGrid', mode: 'turns', gameKey: 'g1', playKey: 'g1_u1', uid: 'u1', at: NOV, month: '2026-11' });
  assert.equal(gamePlayEvent('g1', 'u1', undefined, {}), null);
  const dw = dailyPlayEvent('2026-11-30_u1', { uid: 'u1', day: '2026-11-30', finishedAt: ts(NOV) });
  assert.equal(dw.type, 'dailyWord');
  assert.equal(dw.mode, 'daily');
  assert.equal(dw.gameKey, '2026-11-30');
  assert.equal(dailyPlayEvent('wl_2026-12-01_u1', { game: 'dailyLadder', uid: 'u1', day: '2026-12-01' }).type, 'dailyLadder');
});

test('recordPlay counts each play and each game once', async () => {
  const { db, FieldValue, store } = fakeDb();
  const live = { type: 'trivia', mode: 'live' };
  assert.equal(await recordPlay(db, FieldValue, gamePlayEvent('g1', 'a', live, { startedAt: ts(DEC) })), true);
  assert.equal(await recordPlay(db, FieldValue, gamePlayEvent('g1', 'b', live, { startedAt: ts(DEC) })), true);
  assert.equal(await recordPlay(db, FieldValue, gamePlayEvent('g1', 'a', live, { startedAt: ts(DEC) })), false);
  await recordPlay(db, FieldValue, gamePlayEvent('g2', 'a', { type: 'trivia', mode: 'turns' }, { startedAt: ts(NOV) }));
  const [row] = usageRows([store.get('usage/trivia')]);
  assert.equal(row.plays, 3);
  assert.equal(row.games, 2);
  assert.equal(row.players, 2);
  assert.deepEqual(row.modes, { live: 2, turns: 1 });
  assert.deepEqual(row.gameModes, { live: 1, turns: 1 });
  assert.deepEqual(row.months, { '2026-12': 2, '2026-11': 1 });
  assert.equal(row.firstAt, NOV);
  assert.equal(row.lastAt, DEC);
});

test('backfill counts existing games and daily scores, and a rerun adds nothing', async () => {
  const { db, FieldValue, store } = fakeDb({
    'games/g1': { type: 'letterGrid', mode: 'live', createdAt: ts(NOV) },
    'games/g1/plays/a': { startedAt: ts(NOV) },
    'games/g1/plays/b': { startedAt: ts(NOV) },
    'dailyScores/2026-11-20_a': { uid: 'a', day: '2026-11-20' },
    'dailyScores/dt_2026-11-20_a': { uid: 'a', day: '2026-11-20', game: 'dailyTarget' },
    'dailyScores/dt_2026-11-21_b': { uid: 'b', day: '2026-11-21', game: 'dailyTarget' },
  });
  assert.deepEqual(await backfill(db, FieldValue), { games: 1, daily: 3, added: 5 });
  assert.equal((await backfill(db, FieldValue)).added, 0);
  assert.equal(store.get('usage/letterGrid').plays, 2);
  assert.equal(store.get('usage/letterGrid').games, 1);
  assert.equal(store.get('usage/dailyWord').plays, 1);
  assert.equal(store.get('usage/dailyTarget').plays, 2);
  assert.equal(store.get('usage/dailyTarget').games, 2);
});
