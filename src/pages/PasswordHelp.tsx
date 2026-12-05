import { httpsCallable } from 'firebase/functions';
import { useEffect, useState } from 'react';
import { functions } from '../lib/firebase';
import { useIsAdmin } from '../lib/useIsAdmin';
import type { Member } from '../lib/useMember';
import { Loading } from '../components/Loading';

type Person = { uid: string; name: string };
type Request = Person & { at: number | null };
type Made = { code: string; name: string; expiresAt: number };

const call = httpsCallable<{ action: 'list' } | { action: 'code'; uid: string }, unknown>(functions, 'passwordHelp');

const when = (ms: number) =>
  new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' });

/** Admin only: make one-time reset codes for family members who forgot their password. */
export function PasswordHelp({ member }: { member: Member }) {
  const admin = useIsAdmin(member);
  const [data, setData] = useState<{ requests: Request[]; members: Person[] } | null>(null);
  const [pick, setPick] = useState('');
  const [made, setMade] = useState<Made | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function load() {
    call({ action: 'list' })
      .then((r) => setData(r.data as { requests: Request[]; members: Person[] }))
      .catch(() => setError("Couldn't load password help. Try again in a moment."));
  }
  useEffect(() => {
    if (admin) load();
  }, [admin]);

  async function makeCode(uid: string) {
    setBusy(true);
    setError('');
    try {
      const r = await call({ action: 'code', uid });
      setMade(r.data as Made);
      load();
    } catch {
      setError("Couldn't make a code. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  if (!admin) {
    return (
      <section className="scores">
        <h2 className="menu-title">Password help</h2>
        <p className="hint">Only the family admin can make reset codes.</p>
      </section>
    );
  }

  return (
    <section className="scores password-help">
      <h2 className="menu-title">🔑 Password help</h2>
      <p className="hint">
        Make a code, then text or tell it to the person. On the sign-in page they tap <strong>Forgot password?</strong>, enter
        the code and pick a new password. A code works once, for 24 hours.
      </p>

      {made && (
        <div className="card reset-code" role="status">
          <p>Code for {made.name}</p>
          <p className="big-code">{made.code.slice(0, 3)} {made.code.slice(3)}</p>
          <p className="hint">Works until {when(made.expiresAt)}. Making a new code cancels this one.</p>
        </div>
      )}
      {error && <p className="error">{error}</p>}

      {!data ? (
        <Loading />
      ) : (
        <>
          <h3>Asking for help</h3>
          {data.requests.length === 0 ? (
            <p className="hint">Nobody right now.</p>
          ) : (
            <ul className="help-list">
              {data.requests.map((r) => (
                <li key={r.uid}>
                  <span>
                    <strong>{r.name}</strong>
                    {r.at && <span className="hint"> · {when(r.at)}</span>}
                  </span>
                  <button className="primary" disabled={busy} onClick={() => makeCode(r.uid)}>
                    Make code
                  </button>
                </li>
              ))}
            </ul>
          )}

          <h3>Anyone else</h3>
          <div className="help-pick">
            <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Family member">
              <option value="">Pick a name…</option>
              {data.members.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.name}
                </option>
              ))}
            </select>
            <button className="pill" disabled={busy || !pick} onClick={() => makeCode(pick)}>
              Make code
            </button>
          </div>
        </>
      )}
    </section>
  );
}
