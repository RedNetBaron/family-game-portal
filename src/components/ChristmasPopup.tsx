import { useCallback, useEffect, useState } from 'react';
import { Confetti } from '../games/common/Celebrate';
import { cue } from '../lib/feedback';
import { markSeen, seen } from '../lib/prefs';

const COLORS = ['#d7263d', '#2e9e5b', '#f5b544', '#ffffff', '#8fd3a8'];

/** Christmas Day and the day after, by the phone's own clock. */
export function isChristmas(now = new Date()) {
  return now.getFullYear() === 2026 && now.getMonth() === 11 && (now.getDate() === 25 || now.getDate() === 26);
}

export function christmasDue(uid: string) {
  return isChristmas() && !seen(`christmas-2026-${uid}`);
}

/** Christmas greeting, shown once to each player on each phone. */
export function ChristmasPopup({ uid, name, onClose }: { uid: string; name: string; onClose: () => void }) {
  const [confetti, setConfetti] = useState(true);
  const close = useCallback(() => {
    markSeen(`christmas-2026-${uid}`);
    onClose();
  }, [uid, onClose]);

  useEffect(() => {
    const t = setTimeout(() => setConfetti(false), 4500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  return (
    <div className="sheet-backdrop" onClick={close}>
      <div className="sheet card christmas" role="dialog" aria-modal="true" aria-labelledby="christmas-title" onClick={(e) => e.stopPropagation()}>
        <div className="christmas-tree" aria-hidden="true">🎄</div>
        <h3 id="christmas-title">
          Merry Christmas,
          <br />
          {name}!
        </h3>
        <p>Wishing you a day full of family, laughter and good games.</p>
        <p className="christmas-gifts" aria-hidden="true">🎁 ⭐ 🎁</p>
        <button
          className="primary wide"
          onClick={() => {
            cue('win');
            close();
          }}
        >
          Merry Christmas!
        </button>
      </div>
      {confetti && <Confetti colors={COLORS} />}
    </div>
  );
}
