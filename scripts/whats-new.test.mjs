import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkNote, isNew } from './whats-new.mjs';

test('the committed note is valid', () => {
  checkNote(JSON.parse(readFileSync(new URL('../whats-new.json', import.meta.url), 'utf8')));
});

test('rejects bad notes', () => {
  assert.throws(() => checkNote({ text: 'hi' }));
  assert.throws(() => checkNote({ id: 'x', text: ' ' }));
  assert.throws(() => checkNote({ id: 'x', text: 'a'.repeat(1001) }));
});

test('posts only a new id', () => {
  const n = checkNote({ id: ' 2026-11-28 ', text: 'hi' });
  assert.equal(isNew(n, '2026-11-28'), false);
  assert.equal(isNew(n, '2026-11-27'), true);
  assert.equal(isNew(n, undefined), true);
});
