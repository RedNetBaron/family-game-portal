import { useEffect, useState } from 'react';

const EVERY_MS = 5 * 60 * 1000;

/** True once /version.json names a different build than the one running. */
export function isNewer(running: string, live: unknown): boolean {
  return typeof live === 'string' && live !== '' && live !== running;
}

let found = false;
const listeners = new Set<(v: boolean) => void>();
let started = false;

async function check() {
  if (found || import.meta.env.DEV) return;
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const { build } = (await res.json()) as { build?: unknown };
    if (isNewer(__BUILD_ID__, build)) {
      found = true;
      listeners.forEach((l) => l(true));
    }
  } catch {
    // Offline or a bad response: try again later.
  }
}

function start() {
  if (started) return;
  started = true;
  check();
  setInterval(check, EVERY_MS);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
  window.addEventListener('focus', check);
}

/** Checks on load, when the app comes back to the screen, and every 5 minutes. */
export function useUpdateAvailable(): boolean {
  const [v, setV] = useState(found);
  useEffect(() => {
    start();
    listeners.add(setV);
    return () => void listeners.delete(setV);
  }, []);
  return v;
}
