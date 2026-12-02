import { useEffect, useState } from 'react';
import whatsNew from '../../whats-new.json';
import { cue } from '../lib/feedback';

const KEY = 'fg-whatsnew-seen';

/**
 * After the app updates, shows that release's "What's new" once on this
 * phone. It uses the same whats-new.json as the chat announcement, so the
 * two always match.
 */
export function WhatsNewPopup() {
  const [open, setOpen] = useState(() => {
    try {
      return !!whatsNew.id && localStorage.getItem(KEY) !== whatsNew.id;
    } catch {
      return false;
    }
  });

  const close = () => {
    try {
      localStorage.setItem(KEY, whatsNew.id);
    } catch {
      /* ignore */
    }
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open) return null;
  // The chat post's title line and "pull down to refresh" line aren't needed here.
  const lines = whatsNew.text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/what's new in family games/i.test(l) && !/refresh/i.test(l));

  return (
    <div className="sheet-backdrop" onClick={close}>
      <div className="sheet card whats-new" role="dialog" aria-modal="true" aria-label="What's new" onClick={(e) => e.stopPropagation()}>
        <img className="whats-new-logo" src="/icon-512.png" alt="" width="96" height="96" />
        <h3>🎉 What's new</h3>
        <p className="hint">Family Games just updated. Here is what changed.</p>
        <ul className="whats-new-list">
          {lines.map((l, i) =>
            l.startsWith('-') || l.startsWith('•') ? <li key={i}>{l.replace(/^[-•]\s*/, '')}</li> : <li key={i} className="plain">{l}</li>,
          )}
        </ul>
        <button
          className="primary wide"
          onClick={() => {
            cue('good');
            close();
          }}
        >
          Let's play!
        </button>
      </div>
    </div>
  );
}
