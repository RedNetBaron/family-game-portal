import { useEffect, useRef, useState } from 'react';
import { useOnline } from '../lib/useOnline';

/**
 * A strip under the header when the phone loses its connection, with advice
 * that fits where they are (a live game keeps its clock running). Says
 * "Back online" for a few seconds when the connection returns.
 */
export function ConnectionBanner({ inGame }: { inGame: boolean }) {
  const online = useOnline();
  const wasOffline = useRef(false);
  const [back, setBack] = useState(false);

  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      setBack(false);
      return;
    }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    setBack(true);
    const t = setTimeout(() => setBack(false), 4000);
    return () => clearTimeout(t);
  }, [online]);

  if (online && !back) return null;
  if (online)
    return (
      <div className="conn-banner ok" role="status">
        ✓ Back online. Everything is up to date.
      </div>
    );
  return (
    <div className="conn-banner" role="alert">
      <strong>📡 No internet connection</strong>
      <span>
        {inGame
          ? 'Keep this screen open. Your moves are saved and will send when you reconnect, but the game clock keeps running.'
          : "Check your Wi-Fi or data. We'll reconnect on our own as soon as we can."}
      </span>
    </div>
  );
}
