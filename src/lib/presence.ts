import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from './firebase';
import type { Member } from './useMember';

import { HEARTBEAT_MS, type Person, type Presence } from './presenceStatus';

export * from './presenceStatus';

/** Keeps this phone's presence fresh while the app is on screen. */
export function usePresenceHeartbeat(uid: string) {
  useEffect(() => {
    const ref = doc(db, 'presence', uid);
    const beat = (away: boolean) => setDoc(ref, { lastSeen: serverTimestamp(), away }).catch(() => undefined);
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      beat(false);
      clearInterval(timer);
      timer = setInterval(() => beat(false), HEARTBEAT_MS);
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
      beat(true);
    };
    const onVis = () => (document.visibilityState === 'visible' ? start() : stop());
    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', stop);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', stop);
    };
  }, [uid]);
}

/** Everyone's presence, live. */
export function usePresence(): Record<string, Presence> {
  const [map, setMap] = useState<Record<string, Presence>>({});
  useEffect(
    () =>
      onSnapshot(
        collection(db, 'presence'),
        (snap) => {
          const out: Record<string, Presence> = {};
          for (const d of snap.docs) {
            const data = d.data({ serverTimestamps: 'estimate' });
            out[d.id] = { lastSeen: data.lastSeen?.toMillis?.() ?? null, away: !!data.away };
          }
          setMap(out);
        },
        () => undefined,
      ),
    [],
  );
  return map;
}

/** Every family member's name, live. */
export function usePeople(): Person[] {
  const [people, setPeople] = useState<Person[]>([]);
  useEffect(
    () =>
      onSnapshot(
        collection(db, 'members'),
        (snap) => setPeople(snap.docs.map((d) => ({ uid: d.id, name: d.get('name') as string })).filter((p) => p.name)),
        () => undefined,
      ),
    [],
  );
  return people;
}

/** "Come play" invites: one doc per person invited, pings/{toUid}, overwritten by each new invite. */
export type Ping = { from: string; fromName: string; link: string; game: string; at: number | null };

/** A live game lobby this member started in the last 30 minutes, if any. Invites link to it. */
export async function myOpenLobby(uid: string): Promise<{ id: string; type: string } | null> {
  const snap = await getDocs(query(collection(db, 'games'), orderBy('createdAt', 'desc'), limit(40)));
  const cutoff = Date.now() - 30 * 60_000;
  for (const d of snap.docs) {
    const g = d.data();
    if (g.createdBy === uid && g.mode === 'live' && g.status === 'lobby' && (g.createdAt?.toMillis?.() ?? 0) > cutoff) {
      return { id: d.id, type: g.type };
    }
  }
  return null;
}

export async function sendInvite(member: Member, toUid: string, lobby: { id: string; type: string } | null) {
  await setDoc(doc(db, 'pings', toUid), {
    from: member.uid,
    fromName: member.name,
    link: lobby ? `#/game/${lobby.id}` : '#/games',
    game: lobby?.type ?? '',
    at: serverTimestamp(),
  });
}

/** The latest invite sent to this member, live. */
export function useMyPing(uid: string): Ping | null {
  const [ping, setPing] = useState<Ping | null>(null);
  useEffect(
    () =>
      onSnapshot(
        doc(db, 'pings', uid),
        (snap) => {
          if (!snap.exists()) return setPing(null);
          const d = snap.data({ serverTimestamps: 'estimate' });
          setPing({ from: d.from, fromName: d.fromName, link: d.link, game: d.game, at: d.at?.toMillis?.() ?? null });
        },
        () => undefined,
      ),
    [uid],
  );
  return ping;
}
