import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { familyStandings, type Family, type StandingRow } from '../../functions/shared/scoring.js';
import { db } from '../lib/firebase';
import type { Member } from '../lib/useMember';
import { Loading } from '../components/Loading';

type Person = { uid: string; name: string };

function useFamilies() {
  const [list, setList] = useState<Family[] | null>(null);
  const [admins, setAdmins] = useState<string[]>([]);
  useEffect(() => {
    const a = onSnapshot(doc(db, 'meta', 'families'), (s) => setList((s.get('list') as Family[] | undefined) ?? []), () => setList([]));
    const b = onSnapshot(doc(db, 'meta', 'admins'), (s) => setAdmins((s.get('uids') as string[] | undefined) ?? []), () => setAdmins([]));
    return () => {
      a();
      b();
    };
  }, []);
  return { list, admins };
}

/** The Family card on the Scoreboard: average points per member who played this month. */
export function FamilyStandings({ member, rows }: { member: Member; rows: StandingRow[] | null }) {
  const { list, admins } = useFamilies();
  const [editing, setEditing] = useState(false);
  const isAdmin = admins.includes(member.uid);
  if (!list) return null;
  if (!list.length && !isAdmin) return null;

  const fams = rows ? familyStandings(rows, list) : null;
  const mine = list.find((f) => f.uids.includes(member.uid))?.name;

  return (
    <div className="card families">
      <h3>👪 Family standings</h3>
      {editing ? (
        <FamilyEditor member={member} list={list} onDone={() => setEditing(false)} />
      ) : !list.length ? (
        <p className="hint">Group everyone into families to see which family is ahead this month.</p>
      ) : !fams ? (
        <Loading text="Loading" />
      ) : (
        <>
          <p className="hint">A family's score is the average points of its members who played this month, so bigger families don't get an edge.</p>
          <ol className="lg-standings fam-list">
            {fams.map((f) => (
              <li key={f.name} className={f.name === mine ? 'me' : ''}>
                <span className="place">{f.players === 0 ? '–' : f.place === 1 ? '🥇' : f.place === 2 ? '🥈' : f.place === 3 ? '🥉' : `${f.place}.`}</span>
                <span className="who">
                  {f.name}{' '}
                  <small className="hint">
                    {f.players} of {f.size} played · {f.total} pts
                  </small>
                  {f.members.length > 0 && (
                    <small className="fam-members hint">{f.members.map((m) => `${m.name} ${m.points}`).join(' · ')}</small>
                  )}
                </span>
                <span className="pts">
                  {f.avg}
                  <small className="hint"> avg</small>
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
      {isAdmin && !editing && (
        <button className="primary small alt" onClick={() => setEditing(true)}>
          {list.length ? 'Edit families' : 'Set up families'}
        </button>
      )}
    </div>
  );
}

function FamilyEditor({ member, list, onDone }: { member: Member; list: Family[]; onDone: () => void }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [draft, setDraft] = useState<Family[]>(() => (list.length ? list.map((f) => ({ name: f.name, uids: [...f.uids] })) : [{ name: '', uids: [] }, { name: '', uids: [] }]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(
    () =>
      onSnapshot(
        collection(db, 'members'),
        (s) => setPeople(s.docs.map((d) => ({ uid: d.id, name: d.get('name') as string })).filter((p) => p.name).sort((a, b) => a.name.localeCompare(b.name))),
        () => undefined,
      ),
    [],
  );

  const update = (i: number, f: Family) => setDraft((d) => d.map((x, j) => (j === i ? f : x)));

  // Each person belongs to one family: tapping them in one family takes them out of the others.
  function toggle(i: number, uid: string) {
    setDraft((d) =>
      d.map((f, j) => (j === i ? { ...f, uids: f.uids.includes(uid) ? f.uids.filter((u) => u !== uid) : [...f.uids, uid] } : { ...f, uids: f.uids.filter((u) => u !== uid) })),
    );
  }

  async function save() {
    const clean = draft.map((f) => ({ name: f.name.trim().slice(0, 30), uids: f.uids })).filter((f) => f.name || f.uids.length);
    if (clean.some((f) => !f.name)) return setError('Give every family a name.');
    if (new Set(clean.map((f) => f.name.toLowerCase())).size !== clean.length) return setError('Two families have the same name.');
    setBusy(true);
    setError('');
    try {
      await setDoc(doc(db, 'meta', 'families'), { list: clean, updatedBy: member.uid, updatedAt: serverTimestamp() });
      onDone();
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const unassigned = people.filter((p) => !draft.some((f) => f.uids.includes(p.uid)));

  return (
    <div className="fam-editor">
      <p className="hint">Name each family and tap the people in it. Only you can see this.</p>
      {draft.map((f, i) => (
        <div key={i} className="fam-edit">
          <div className="fam-edit-head">
            <input value={f.name} maxLength={30} placeholder="Family name" aria-label="Family name" onChange={(e) => update(i, { ...f, name: e.target.value })} />
            <button className="link small" onClick={() => setDraft((d) => d.filter((_, j) => j !== i))} aria-label={`Remove ${f.name || 'family'}`}>
              Remove
            </button>
          </div>
          <div className="chips small">
            {people.map((p) => (
              <button key={p.uid} className={f.uids.includes(p.uid) ? 'chip on' : 'chip'} onClick={() => toggle(i, p.uid)}>
                {p.name}
              </button>
            ))}
          </div>
        </div>
      ))}
      {unassigned.length > 0 && <p className="hint">Not in a family yet: {unassigned.map((p) => p.name).join(', ')}</p>}
      {error && <p className="error">{error}</p>}
      <div className="fam-actions">
        <button className="link" onClick={() => setDraft((d) => [...d, { name: '', uids: [] }])} disabled={draft.length >= 12}>
          + Add family
        </button>
        <span className="spacer" />
        <button className="link" onClick={onDone}>
          Cancel
        </button>
        <button className="primary small" onClick={save} disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}
