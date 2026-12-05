// Password reset helpers. Sign-in uses a name, not a real email, so a reset
// goes through the family admin: the admin makes a one-time code and passes it on.
import { createHash, randomInt } from 'node:crypto';

export const CODE_HOURS = 24;
export const MAX_TRIES = 5;
export const REQUEST_EVERY_MINUTES = 10;

/** Same rule as the app: lower case, letters and digits only. */
export function nameToLogin(name) {
  return String(name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function loginEmail(name) {
  return `${nameToLogin(name)}@members.family-games.invalid`;
}

/** A 6-digit code, as text so leading zeros stay. */
export function makeCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function hashCode(uid, code) {
  return createHash('sha256').update(`${uid}:${code}`).digest('hex');
}

export function cleanCode(code) {
  return String(code || '').replace(/\D/g, '');
}

/**
 * Checks a code against the stored record { hash, expiresAtMs, tries }.
 * Returns 'ok', 'none', 'expired', 'locked' or 'wrong'.
 */
export function checkCode(record, uid, code, now) {
  if (!record) return 'none';
  if (record.expiresAtMs <= now) return 'expired';
  if ((record.tries || 0) >= MAX_TRIES) return 'locked';
  return record.hash === hashCode(uid, cleanCode(code)) ? 'ok' : 'wrong';
}

export function requestMessage(name) {
  return {
    title: `${name} forgot their password`,
    body: 'Open Settings > Password help to make them a reset code.',
    link: '/#/password-help',
    tag: 'password-help',
  };
}
