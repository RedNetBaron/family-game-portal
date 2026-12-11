import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { deleteField, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Member } from '../lib/useMember';
import { useChampions } from './Scores';
import { EVERYONE, findMentions, insertMention, mentionQuery, splitMentions, suggestions, type Person } from '../lib/mentions';

/** Posts from the app itself (What's new, monthly champion) use this uid. */
const ANNOUNCER_UID = 'family-games';

type Message = {
  id: string;
  uid: string;
  name: string;
  text: string;
  gameId?: string;
  mentions?: string[];
  reactions?: Record<string, string>;
  replyTo?: ReplyTo;
  createdAt: Timestamp | null;
};

/** A copy of the post being answered, kept on the reply so it still reads if the original is deleted. */
type ReplyTo = { id: string; uid: string; name: string; text: string };

const SNIPPET = 140;

/** One-line text for a post, as shown in a reply's quote. Game posts read the way their bubble does. */
function snippet(m: Message): string {
  const body = m.gameId ? `🎲 ${m.name} ${m.text}` : m.text;
  const flat = body.replace(/\s+/g, ' ').trim();
  return flat.length > SNIPPET ? flat.slice(0, SNIPPET - 1) + '…' : flat;
}

/** When this device last saw the newest chat post (ms), so Chat can open at the first post you haven't read. */
const READ_KEY = 'fg-chat-read';

