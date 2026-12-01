# Family Games

A phone-friendly website where the family chats and plays games together.
Built with React + Vite on Firebase (Hosting, Authentication, Firestore).

## What works now
- Join with a family invite link (`https://<site>/#/join/<invite-code>`), picking a name and password.
- Sign in with that name and password on any phone or computer.
- One family group chat, updating live. You can delete your own messages.
- A Games tab listing the games that are coming.

## Live site
https://family-games-portal.web.app

Every push to `main` builds the site and deploys it, with the Firestore rules, through
`.github/workflows/deploy.yml`. The workflow needs one repository secret,
`FIREBASE_SERVICE_ACCOUNT`: the JSON key from Firebase console > Project settings >
Service accounts > Generate new private key.

## "What's new" posts
After each deploy, the workflow posts `whats-new.json` to the family chat as **Family Games**,
once per `id`. To announce an update, change both `id` (e.g. the date) and `text` (up to 1,000
characters, line breaks with `\n`) in the same PR. Leave the file alone and nothing is posted.
The last posted id is kept in Firestore at `meta/whatsNew`.

## Families and admins
The Scoreboard has a **Family standings** card: each family's score is the average Overall points
of its members who played that month (members who didn't play aren't counted). Admins set up
families right on that card ("Set up families" / "Edit families"). Admins are listed in Firestore
at `meta/admins` (`uids` list). After a deploy, `scripts/seed-admins.mjs` makes the member named
GameMaster the first admin if that document doesn't exist yet; add more uids in the Firebase console.

## Invites
Invite codes are documents in the Firestore `invites` collection. Anyone with
`https://family-games-portal.web.app/#/join/<code>` can join. Delete the document to stop new joins,
or add another document for a new code.

## Local development
```
npm install
npm run emulators        # in one terminal (needs Java)
# .env.local: VITE_USE_EMULATORS=true and VITE_FIREBASE_PROJECT_ID=demo-family-games
npm run dev
```
