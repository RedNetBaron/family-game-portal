import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GRID_SECONDS, GRID_SIZE } from '../../../functions/shared/dailies.js';
import type { Member } from '../../lib/useMember';
import { Loading } from '../../components/Loading';
import { DailyShell, shareDaily, useDaily } from '../common/DailyShell';
import { Board } from './Board';
import { formatDuration, wordPoints } from './logic';
import { loadDictionary, type Dictionary } from './words';

const GAME = 'dailyLetterGrid';
const SHOW = 15;

/** Words found so far, kept on this phone so closing the app mid-round doesn't lose any. */
const saved = (key: string): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null');
    return Array.isArray(v) ? (v as string[]) : [];
  } catch {
    return [];
  }
};

export function DailyLetterGrid({ member }: { member: Member }) {
  const d = useDaily(GAME, member);
  const play = d.play;
  const key = `fg-lg-${d.day}-${member.uid}`;
  const [dict, setDict] = useState<Dictionary | null>(null);
  const [dictError, setDictError] = useState(false);
  const [sending, setSending] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [shared, setShared] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const loadWords = useCallback(() => {
    setDictError(false);
    loadDictionary().then(setDict, () => setDictError(true));
  }, []);
  useEffect(loadWords, [loadWords]);

  // Also saved to the server every few seconds, so they count even if the phone is locked when time runs out.
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(saveTimer.current), []);
  const latest = useRef<string[]>([]);
  const sendRef = useRef(d.send);
  sendRef.current = d.send;
  const onWordsChange = useCallback(
    (words: string[]) => {
      latest.current = words;
      saveTimer.current ??= setTimeout(() => {
        saveTimer.current = undefined;
        sendRef.current('save', { words: latest.current });
      }, 3000);
      try {
        localStorage.setItem(key, JSON.stringify(words));
      } catch {
        /* private mode */
      }
    },
    [key],
  );

  async function submit(words: string[]) {
    clearTimeout(saveTimer.current);
    setSending(words);
    setFailed(false);
    const res = await d.send('submit', { words });
    if (!res) setFailed(true);
  }

  const words = useMemo(
    () => [...((play?.words as string[] | undefined) ?? [])].sort((a, b) => b.length - a.length || a.localeCompare(b)),
    [play?.words],
  );
  const possible = (play?.possible as string[] | undefined) ?? [];
  const missed = possible.filter((w) => !words.includes(w));
  const total = Number(play?.total ?? 0);
  const count = `${words.length} ${words.length === 1 ? 'word' : 'words'}`;

  return (
    <DailyShell
      game={GAME}
      back={{ href: '#/games/letter-grid', label: 'Back' }}
      d={d}
      startLabel="Show me the letters"
      score={(s) => (
        <>
          <span className="who">{s.name}</span>
          <span className="g">{String(s.total)}</span>
          <span className="off">from {String(s.words)} {s.words === 1 ? 'word' : 'words'}</span>
          <span className="pts">+{s.points}</span>
        </>
      )}
      intro={
        <>
          <h3>Today's letters</h3>
          <p>
            Everyone in the family gets the same {GRID_SIZE}×{GRID_SIZE} board today. You have{' '}
            <strong>{formatDuration(GRID_SECONDS)}</strong> and one try to find as many words as you can.
          </p>
          <p className="hint">
            Longer words are worth more, and words other people found still count. Points: words worth 40 or more = 5, 25 = 4,
            15 = 3, 5 = 2, and 1 for playing.
          </p>
        </>
      }
    >
      {play && !play.done && d.deadline !== null ? (
        sending ? (
          failed ? (
            <div className="card lg-lobby">
              <p className="error">{d.error || "Couldn't send your words."}</p>
              <button className="primary" onClick={() => submit(sending)}>Try again</button>
            </div>
          ) : (
            <p className="hint center-text">Adding up your score…</p>
          )
        ) : dict ? (
          <Board
            grid={play.grid as string[]}
            deadline={d.deadline}
            dict={dict}
            initialWords={saved(key)}
            onWordsChange={onWordsChange}
            onFinish={submit}
          />
        ) : dictError ? (
          <div className="card lg-lobby">
            <p className="error">Couldn't load the word list. Check your connection.</p>
            <button className="primary" onClick={loadWords}>Try again</button>
          </div>
        ) : (
          <Loading text="Loading words" />
        )
      ) : play?.done ? (
        <section className="lg-results">
          <div className="cc-answer">
            <h3>{count} worth {total}! +{play.points}</h3>
          </div>
          {words.length > 0 && (
            <div className="card lg-words">
              <h3>Your words</h3>
              <ul>{words.map((w) => <li key={w}>{w} <small>+{wordPoints(w)}</small></li>)}</ul>
            </div>
          )}
          <div className="card lg-words">
            <h3>Words you missed</h3>
            <p className="hint">{possible.length} words were possible on this board.</p>
            <ul>{(showAll ? missed : missed.slice(0, SHOW)).map((w) => <li key={w}>{w} <small>+{wordPoints(w)}</small></li>)}</ul>
            {missed.length > SHOW && (
              <button className="link" onClick={() => setShowAll(!showAll)}>
                {showAll ? 'Show fewer' : `Show all ${missed.length}`}
              </button>
            )}
          </div>
          <div className="card dw-done">
            <button
              className="primary"
              disabled={shared}
              onClick={async () => {
                await shareDaily(member, GAME, d.day, `${count} worth ${total} 🔤 +${play.points} points`);
                setShared(true);
              }}
            >
              {shared ? 'Shared to chat ✓' : 'Share my result in the chat'}
            </button>
          </div>
        </section>
      ) : null}
    </DailyShell>
  );
}
