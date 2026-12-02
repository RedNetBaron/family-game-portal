import { useState } from 'react';
import { useInstallPrompt } from '../lib/installPrompt';
import { isIos, isStandalone } from '../lib/notify';
import { markSeen, seen } from '../lib/prefs';

const KEY = 'install-tip';

/** The iPhone Share icon, drawn so the tip shows exactly what to look for. */
function ShareIcon() {
  return (
    <svg className="share-icon" viewBox="0 0 24 24" width="22" height="22" aria-label="Share button" role="img">
      <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 11H6a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * One-time tip on phones that explains how to add Family Games to the home
 * screen, so it opens full screen like an app. Once dismissed it doesn't come
 * back; the same help stays in Settings > Install app.
 */
export function InstallTip({ force = false }: { force?: boolean }) {
  const [canPrompt, install] = useInstallPrompt();
  const [hidden, setHidden] = useState(() => !force && (seen(KEY) || isStandalone() || !isPhone()));
  if (hidden) return null;
  const close = () => {
    markSeen(KEY);
    setHidden(true);
  };
  const ios = isIos();
  return (
    <div className="card install-tip" role="region" aria-label="Add to Home Screen tip">
      <img src="/apple-touch-icon.png" alt="" width="56" height="56" />
      <div className="install-body">
        <strong>Put Family Games on your home screen</strong>
        <p>It opens full screen like a real app, no app store needed{ios ? ', and it lets "your turn" alerts work on iPhone' : ''}.</p>
        {ios ? (
          <ol className="install-steps">
            <li>
              Tap the Share button <ShareIcon /> {/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent) ? 'next to the address bar' : 'at the bottom of Safari'}.
            </li>
            <li>
              Scroll down and tap <strong>Add to Home Screen</strong>.
            </li>
            <li>
              Tap <strong>Add</strong>, then open Family Games from the new icon.
            </li>
          </ol>
        ) : canPrompt ? null : (
          <ol className="install-steps">
            <li>
              Tap your browser's menu button <span className="menu-dots" aria-label="menu">⋮</span>.
            </li>
            <li>
              Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
            </li>
          </ol>
        )}
        <div className="install-actions">
          {!ios && canPrompt && (
            <button
              className="primary"
              onClick={async () => {
                await install();
                close();
              }}
            >
              Install
            </button>
          )}
          <button className={!ios && canPrompt ? 'pill' : 'primary'} onClick={close}>
            {!ios && canPrompt ? 'Not now' : 'Got it'}
          </button>
        </div>
      </div>
    </div>
  );
}

function isPhone() {
  return window.matchMedia('(pointer: coarse)').matches;
}
