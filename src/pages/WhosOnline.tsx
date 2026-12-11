import { useEffect, useState } from 'react';
import { cue } from '../lib/feedback';
import {
  isOnline,
  myOpenLobby,
  sendInvite,
  sortPeople,
  usePeople,
  usePresence,
  usePresenceHeartbeat,
  useMyPing,
} from '../lib/presence';
import type { Member } from '../lib/useMember';
import { useNow } from '../lib/useNow';
import { GAME_NAMES } from '../lib/useWaiting';

/** Header button with a count of who else is online, plus the sheet it opens. */
export function WhosOnlineButton({ member }: { member: Member }) {
  usePresenceHeartbeat(member.uid);
  const presence = usePresence();
  const now = useNow(30_000);
  const [open, setOpen] = useState(false);
  const others = Object.entries(presence).filter(([uid, p]) => uid !== member.uid && isOnline(p, now)).length;
  return (
    <>
      <button
        className="icon-btn online-btn"
        onClick={() => setOpen(true)}
        aria-label={others ? `Who's online: ${others} online now` : "Who's online"}
      >
        <img src="/icons/online.png" alt="" width="36" height="36" />
        {others > 0 && <span className="online-count">{others}</span>}
      </button>
      {open && <WhosOnlineSheet member={member} onClose={() => setOpen(false)} />}
      <InviteBanner uid={member.uid} />
    </>
  );
}

function WhosOnlineSheet({ member, onClose }: { member: Member; onClose: () => void }) {
  const people = usePeople();
  const presence = usePresence();
  const now = useNow(30_000);
  const list = sortPeople(people, presence, now);
  const [lobby, setLobby] = useState<{ id: string; type: string } | null>(null);
  const [invited, setInvited] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    myOpenLobby(member.uid).then(setLobby, () => undefined);
  }, [member.uid]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function invite(uid: string) {
    setError('');
    setInvited((m) => ({ ...m, [uid]: true }));
    try {
      await sendInvite(member, uid, lobby);
      cue('tap');
    } catch {
      setInvited((m) => ({ ...m, [uid]: false }));
      setError('That invite didn’t go through. Wait a few seconds and try again.');
    }
  }

  const onlineCount = list.filter((p) => p.online && p.uid !== member.uid).length;
  const lobbyName = lobby ? GAME_NAMES[lobby.type] ?? 'your game' : '';

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet card who-online" role="dialog" aria-modal="true" aria-label="Who's online" onClick={(e) => e.stopPropagation()}>
        <button className="sheet-close link" onClick={onClose} aria-label="Close">✕</button>
        <h3 className="with-icon">
          <img src="/icons/online.png" alt="" width="40" height="40" />
          Who's online
        </h3>
        <p className="hint">
          {onlineCount === 0 ? 'Nobody else is on right now.' : onlineCount === 1 ? '1 other person is on right now.' : `${onlineCount} other people are on right now.`}
        </p>
        <ul className="online-list">
          {list.map((p) => {
            const me = p.uid === member.uid;
            return (
              <li key={p.uid} className={p.online ? 'on' : ''}>
                <span className={`dot ${p.online ? 'on' : ''}`} aria-hidden="true" />
                <span className="who">
                  <strong>{p.name}{me && ' (you)'}</strong>
                  <small>{me ? 'Online now' : p.text}</small>
                </span>
                {p.online && !me && (
                  <button className="pill invite" disabled={invited[p.uid]} onClick={() => invite(p.uid)}>
                    {invited[p.uid] ? 'Invited ✓' : 'Invite'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {error && <p className="error">{error}</p>}
        <p className="hint small">
          {lobby
            ? `Invite takes them straight to your ${lobbyName} lobby.`
            : 'Invite asks them to come play. Start a live game first and the invite takes them straight to it.'}
        </p>
      </div>
    </div>
  );
}

const SEEN_KEY = 'pingSeen';
/** Invites older than this aren't shown. */
const PING_FRESH_MS = 10 * 60_000;

/** A banner when someone invites this member to play. */
function InviteBanner({ uid }: { uid: string }) {
  const ping = useMyPing(uid);
  const now = useNow(30_000);
  const [seen, setSeen] = useState(() => Number(localStorage.getItem(SEEN_KEY)) || 0);
  if (!ping || ping.at == null || ping.at <= seen || now - ping.at > PING_FRESH_MS) return null;
  const done = () => {
    localStorage.setItem(SEEN_KEY, String(ping.at));
    setSeen(ping.at!);
  };
  const game = ping.game ? GAME_NAMES[ping.game] ?? 'a game' : '';
  return (
    <div className="invite-banner card" role="status">
      <span className="invite-text">
        🎮 <strong>{ping.fromName}</strong> {game ? `wants you to join a live ${game}!` : 'wants to play a game with you!'}
      </span>
      <a className="primary" href={ping.link} onClick={done}>
        {game ? 'Join' : 'Let’s play'}
      </a>
      <button className="link" onClick={done} aria-label="Dismiss">Not now</button>
    </div>
  );
}
