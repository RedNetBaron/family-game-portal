/**
 * Who's online: each open app writes presence/{uid} = { lastSeen, away } every
 * HEARTBEAT_MS while it's on screen, and once with away: true when it's hidden.
 * Someone counts as online when their last heartbeat is recent and they aren't away.
 */
export const HEARTBEAT_MS = 90_000;
/** A heartbeat older than this means the app was closed without saying so. */
export const ONLINE_MS = 4 * 60_000;

export type Presence = { lastSeen: number | null; away: boolean };

export function isOnline(p: Presence | undefined, now: number): boolean {
  return !!p && !p.away && p.lastSeen != null && now - p.lastSeen < ONLINE_MS;
}

/** "Online now", "Last seen 5m ago", "Last seen 2h ago", "Last seen 3d ago", "Not seen yet". */
export function lastSeenText(p: Presence | undefined, now: number): string {
  if (isOnline(p, now)) return 'Online now';
  if (!p || p.lastSeen == null) return 'Not seen yet';
  const mins = Math.max(1, Math.floor((now - p.lastSeen) / 60_000));
  if (mins < 60) return `Last seen ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Last seen ${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `Last seen ${days}d ago`;
  return 'Last seen over a month ago';
}

export type Person = { uid: string; name: string };
export type PersonStatus = Person & { online: boolean; text: string; lastSeen: number | null };

/** Everyone, online people first (A to Z), then the rest by most recently seen. */
export function sortPeople(people: Person[], presence: Record<string, Presence>, now: number): PersonStatus[] {
  return people
    .map((p) => {
      const pr = presence[p.uid];
      return { ...p, online: isOnline(pr, now), text: lastSeenText(pr, now), lastSeen: pr?.lastSeen ?? null };
    })
    .sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      if (a.online) return a.name.localeCompare(b.name);
      return (b.lastSeen ?? 0) - (a.lastSeen ?? 0) || a.name.localeCompare(b.name);
    });
}

