import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dueForReminder, mentionMessage, replyMessage, newGameMessage, recipients, reminderMessage } from './notify.js';

test('live game message', () => {
  const m = newGameMessage('g1', { type: 'trivia', mode: 'live', createdByName: 'Anna' });
  assert.equal(m.title, 'Anna started a live Family Trivia');
  assert.equal(m.link, '/#/game/g1');
});

test('turns game message', () => {
  const m = newGameMessage('g2', { type: 'categoryDash', mode: 'turns', createdByName: 'Ben' });
  assert.equal(m.title, 'Your turn: Category Dash');
  assert.match(m.body, /Ben started a game/);
});

test('reminder message', () => {
  assert.match(reminderMessage('g', { type: 'letterGrid', createdByName: 'Cal' }, 3).body, /about 3 hours/);
});

test('recipients skip creator and players', () => {
  const tokens = [
    { token: 'a1', uid: 'a' },
    { token: 'a2', uid: 'a' },
    { token: 'b1', uid: 'b' },
    { token: 'c1', uid: 'c' },
  ];
  assert.deepEqual(recipients(tokens, new Set(['a'])), ['b1', 'c1']);
  assert.deepEqual(recipients(tokens, { b: 'Ben', c: 'Cal' }), ['a1', 'a2']);
});

test('reminder window', () => {
  const now = 0;
  const h = 3600_000;
  assert.equal(dueForReminder({ mode: 'turns', endsAtMs: 3 * h + 10 }, now, h), true);
  assert.equal(dueForReminder({ mode: 'turns', endsAtMs: 4 * h }, now, h), false);
  assert.equal(dueForReminder({ mode: 'turns', endsAtMs: 2 * h }, now, h), false);
  assert.equal(dueForReminder({ mode: 'live', endsAtMs: 3 * h + 10 }, now, h), false);
});

test('mention message', () => {
  assert.equal(mentionMessage({ name: 'Brian', text: 'hi', mentions: [] }), null);
  const m = mentionMessage({ name: 'Brian', text: '@Anna trivia at 8?', mentions: ['a1'] });
  assert.equal(m.title, 'Brian mentioned you');
  assert.deepEqual(m.uids, ['a1']);
  assert.equal(mentionMessage({ name: 'Brian', text: '@everyone', mentions: ['everyone'] }).everyone, true);
});

test('reply message pings the replied-to author once', () => {
  const base = { uid: 'b1', name: 'Brian', text: 'Nice score!', replyTo: { id: 'm1', uid: 'a1', name: 'Anna', text: 'hi' } };
  const r = replyMessage(base);
  assert.equal(r.title, 'Brian replied to you');
  assert.equal(r.uid, 'a1');
  assert.equal(replyMessage({ ...base, replyTo: undefined }), null);
  assert.equal(replyMessage({ ...base, replyTo: { ...base.replyTo, uid: 'b1' } }), null);
  assert.equal(replyMessage({ ...base, replyTo: { ...base.replyTo, uid: 'family-games' } }), null);
  assert.equal(replyMessage({ ...base, mentions: ['a1'] }), null);
  assert.equal(replyMessage({ ...base, mentions: ['everyone'] }), null);
});

import { byPrefs, dueForResults, resultsMessage, wants } from './notify.js';

test('prefs: missing means on, false means off', () => {
  assert.equal(wants(undefined, 'games'), true);
  assert.equal(wants({ games: false }, 'games'), false);
  assert.equal(wants({ games: false }, 'chat'), true);
  const tokens = [{ token: 'a1', uid: 'a' }, { token: 'b1', uid: 'b' }, { token: 'c1', uid: 'c' }];
  assert.deepEqual(byPrefs(tokens, { a: { reminders: false }, b: { reminders: true } }, 'reminders').map((t) => t.token), ['b1', 'c1']);
});

test('results message goes to players of turns games with 2+ players', () => {
  const m = resultsMessage('g9', { type: 'wordLadder', mode: 'turns', createdByName: 'Dee', players: { a: 'A', b: 'B' } });
  assert.equal(m.title, 'Results are in: Word Ladder');
  assert.deepEqual(m.uids, ['a', 'b']);
  assert.equal(m.link, '/#/game/g9');
  assert.equal(resultsMessage('g', { mode: 'turns', players: { a: 'A' } }), null);
  assert.equal(resultsMessage('g', { mode: 'live', players: { a: 'A', b: 'B' } }), null);
});

test('results due once, only for recently closed turns games', () => {
  const now = 10_000_000;
  const g = { mode: 'turns', endsAtMs: now - 1000 };
  assert.equal(dueForResults(g, now, 3600_000), true);
  assert.equal(dueForResults({ ...g, resultsSent: true }, now, 3600_000), false);
  assert.equal(dueForResults({ ...g, endsAtMs: now + 1000 }, now, 3600_000), false);
  assert.equal(dueForResults({ ...g, endsAtMs: now - 7200_000 }, now, 3600_000), false);
  assert.equal(dueForResults({ ...g, mode: 'solo' }, now, 3600_000), false);
});

import { inviteMessage } from './notify.js';

test('invite push links to the inviter\'s lobby or the Games tab', () => {
  const lobby = inviteMessage({ from: 'a', fromName: 'Dee', link: '#/game/g1', game: 'letterGrid' });
  assert.equal(lobby.title, 'Dee invited you to Letter Grid');
  assert.equal(lobby.link, '/#/game/g1');
  const open = inviteMessage({ from: 'a', fromName: 'Dee', link: '#/games', game: '' });
  assert.equal(open.title, 'Dee wants to play');
  assert.equal(open.link, '/#/games');
  assert.equal(inviteMessage({ from: 'a', fromName: 'Dee', link: 'https://x', game: '' }).link, '/#/games');
  assert.equal(inviteMessage(null), null);
});

test('Category Dash results push says how long is left to challenge', () => {
  const g = { type: 'categoryDash', mode: 'turns', createdByName: 'Dee', players: { a: 'A', b: 'B' }, endsAtMs: 1000 };
  assert.match(resultsMessage('g', g, 1000 + 4 * 60_000).body, /56 minutes to challenge/);
  assert.match(resultsMessage('g', g, 1000 + 2 * 3600_000).body, /game is over/);
  assert.match(resultsMessage('g', { ...g, type: 'trivia' }, 1000).body, /game is over/);
});
