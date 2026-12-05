import { useEffect, useState } from 'react';
import {
  disableNotifications,
  enableNotifications,
  isIos,
  isStandalone,
  NOTIFY_KINDS,
  notifyState,
  refreshToken,
  setNotifyPref,
  watchNotifyPrefs,
  type NotifyPrefs,
  type NotifyState,
} from '../lib/notify';
import { useMenuView } from '../lib/useMenuView';
import { useInstallPrompt } from '../lib/installPrompt';
import { useIsAdmin } from '../lib/useIsAdmin';
import type { Member } from '../lib/useMember';
import { cue } from '../lib/feedback';
import { setPrefs, usePrefs, type TextSize } from '../lib/prefs';

const OPEN_EVENT = 'opensettings';

/** Opens the Settings sheet from anywhere in the app. */
export function openSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/** Settings gear for the header, plus the sheet it opens. */
export function SettingsButton({ member }: { member: Member }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);
  return (
    <>
      <button className="icon-btn" onClick={() => setOpen(true)} aria-label="Settings">
        <img src="/icons/settings.png" alt="" width="36" height="36" />
      </button>
      {open && <SettingsSheet member={member} onClose={() => setOpen(false)} />}
    </>
  );
}

function SettingsSheet({ member, onClose }: { member: Member; onClose: () => void }) {
  const uid = member.uid;
  const [view, setView] = useMenuView();
  const admin = useIsAdmin(member);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet card settings" role="dialog" aria-modal="true" aria-label="Settings" onClick={(e) => e.stopPropagation()}>
        <button className="sheet-close link" onClick={onClose} aria-label="Close">✕</button>
        <h3 className="with-icon">
          <img src="/icons/settings.png" alt="" width="40" height="40" />
          Settings
        </h3>

        <section className="set-row">
          <h4>Games menu</h4>
          <div className="seg" role="radiogroup" aria-label="Games menu">
            {(['list', 'grid'] as const).map((v) => (
              <button key={v} role="radio" aria-checked={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
                {v === 'list' ? '☰ List' : '▦ Grid'}
              </button>
            ))}
          </div>
        </section>

        <TextSizeSetting />
        <SoundSetting />
        <NotifySetting uid={uid} />
        <InstallSetting />
        {admin && (
          <section className="set-row">
            <h4>📊 Play counts</h4>
            <p className="hint">Admin only. How often each game gets played.</p>
            <a className="pill" href="#/play-counts" onClick={onClose}>
              See play counts
            </a>
          </section>
        )}
        {admin && (
          <section className="set-row">
            <h4>🔑 Password help</h4>
            <p className="hint">Admin only. Make a reset code for someone who forgot their password.</p>
            <a className="pill" href="#/password-help" onClick={onClose}>
              Open password help
            </a>
          </section>
        )}
      </div>
    </div>
  );
}

function NotifySetting({ uid }: { uid: string }) {
  const [state, setState] = useState<NotifyState>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    notifyState().then((s) => {
      setState(s);
      if (s === 'on') refreshToken(uid);
    });
  }, [uid]);

  async function run(fn: () => Promise<NotifyState>) {
    setBusy(true);
    setError('');
    try {
      setState(await fn());
    } catch {
      setError("Couldn't change notifications. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="set-row">
      <h4>🔔 Notifications</h4>
      {state === 'loading' ? (
        <p className="hint">Checking…</p>
      ) : state === 'unavailable' ? (
        <p className="hint">This browser can't show notifications.</p>
      ) : state === 'ios-install' ? (
        <p className="hint">
          On iPhone, install the app first (see below), then open it from the new icon to turn these on.
        </p>
      ) : state === 'blocked' ? (
        <p className="hint">Notifications are blocked. Turn them on in your phone's settings for Family Games.</p>
      ) : state === 'on' ? (
        <>
          <p className="hint">On for this phone. Pick what you get pinged about:</p>
          <NotifyKinds uid={uid} />
          <button className="pill" disabled={busy} onClick={() => run(disableNotifications)}>
            Turn off on this phone
          </button>
        </>
      ) : (
        <>
          <p className="hint">Get a ping when someone starts a game or it's your turn.</p>
          <button className="primary" disabled={busy} onClick={() => run(() => enableNotifications(uid))}>
            {busy ? 'Turning on…' : 'Turn on notifications'}
          </button>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}

function NotifyKinds({ uid }: { uid: string }) {
  const [prefs, setPrefsState] = useState<NotifyPrefs | null>(null);
  const [error, setError] = useState('');
  useEffect(() => watchNotifyPrefs(uid, setPrefsState), [uid]);
  if (!prefs) return null;
  return (
    <>
      {NOTIFY_KINDS.map((k) => (
        <label key={k.id} className="switch-row">
          <span>{k.label}</span>
          <input
            type="checkbox"
            role="switch"
            checked={prefs[k.id]}
            onChange={(e) => {
              const on = e.target.checked;
              setError('');
              setPrefsState({ ...prefs, [k.id]: on });
              setNotifyPref(uid, k.id, on).catch(() => setError("Couldn't save that. Try again in a moment."));
            }}
          />
        </label>
      ))}
      {error && <p className="error">{error}</p>}
    </>
  );
}

function InstallSetting() {
  const [canPrompt, install] = useInstallPrompt();
  return (
    <section className="set-row">
      <h4>📲 Install app</h4>
      {isStandalone() ? (
        <p className="hint">Installed. You're using the app version on this phone.</p>
      ) : canPrompt ? (
        <>
          <p className="hint">Adds an icon to your phone so it opens like an app.</p>
          <button className="primary" onClick={install}>
            Install app
          </button>
        </>
      ) : isIos() ? (
        <p className="hint">
          In Safari, tap the Share button, then <strong>Add to Home Screen</strong>.
        </p>
      ) : (
        <p className="hint">
          Open your browser's menu and pick <strong>Install app</strong> or <strong>Add to Home screen</strong>.
        </p>
      )}
    </section>
  );
}

const SIZES: { id: TextSize; label: string }[] = [
  { id: 'standard', label: 'Standard' },
  { id: 'large', label: 'Large' },
  { id: 'xl', label: 'Largest' },
];

function TextSizeSetting() {
  const { textSize } = usePrefs();
  return (
    <section className="set-row">
      <h4>🔠 Text size</h4>
      <div className="seg three" role="radiogroup" aria-label="Text size">
        {SIZES.map((s) => (
          <button key={s.id} role="radio" aria-checked={textSize === s.id} className={`size-${s.id} ${textSize === s.id ? 'on' : ''}`} onClick={() => setPrefs({ textSize: s.id })}>
            {s.label}
          </button>
        ))}
      </div>
      <p className="hint">Makes words and buttons bigger all through the app. Game boards stay the same size.</p>
    </section>
  );
}

function SoundSetting() {
  const { sound, vibrate } = usePrefs();
  return (
    <section className="set-row">
      <h4>🔊 Sounds and vibration</h4>
      <label className="switch-row">
        <span>Sounds</span>
        <input
          type="checkbox"
          role="switch"
          checked={sound}
          onChange={(e) => {
            setPrefs({ sound: e.target.checked });
            if (e.target.checked) cue('good');
          }}
        />
      </label>
      <label className="switch-row">
        <span>Vibration</span>
        <input
          type="checkbox"
          role="switch"
          checked={vibrate}
          onChange={(e) => {
            setPrefs({ vibrate: e.target.checked });
            if (e.target.checked) cue('good');
          }}
        />
      </label>
      <p className="hint">Little clicks and buzzes on taps, timers and wins. On iPhone, sounds follow the ring/silent switch.</p>
    </section>
  );
}
