import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkCode, hashCode, loginEmail, makeCode, MAX_TRIES } from './reset.js';

test('login email matches the app', () => {
  assert.equal(loginEmail(' Game Master '), 'gamemaster@members.family-games.invalid');
});

test('codes are 6 digits', () => {
  for (let i = 0; i < 50; i++) assert.match(makeCode(), /^\d{6}$/);
});

test('checkCode', () => {
  const now = 1000;
  const rec = { hash: hashCode('u1', '012345'), expiresAtMs: now + 1, tries: 0 };
  assert.equal(checkCode(rec, 'u1', '012 345', now), 'ok');
  assert.equal(checkCode(rec, 'u1', '999999', now), 'wrong');
  assert.equal(checkCode(rec, 'u2', '012345', now), 'wrong');
  assert.equal(checkCode({ ...rec, expiresAtMs: now }, 'u1', '012345', now), 'expired');
  assert.equal(checkCode({ ...rec, tries: MAX_TRIES }, 'u1', '012345', now), 'locked');
  assert.equal(checkCode(null, 'u1', '012345', now), 'none');
});
