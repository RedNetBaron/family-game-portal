import type { Speed } from './logic';

/** Longest practice trail on this phone, kept for each player and speed. */
const key = (uid: string, speed: Speed) => `fg-trail-best-${uid}-${speed}`;

export function getBest(uid: string, speed: Speed): number {
  try {
    return parseInt(localStorage.getItem(key(uid, speed)) ?? '', 10) || 0;
  } catch {
    return 0;
  }
}

export function saveBest(uid: string, speed: Speed, score: number) {
  try {
    if (score > getBest(uid, speed)) localStorage.setItem(key(uid, speed), String(score));
  } catch {
    /* storage blocked: no personal best on this phone */
  }
}
