import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from './firebase';
import type { Member } from './useMember';

/** Admins: meta/admins once it exists, otherwise the member named GameMaster (same rule as the server). */
export function useIsAdmin(member: Member): boolean {
  const byName = member.name === 'GameMaster';
  const [admin, setAdmin] = useState(byName);
  useEffect(() => {
    getDoc(doc(db, 'meta', 'admins'))
      .then((s) => setAdmin(s.exists() ? ((s.get('uids') as string[] | undefined) ?? []).includes(member.uid) : byName))
      .catch(() => setAdmin(byName));
  }, [member.uid, byName]);
  return admin;
}
