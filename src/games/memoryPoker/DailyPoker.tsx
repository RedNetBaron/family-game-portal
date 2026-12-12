import { useEffect, useRef, useState } from 'react';
import { POKER_LOOK } from '../../../functions/shared/dailies.js';
import type { Member } from '../../lib/useMember';
import { DailyShell, shareDaily, useDaily, useTimeUp } from '../common/DailyShell';
import { PlayingCard } from './Cards';
import { PICKS } from './logic';

const GAME = 'dailyPoker';

export function DailyPoker({ member }: { member: Member }) {
  const d = useDaily(GAME, member);
  const play = d.play;
  const cards = (play?.cards as string[] | undefined) ?? [];
  const community = (play?.community as string[] | undefined) ?? [];
  const [picks, setPicks] = useState<number[]>([]);
  const picksRef = useRef(picks);
  picksRef.current = picks;
  const [sent, setSent] = useState(false);
  const [shared, setShared] = useState(false);

  async function finish() {
    if (sent) return;
    setSent(true);
    const r = await d.send('submit', { picks: picksRef.current });
    if (!r) setSent(false);
  }
  const timeUp = useTimeUp(d, finish);
  useEffect(() => {
    if (play?.done) timeUp.current = true;
  }, [play?.done, timeUp]);

  function toggle(i: number) {
    if (sent) return;
    setPicks((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : cur.length < PICKS ? [...cur, i] : cur));
  }

  const lookLeft = d.startedAt !== null ? Math.max(0, POKER_LOOK - (d.now - d.startedAt) / 1000) : POKER_LOOK;
  const myPicks = (play?.picks as number[] | undefined) ?? [];
  const bestPicks = (play?.bestPicks as number[] | undefined) ?? [];

  return (
    <DailyShell
      game={GAME}
      back={{ href: '#/games/memory-poker', label: 'Poker' }}
      d={d}
      startLabel="Deal the cards"
      score={(s) => (
        <>
          <span className="who">{s.name}</span>
          <span className="g">{s.points === 5 ? '🎯' : ''}</span>
          <span className="off">{String(s.hand ?? '')}</span>
          <span className="pts">+{s.points}</span>
        </>
      )}
      intro={
        <>
          <h3>Today's 16 cards</h3>
          <p>
            Everyone in the family gets the same 16 cards today. Memorize them for <strong>30 seconds</strong>. Then they flip
            face down, 3 community cards show up, and you have <strong>30 seconds</strong> to pick 2 cards that make the best
            poker hand.
          </p>
          <p className="hint">
            Points: the best hand possible = 5, the same kind of hand (say, any flush) = 4, one kind lower = 3, a pair or
            better = 2, and 1 for playing.
          </p>
        </>
      }
    >
      {play && !play.done ? (
        lookLeft > 0 ? (
          <section>
            <div className="lg-status">
              <span className="lg-score">👀 Memorize the cards</span>
              <span className={`lg-timer ${lookLeft < 5 ? 'urgent' : ''}`}>{Math.ceil(lookLeft)}s</span>
            </div>
            <div className="tq-bar" aria-hidden="true"><div style={{ width: `${(lookLeft / POKER_LOOK) * 100}%` }} /></div>
            <div className="mp-grid">{cards.map((c, i) => <PlayingCard key={i} card={c} />)}</div>
            <p className="hint mp-center">The cards flip face down when time runs out. The 3 community cards are a surprise.</p>
          </section>
        ) : (
          <div className="mp-pick">
            <div className="lg-status">
              <span className="lg-score">🃏 Pick {PICKS} cards</span>
              <span className={`lg-timer ${d.left < 10 ? 'urgent' : ''}`}>{Math.ceil(d.left)}s</span>
            </div>
            <p className="mp-label">Community cards</p>
            <div className="mp-comm mp-deal">{community.map((c) => <PlayingCard key={c} card={c} />)}</div>
            <div className="mp-grid">
              {cards.map((c, i) => {
                const at = picks.indexOf(i);
                return (
                  <PlayingCard key={i} card={c} down className={at >= 0 ? 'sel' : ''} tick={at >= 0 ? at + 1 : undefined} onClick={() => toggle(i)} label={`Card ${i + 1}${at >= 0 ? ', picked' : ''}`} />
                );
              })}
            </div>
            <div className="done-row">
              <span className="cnt">{picks.length} of {PICKS}</span>
              <button className="primary" disabled={picks.length !== PICKS || sent} onClick={finish}>{sent ? 'Checking…' : 'Done'}</button>
            </div>
            {d.error && <p className="error center-text">{d.error}</p>}
          </div>
        )
      ) : play?.done ? (
        <section>
          <div className="cc-answer">
            <h3>{String(play.hand)}. +{play.points}</h3>
          </div>
          <p className="cc-sub">{play.points === 5 ? 'The best hand on the table! 🎯' : `Best possible: ${String(play.best)}`}</p>
          <p className="mp-label">Community cards</p>
          <div className="mp-comm">{community.map((c) => <PlayingCard key={c} card={c} />)}</div>
          <div className="mp-grid">
            {cards.map((c, i) => (
              <PlayingCard
                key={i}
                card={c}
                className={myPicks.includes(i) ? 'mine' : bestPicks.includes(i) ? 'best' : 'dim'}
                tick={myPicks.includes(i) ? myPicks.indexOf(i) + 1 : undefined}
              />
            ))}
          </div>
          <p className="hint mp-center">Gold outlines are your 2 cards.{(play.points ?? 0) < 5 ? ' Orange dashed outlines are the cards for the best hand.' : ''}</p>
          <div className="card dw-done">
            <button
              className="primary"
              disabled={shared}
              onClick={async () => {
                await shareDaily(member, GAME, d.day, play.points === 5 ? `found the best hand 🃏🎯 +${play.points} points` : `🃏 +${play.points} points`);
                setShared(true);
              }}
            >
              {shared ? 'Shared to chat ✓' : 'Share my result in the chat'}
            </button>
            <p className="hint">Sharing doesn't show the cards.</p>
          </div>
        </section>
      ) : null}
    </DailyShell>
  );
}
