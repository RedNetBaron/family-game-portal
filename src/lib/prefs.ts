import { useEffect, useState } from 'react';

/** Per-phone settings, saved on the device. */
export type Prefs = {
  sound: boolean;
  vibrate: boolean;
  textSize: TextSize;
};
export type TextSize = 'standard' | 'large' | 'xl';

const DEFAULTS: Prefs = { sound: true, vibrate: true, textSize: 'standard' };
const KEY = 'fg-prefs';
const EVENT = 'fgprefschange';

let cache: Prefs | null = null;

export function getPrefs(): Prefs {
  if (cache) return cache;
  let saved: Partial<Prefs> = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    saved = {};
  }
  cache = { ...DEFAULTS, ...saved };
  return cache;
}

export function setPrefs(patch: Partial<Prefs>) {
  cache = { ...getPrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* storage blocked: lasts until reload */
  }
  applyTextSize();
  window.dispatchEvent(new Event(EVENT));
}

export function usePrefs(): Prefs {
  const [p, setP] = useState(getPrefs);
  useEffect(() => {
    const sync = () => setP(getPrefs());
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  return p;
}

/** Puts the chosen text size on <html>, where the stylesheet picks it up. */
export function applyTextSize() {
  document.documentElement.dataset.text = getPrefs().textSize;
}

/** One-time flags ("seen the install tip", "seen how to play Letter Grid"). */
export function seen(key: string): boolean {
  try {
    return localStorage.getItem(`fg-seen-${key}`) === '1';
  } catch {
    return true; // can't remember it, so don't keep showing it
  }
}

export function markSeen(key: string) {
  try {
    localStorage.setItem(`fg-seen-${key}`, '1');
  } catch {
    /* ignore */
  }
}
