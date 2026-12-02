import { useEffect, useState } from 'react';
import { useOnline } from '../lib/useOnline';

/**
 * A loading message with a spinner. If it takes a while, it says why
 * (no connection, or just slow) and offers a Try again button.
 */
export function Loading({ text = 'Loading', slowAfter = 8000 }: { text?: string; slowAfter?: number }) {
  const online = useOnline();
  const saving = /Turning in/.test(text);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), slowAfter);
    return () => clearTimeout(t);
  }, [slowAfter]);
  return (
    <div className="center loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <p className="loading-text">{text}…</p>
      {!online ? (
        <p className="loading-help">
          {saving
            ? "You're offline. Keep this screen open and your answers will send as soon as your phone reconnects."
            : "You're offline. This will load as soon as your phone reconnects to Wi-Fi or data."}
        </p>
      ) : slow ? (
        <>
          <p className="loading-help">This is taking longer than usual. Your connection may be slow.</p>
          <button className="pill" onClick={() => window.location.reload()}>
            Try again
          </button>
        </>
      ) : null}
    </div>
  );
}

/** For a game link that no longer works. */
export function GameMissing() {
  return (
    <div className="center">
      <p>This game doesn't exist anymore.</p>
      <a className="pill" href="#/games">Back to Games</a>
    </div>
  );
}
