// Pure helpers for "your turn" notifications (no Firebase imports, so they can be unit tested).
import { CHALLENGE_MS } from './shared/dash.js';

export const GAME_NAMES = {
  letterGrid: 'Letter Grid',
  categoryDash: 'Category Dash',
  trivia: 'Family Trivia',
  numberTarget: 'Number Target',
  mathSprint: 'Math Sprint',
  wordLadder: 'Word Ladder',
  wordGuess: 'Word Guess',
  memoryPoker: 'Memory Poker',
  cubeCount: 'Cube Count',
  miniCrossword: 'Mini Crossword',
  lightTrail: 'Light Trail',
};

/** How long before a take-turns game closes we remind people who haven't played. */
export const REMIND_HOURS_BEFORE = 3;

/** Message for a brand-new game, or null if it shouldn't notify. */
export function newGameMessage(gameId, game) {
  const name = GAME_NAMES[game.type] ?? 'a game';
  const who = game.createdByName || 'Someone';
  const link = `/#/game/${gameId}`;
  if (game.mode === 'live') {
    return { title: `${who} started a live ${name}`, body: 'Join now before it starts!', link, tag: gameId };
  }
  if (game.mode === 'turns') {
    return { title: `Your turn: ${name}`, body: `${who} started a game. You have 24 hours to play.`, link, tag: gameId };
  }
  return null;
}

export function reminderMessage(gameId, game, hoursLeft) {
  const name = GAME_NAMES[game.type] ?? 'a game';
  return {
    title: `Still your turn: ${name}`,
    body: `${game.createdByName || 'Someone'}'s game closes in about ${hoursLeft} hours.`,
    link: `/#/game/${gameId}`,
    tag: gameId,
  };
}

/**
 * Which tokens to send to: everyone except the excluded people.
 * tokens: [{ token, uid }]. exclude: set or object of uids.
 */
export function recipients(tokens, exclude) {
  const skip = exclude instanceof Set ? exclude : new Set(Object.keys(exclude || {}));
  return tokens.filter((t) => t.token && t.uid && !skip.has(t.uid)).map((t) => t.token);
}

/** True when a take-turns game closes within the next reminder window [start, start + windowMs). */
export function dueForReminder(game, now, windowMs) {
  if (game.mode !== 'turns' || !game.endsAtMs) return false;
  const start = now + REMIND_HOURS_BEFORE * 3600_000;
  return game.endsAtMs >= start && game.endsAtMs < start + windowMs;
}

/** Error codes meaning a token is dead and should be deleted. */
export const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

/** Push for a chat message that tags people. Returns null when nobody is tagged. */
export function mentionMessage(msg) {
  const tags = Array.isArray(msg.mentions) ? msg.mentions : [];
  if (!tags.length) return null;
  const body = String(msg.text || '').slice(0, 140);
  const everyone = tags.includes('everyone');
  return {
    title: everyone ? `${msg.name} to everyone` : `${msg.name} mentioned you`,
    body,
    link: '/#/chat',
    tag: 'chat',
    everyone,
    uids: tags.filter((t) => t !== 'everyone'),
  };
}

/**
 * Push for the author of a post someone replied to. Returns null when there is nobody to tell:
 * no reply, replying to yourself or to a Family Games post, or the author is already pinged by an @mention.
 */
export function replyMessage(msg, announcerUid = 'family-games') {
  const to = msg.replyTo && typeof msg.replyTo.uid === 'string' ? msg.replyTo.uid : '';
  if (!to || to === msg.uid || to === announcerUid) return null;
  const tags = Array.isArray(msg.mentions) ? msg.mentions : [];
  if (tags.includes('everyone') || tags.includes(to)) return null;
  return {
    title: `${msg.name} replied to you`,
    body: String(msg.text || '').slice(0, 140),
    link: '/#/chat',
    tag: 'chat',
    uid: to,
  };
}

/**
 * Kinds of push a person can switch off in Settings (notifyPrefs/{uid}).
 * games: a new game or "your turn". reminders: a turns game closes soon.
 * results: a turns game you played has closed. chat: @mentions and replies.
 */
export const NOTIFY_KINDS = ['games', 'reminders', 'results', 'chat'];

/** True unless the person switched this kind off. Missing prefs mean everything is on. */
export function wants(prefs, kind) {
  return !prefs || prefs[kind] !== false;
}

/** Keeps only the tokens whose owner wants this kind. prefsByUid: { uid: { games: bool, ... } }. */
export function byPrefs(tokens, prefsByUid, kind) {
  return tokens.filter((t) => wants(prefsByUid[t.uid], kind));
}

/**
 * Push for everyone who played a take-turns game once it closes. Null when fewer than 2 played.
 * Category Dash also says how long is left to challenge answers (needs game.endsAtMs and now).
 */
export function resultsMessage(gameId, game, now) {
  if (game.mode !== 'turns') return null;
  const players = Object.keys(game.players || {});
  if (players.length < 2) return null;
  const name = GAME_NAMES[game.type] ?? 'a game';
  const minutesLeft = game.type === 'categoryDash' && game.endsAtMs ? Math.floor((game.endsAtMs + CHALLENGE_MS - now) / 60_000) : 0;
  return {
    title: `Results are in: ${name}`,
    body: minutesLeft >= 5
      ? `See an answer that doesn't fit? You have ${minutesLeft} minutes to challenge it.`
      : `${game.createdByName || 'Someone'}'s game is over. See who won.`,
    link: `/#/game/${gameId}`,
    tag: `${gameId}-results`,
    uids: players,
  };
}

/** True when a take-turns game closed within the last lookbackMs and its results push hasn't gone out. */
export function dueForResults(game, now, lookbackMs) {
  if (game.mode !== 'turns' || !game.endsAtMs || game.resultsSent) return false;
  return game.endsAtMs <= now && game.endsAtMs > now - lookbackMs;
}

/** Push for a "come play" invite from the Who's online sheet. */
export function inviteMessage(ping) {
  if (!ping || !ping.from || !ping.fromName) return null;
  const game = ping.game ? GAME_NAMES[ping.game] : null;
  const link = typeof ping.link === 'string' && ping.link.startsWith('#/') ? `/${ping.link}` : '/#/games';
  return {
    title: game ? `${ping.fromName} invited you to ${game}` : `${ping.fromName} wants to play`,
    body: game ? 'Their live game is waiting in the lobby. Tap to join!' : 'Come pick a game together. Tap to open Family Games.',
    link,
    tag: `invite-${ping.from}`,
  };
}