function readMark(): number {
  try {
    return Number(localStorage.getItem(READ_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveReadMark(ms: number) {
  try {
    if (ms > readMark()) localStorage.setItem(READ_KEY, String(ms));
  } catch {
    /* ignore */
  }
}

/** Within this many pixels of the end counts as "at the newest post". */
const NEAR_BOTTOM = 80;

function timeLabel(ts: Timestamp | null): string {
  if (!ts) return 'sending…';
  const d = ts.toDate();
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) +
        ' ' +
        d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function Chat({ member }: { member: Member }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const champ = useChampions()[0];
  const input = useRef<HTMLInputElement>(null);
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

  const [picker, setPicker] = useState<string | null>(null);
  const [replying, setReplying] = useState<Message | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  function startReply(m: Message) {
    setPicker(null);
    setReplying(m);
    input.current?.focus();
  }

  /** Tapping a quote scrolls to the original post and briefly highlights it. */
  function jumpTo(id: string) {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setFlash(id);
    window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 1600);
  }

  function react(m: Message, emoji: string) {
    setPicker(null);
    const current = m.reactions?.[member.uid];
    updateDoc(doc(db, 'messages', m.id), {
      [`reactions.${member.uid}`]: current === emoji ? deleteField() : emoji,
    }).catch(() => setError("Couldn't add your reaction. Try again."));
  }

  const q = mentionQuery(text);
  const picks = q === null ? [] : suggestions(people, q, member.uid);

  function pick(name: string) {
    setText((t) => insertMention(t, name));
    input.current?.focus();
  }

  useEffect(() => {
    const q = query(collection(db, 'messages'), orderBy('createdAt'), limitToLast(200));
    return onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data({ serverTimestamps: 'estimate' }) as Omit<Message, 'id'>),
          })),
        );
        // A first answer from the phone's cache can be missing the newest posts, so wait for the
        // server before placing the list (or give up waiting after a moment, when offline).
        if (!snap.metadata.fromCache) setLoaded(true);
      },
      () => setError("Couldn't load the chat. Check your connection."),
    );
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setLoaded(true), 2500);
    return () => window.clearTimeout(t);
  }, []);

  // Opening Chat: jump (no animation) to the first post you haven't read, or to the newest post.
  // After that, new posts scroll into view only if you're already at the bottom or you sent them.
  const list = useRef<HTMLOListElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [unreadFrom, setUnreadFrom] = useState<string | null>(null);
  const pinned = useRef(true);
  const lastNewest = useRef<string | null>(null);

  function atBottom(el: HTMLElement) {
    return el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM;
  }

  function markRead() {
    const last = messages[messages.length - 1];
    const ms = last?.createdAt?.toMillis();
    if (ms) saveReadMark(ms);
  }

  useLayoutEffect(() => {
    const el = list.current;
    if (!el || !loaded) return;
    // The list holds the last 200 posts, so watch the newest post rather than the count.
    const newest = messages[messages.length - 1];
    const first = lastNewest.current === null;
    const changed = newest?.id !== lastNewest.current;
    lastNewest.current = newest?.id ?? '';
    if (first) {
      const mark = readMark();
      const firstUnread = mark
        ? messages.find((m) => m.uid !== member.uid && (m.createdAt?.toMillis() ?? 0) > mark)
        : undefined;
      if (firstUnread) {
        setUnreadFrom(firstUnread.id); // the effect below scrolls to the divider once it's drawn
      } else {
        el.scrollTop = el.scrollHeight;
        pinned.current = true;
        markRead();
      }
      return;
    }
    if (!changed) return;
    if (pinned.current || newest?.uid === member.uid) {
      el.scrollTop = el.scrollHeight;
      pinned.current = true;
      markRead();
    }
  }, [messages, loaded]);

  useLayoutEffect(() => {
    const el = list.current;
    const divider = el?.querySelector<HTMLElement>('.unread-divider');
    if (!el || !divider) return;
    // Put the divider near the top, just below the top edge.
    el.scrollTop += divider.getBoundingClientRect().top - el.getBoundingClientRect().top - 8;
    pinned.current = atBottom(el);
    if (pinned.current) markRead();
  }, [unreadFrom]);

  // Keep the newest post in view when the list changes size (keyboard opens, banners come and go).
  useEffect(() => {
    const el = list.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (pinned.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  function onScroll() {
    const el = list.current;
    if (!el) return;
    pinned.current = atBottom(el);
    if (pinned.current) markRead();
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    const target = replying;
    setText('');
    setReplying(null);
    try {
      const mentions = findMentions(body, people).filter((u) => u !== member.uid);
      const replyTo: ReplyTo | null = target
        ? { id: target.id, uid: target.uid, name: target.name, text: snippet(target) }
        : null;
      await addDoc(collection(db, 'messages'), {
        uid: member.uid,
        name: member.name,
        text: body.slice(0, 1000),
        ...(mentions.length ? { mentions } : {}),
        ...(replyTo ? { replyTo } : {}),
        createdAt: serverTimestamp(),
      });
      setError('');
    } catch {
      setText(body);
      setReplying(target);
      setError("Your message didn't send. Try again.");
    }
  }

  return (
    <section className="chat">
      <ol className="messages" ref={list} onScroll={onScroll} style={loaded ? undefined : { visibility: 'hidden' }}>
        {messages.length === 0 && <li className="empty">No messages yet. Say hi!</li>}
        {messages.map((m) => {
          const mine = m.uid === member.uid;
          const announce = m.uid === ANNOUNCER_UID;
          const tagged = !mine && !!m.mentions && (m.mentions.includes(member.uid) || m.mentions.includes(EVERYONE));
          return (
            <Fragment key={m.id}>
            {unreadFrom === m.id && (
              <li className="unread-divider" role="separator">
                <span>New messages</span>
              </li>
            )}
            <li
              id={`msg-${m.id}`}
              className={`msg${mine ? ' mine' : ''}${tagged ? ' tagged' : ''}${announce ? ' announce' : ''}${flash === m.id ? ' flash' : ''}`}
            >
              {!mine && <span className="who">{announce && <img src="/logo-badge.png" alt="" className="who-badge" />}{m.name}{champ?.uid === m.uid ? ' 🏆' : ''}</span>}
              {m.replyTo && (
                <button
                  type="button"
                  className="reply-quote"
                  onClick={() => jumpTo(m.replyTo!.id)}
                  aria-label={`Replying to ${m.replyTo.name}. Show the original post.`}
                >
                  <span className="reply-who">↩ {m.replyTo.uid === member.uid ? 'You' : m.replyTo.name}</span>
                  <span className="reply-text">{m.replyTo.text}</span>
                </button>
              )}
              {m.gameId ? (
                <span
                  className="bubble game-bubble"
                  role="button"
                  tabIndex={0}
                  aria-label="React or reply to this post"
                  onClick={() => setPicker(picker === m.id ? null : m.id)}
                >
                  🎲 {mine ? 'You' : m.name} {m.text}
                  <a className="primary small" href={`#/game/${m.gameId}`} onClick={(e) => e.stopPropagation()}>Open game</a>
                </span>
              ) : (
                <span
                  className="bubble"
                  role="button"
                  tabIndex={0}
                  aria-label="React or reply to this message"
                  onClick={() => setPicker(picker === m.id ? null : m.id)}
                >
                  {splitMentions(m.text, people).map((part, i) =>
                    part.uid ? (
                      <span key={i} className={part.uid === member.uid || part.uid === EVERYONE ? 'mention me' : 'mention'}>
                        {part.text}
                      </span>
                    ) : (
                      part.text
                    ),
                  )}
                </span>
              )}
              {picker === m.id && (
                <span
                  className="react-bar"
                  role="toolbar"
                  aria-label="React or reply"
                  ref={(el) => el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })}
                >
                  {REACTIONS.map((e) => (
                    <button key={e} className={m.reactions?.[member.uid] === e ? 'on' : ''} onClick={() => react(m, e)} aria-label={`React ${e}`}>
                      {e}
                    </button>
                  ))}
                  <button className="reply-btn" onClick={() => startReply(m)} aria-label="Reply">
                    ↩ Reply
                  </button>
                </span>
              )}
              {m.reactions && Object.keys(m.reactions).length > 0 && (
                <span className="reactions">
                  {summarize(m.reactions, people).map((r) => (
                    <button
                      key={r.emoji}
                      className={r.mine(member.uid) ? 'chip-react on' : 'chip-react'}
                      onClick={() => react(m, r.emoji)}
                      title={r.names.join(', ')}
                    >
                      {r.emoji} {r.count}
                    </button>
                  ))}
                </span>
              )}
              <span className="meta">
                {timeLabel(m.createdAt)}
                {mine && (
                  <button
                    className="link small"
                    onClick={() => deleteDoc(doc(db, 'messages', m.id))}
                    aria-label="Delete message"
                  >
                    Delete
                  </button>
                )}
              </span>
            </li>
            </Fragment>
          );
        })}
      </ol>
      {error && <p className="error" role="alert">{error}</p>}
      {picks.length > 0 && (
        <ul className="mention-picks" role="listbox" aria-label="Tag someone">
          {picks.map((p) => (
            <li key={p.uid}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p.name)}>
                @{p.name}
                {p.uid === EVERYONE && <small className="hint"> notify the whole family</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {replying && (
        <div className="reply-bar">
          <button type="button" className="reply-bar-quote" onClick={() => jumpTo(replying.id)}>
            <span className="reply-who">Replying to {replying.uid === member.uid ? 'yourself' : replying.name}</span>
            <span className="reply-text">{snippet(replying)}</span>
          </button>
          <button type="button" className="reply-cancel" onClick={() => setReplying(null)} aria-label="Cancel reply">
            ✕
          </button>
        </div>
      )}
      <form className="composer" onSubmit={send}>
        <input
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={replying ? `Reply to ${replying.name}` : 'Message (type @ to tag)'}
          maxLength={1000}
          enterKeyHint="send"
        />
        <button className="primary" disabled={!text.trim()}>Send</button>
      </form>
    </section>
  );
}

const REACTIONS = ['❤️', '😂', '👍', '😮', '😢', '🎉'];

function summarize(reactions: Record<string, string>, people: Person[]) {
  const by = new Map<string, string[]>();
  for (const [uid, emoji] of Object.entries(reactions)) {
    if (!by.has(emoji)) by.set(emoji, []);
    by.get(emoji)!.push(uid);
  }
  return REACTIONS.filter((e) => by.has(e)).map((emoji) => {
    const uids = by.get(emoji)!;
    return {
      emoji,
      count: uids.length,
      names: uids.map((u) => people.find((p) => p.uid === u)?.name ?? 'Someone'),
      mine: (me: string) => uids.includes(me),
    };
  });
}
