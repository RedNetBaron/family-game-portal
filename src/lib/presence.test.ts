import assert from 'node:assert/strict';
import { isOnline, lastSeenText, ONLINE_MS, sortPeople } from './presenceStatus';

const now = 1_000_000_000;
assert.equal(isOnline({ lastSeen: now - 1000, away: false }, now), true);
assert.equal(isOnline({ lastSeen: now - 1000, away: true }, now), false);
assert.equal(isOnline({ lastSeen: now - ONLINE_MS - 1, away: false }, now), false);
assert.equal(isOnline(undefined, now), false);

assert.equal(lastSeenText({ lastSeen: now - 5000, away: false }, now), 'Online now');
assert.equal(lastSeenText({ lastSeen: now - 5000, away: true }, now), 'Last seen 1m ago');
assert.equal(lastSeenText({ lastSeen: now - 25 * 60_000, away: true }, now), 'Last seen 25m ago');
assert.equal(lastSeenText({ lastSeen: now - 2 * 3600_000 - 60_000, away: true }, now), 'Last seen 2h ago');
assert.equal(lastSeenText({ lastSeen: now - 3 * 86400_000, away: true }, now), 'Last seen 3d ago');
assert.equal(lastSeenText(undefined, now), 'Not seen yet');

const list = sortPeople(
  [
    { uid: 'a', name: 'Zed' },
    { uid: 'b', name: 'Amy' },
    { uid: 'c', name: 'Bob' },
    { uid: 'd', name: 'Cat' },
  ],
  {
    a: { lastSeen: now - 1000, away: false },
    b: { lastSeen: now - 1000, away: false },
    c: { lastSeen: now - 3600_000, away: true },
  },
  now,
);
assert.deepEqual(list.map((p) => p.name), ['Amy', 'Zed', 'Bob', 'Cat']);
console.log('presence tests passed');
