// After a deploy: if meta/admins doesn't exist yet, make the member named
// ADMIN_NAME (default "GameMaster") the first admin. Admins can set up families
// on the Scoreboard. Does nothing once meta/admins exists; edit it in the
// Firebase console to add or remove admins.
import { createRequire } from 'node:module';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { FieldValue, getFirestore } = require('firebase-admin/firestore');

initializeApp({ projectId: process.env.FIREBASE_PROJECT || 'family-games-portal' });
const db = getFirestore();
const ref = db.collection('meta').doc('admins');
const name = process.env.ADMIN_NAME || 'GameMaster';

if ((await ref.get()).exists) {
  console.log('Admins already set; nothing to do.');
} else {
  const found = await db.collection('members').where('name', '==', name).get();
  if (found.size !== 1) {
    console.log(`Found ${found.size} members named ${name}; not setting an admin.`);
  } else {
    await ref.create({ uids: [found.docs[0].id], createdAt: FieldValue.serverTimestamp() });
    console.log(`Made ${name} the first admin.`);
  }
}
