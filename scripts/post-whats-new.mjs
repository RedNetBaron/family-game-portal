// After a deploy: post whats-new.json to the family chat as "Family Games",
// once per id. Run from the deploy workflow with GOOGLE_APPLICATION_CREDENTIALS set.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { ANNOUNCER, checkNote, isNew } from './whats-new.mjs';

// firebase-admin is installed for the Cloud Functions; borrow it from there.
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { FieldValue, getFirestore } = require('firebase-admin/firestore');

const note = checkNote(JSON.parse(readFileSync(new URL('../whats-new.json', import.meta.url), 'utf8')));
initializeApp({ projectId: process.env.FIREBASE_PROJECT || 'family-games-portal' });
const db = getFirestore();
const marker = db.collection('meta').doc('whatsNew');

const posted = await db.runTransaction(async (tx) => {
  const last = await tx.get(marker);
  if (!isNew(note, last.get('lastId'))) return false;
  tx.create(db.collection('messages').doc(), { ...ANNOUNCER, text: note.text, createdAt: FieldValue.serverTimestamp() });
  tx.set(marker, { lastId: note.id, postedAt: FieldValue.serverTimestamp() });
  return true;
});
console.log(posted ? `Posted "What's new" ${note.id} to the family chat.` : `"What's new" ${note.id} was already posted; nothing to do.`);
