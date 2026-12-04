import { useEffect, useRef, useState } from 'react';
import type { Member } from '../../lib/useMember';
import { cue } from '../../lib/feedback';
import { clock, DailyShell, shareDaily, useDaily, useTimeUp } from '../common/DailyShell';
import { CrosswordBoard, emptyFill } from './CrosswordBoard';
import { timeText } from './logic';

const GAME = 'dailyCrossword';
const saved = (key: string) => {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null');
    return Array.isArray(v) ? (v as string[]) : null;
  } catch {
    return null;
  }
};

export function DailyCrossword({ member }: { member: Member }) {
  const d = useDaily(GAME, member);
  const play = d.play;
  const pattern = (play?.pattern as string[] | undefined) ?? null;
  const clues = (play?.clues as string[] | undefined) ?? [];
  const key = `fg-xw-${d.day}`;
  const [fill, setFill] = useState<string[] | null>(null);
  const [wrong, setWrong] = useState(false);
  const [shared, setShared] = useState(false);
  const checking = useRef(false);

  useEffect(() => {
    if (pattern && !fill) setFill(saved(key) ?? emptyFill(pattern));
  }, [pattern, fill, key]);

  async function change(f: string[]) {
    setFill(f);
    setWrong(false);
    try {
      localStorage.setItem(key, JSON.stringify(f));
    } catch {
      /* private mode */
    }
    const full = pattern && f.every((row, r) => [...row].every((ch, c) => pattern[r][c] === '#' || ch !== ' '));
    if (!full || checking.current) return;
    checking.current = true;
    d.setBusy(true);
    const res = await d.send('check', { fill: f });
    d.setBusy(false);
    checking.current = false;
    if (res && !res.done) {
      setWrong(true);
      cue('bad');
    } else if (res?.done) cue('good');
  }

  useTimeUp(d, () => d.send('submit', { fill: fill ?? [] }));

  const answer = play?.answer as string[] | undefined;
  const score = (s: { name: string; solved?: boolean; seconds: number; points: number; words?: unknown; total?: unknown }) => (
    <>
      <span className="who">{s.name}</span>
      <span className="g">{s.solved ? '✅' : `${s.words}/${s.total}`}</span>
      <span className="off">{s.solved ? timeText(s.seconds * 1000) : 'words right'}</span>
      <span className="pts">+{s.points}</span>
    </>
  );

  return (
    <DailyShell
      game={GAME}
      back={{ href: '#/games/mini-crossword', label: 'Back' }}
      d={d}
      startLabel="Start the clock"
      score={score}
      intro={
        <>
          <h3>Today's mini crossword</h3>
          <p>
            Everyone in the family gets the same little 5-by-5 crossword today. You have <strong>6 minutes</strong> once you
            start. It checks itself when every square is filled.
          </p>
          <p className="hint">Points: solved in 1 minute = 5, 2 minutes = 4, 4 minutes = 3, later = 2, and 1 for playing.</p>
        </>
      }
    >
      {play && !play.done && pattern && fill ? (
        <section className="tq">
          <div className="lg-status">
            <span className="hint">Daily Crossword</span>
            <span className={d.left < 30 ? 'lg-timer urgent' : 'lg-timer'}>{clock(d.left)}</span>
            <span />
          </div>
          <div className="tq-bar" aria-hidden="true">
            <div style={{ width: `${(d.left / d.seconds) * 100}%` }} className={d.left < 30 ? 'urgent' : ''} />
          </div>
          {wrong && <p className="error center-text">Not quite. Something's off somewhere. Keep going!</p>}
          {d.error && <p className="error center-text">{d.error}</p>}
          <CrosswordBoard pattern={pattern} clues={clues} fill={fill} onChange={change} />
          <button className="link center-text" onClick={() => d.send('submit', { fill })}>Give up and see the answers</button>
        </section>
      ) : play?.done && pattern && answer ? (
        <section>
          <div className="cc-answer">
            <h3>{play.solved ? `Solved in ${timeText((play.seconds ?? 0) * 1000)}! +${play.points}` : `Not solved this time. +${play.points}`}</h3>
          </div>
          <CrosswordBoard pattern={pattern} clues={clues} fill={(play.fill as string[]) ?? emptyFill(pattern)} answer={answer} />
          <div className="card dw-done">
            <button
              className="primary"
              disabled={shared}
              onClick={async () => {
                await shareDaily(member, GAME, d.day, play.solved ? `solved in ${timeText((play.seconds ?? 0) * 1000)} ✅ +${play.points} points` : `didn't finish this one. +${play.points} point`);
                setShared(true);
              }}
            >
              {shared ? 'Shared to chat ✓' : 'Share my result in the chat'}
            </button>
            <p className="hint">Sharing doesn't give away any answers.</p>
          </div>
        </section>
      ) : play?.done ? null : (
        <p className="hint center-text">Loading the puzzle…</p>
      )}
    </DailyShell>
  );
}
