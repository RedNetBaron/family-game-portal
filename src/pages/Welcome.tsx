import { httpsCallable } from 'firebase/functions';
import { useState, type FormEvent } from 'react';
import { friendlyError, joinFamily, nameToLogin, signInMember } from '../lib/account';
import { functions } from '../lib/firebase';

const resetFn = httpsCallable<
  { action: 'request'; name: string } | { action: 'reset'; name: string; code: string; password: string },
  { ok: boolean }
>(functions, 'passwordReset');

export function Welcome({ invite }: { invite: string | null }) {
  const [mode, setMode] = useState<'join' | 'signin' | 'forgot'>(invite ? 'join' : 'signin');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!nameToLogin(name)) {
      setError('Please enter a name with at least one letter or number.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'join' && invite) {
        await joinFamily(name, password, invite);
        history.replaceState(null, '', location.pathname);
        dispatchEvent(new HashChangeEvent('hashchange'));
      } else {
        await signInMember(name, password);
      }
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  const joining = mode === 'join' && invite;

  if (mode === 'forgot') {
    return (
      <main className="welcome">
        <img className="hero-logo" src="/logo.png" alt="Game Master Red" width="220" height="220" />
        <h1 className="title">Family Games</h1>
        <ForgotPassword
          name={name}
          setName={setName}
          onBack={() => {
            setError('');
            setMode('signin');
          }}
        />
      </main>
    );
  }

  return (
    <main className="welcome">
      <img className="hero-logo" src="/logo.png" alt="Game Master Red" width="220" height="220" />
      <h1 className="title">Family Games</h1>
      <p className="tagline">Games and chat for the family.</p>
      <form className="card" onSubmit={submit}>
        <h2>{joining ? "You're invited! Pick a name" : 'Sign in'}</h2>
        <label>
          Your name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="username"
            autoCapitalize="words"
            maxLength={30}
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={joining ? 'new-password' : 'current-password'}
            minLength={6}
            required
          />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'One moment…' : joining ? 'Join the family' : 'Sign in'}
        </button>
        {invite && (
          <button
            type="button"
            className="link"
            onClick={() => setMode(joining ? 'signin' : 'join')}
          >
            {joining ? 'Already joined? Sign in' : 'New here? Join with your invite'}
          </button>
        )}
        {!joining && (
          <button type="button" className="link" onClick={() => { setError(''); setMode('forgot'); }}>
            Forgot password?
          </button>
        )}
        {!invite && (
          <p className="hint">New here? Ask for the family invite link.</p>
        )}
      </form>
    </main>
  );
}

function resetError(err: unknown): string {
  const e = err as { code?: string; message?: string };
  if (e?.code === 'functions/invalid-argument' || e?.code === 'functions/permission-denied' || e?.code === 'functions/failed-precondition' || e?.code === 'functions/not-found') {
    return (e.message || "That code doesn't match. Check the name and code.").replace(/\s*\[\d+\]$/, '');
  }
  return 'Something went wrong. Please try again.';
}

/** Names aren't real email addresses, so a reset goes through the family admin's one-time code. */
function ForgotPassword({ name, setName, onBack }: { name: string; setName: (n: string) => void; onBack: () => void }) {
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function ask() {
    setError('');
    if (!nameToLogin(name)) {
      setError('Enter your name first.');
      return;
    }
    setBusy(true);
    try {
      await resetFn({ action: 'request', name });
      setAsked(true);
    } catch (err) {
      setError(resetError(err));
    } finally {
      setBusy(false);
    }
  }

  async function reset(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!nameToLogin(name)) {
      setError('Enter your name first.');
      return;
    }
    setBusy(true);
    try {
      await resetFn({ action: 'reset', name, code, password });
      await signInMember(name, password);
    } catch (err) {
      setError((err as { code?: string })?.code?.startsWith('auth/') ? friendlyError(err) : resetError(err));
      setBusy(false);
    }
  }

  return (
    <form className="card forgot" onSubmit={reset}>
      <h2>Forgot password</h2>
      <p className="hint">GameMaster can give you a one-time code to set a new password.</p>
      <label>
        Your name
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" autoCapitalize="words" maxLength={30} required />
      </label>
      {asked ? (
        <p className="ok" role="status">GameMaster got a message. When they give you a 6-digit code, enter it below.</p>
      ) : (
        <button type="button" className="pill" disabled={busy} onClick={ask}>
          Ask GameMaster for a code
        </button>
      )}
      <label>
        Reset code
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/[^0-9 ]/g, '').slice(0, 7))}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="6 digits"
          required
        />
      </label>
      <label>
        New password
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={6} required />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        {busy ? 'One moment…' : 'Set new password and sign in'}
      </button>
      <button type="button" className="link" onClick={onBack}>
        Back to sign in
      </button>
    </form>
  );
}
