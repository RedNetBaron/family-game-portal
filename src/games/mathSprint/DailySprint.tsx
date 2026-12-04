import { useCallback, useState } from 'react';
import { SPRINT_SECONDS } from '../../../functions/shared/dailies.js';
import type { Member } from '../../lib/useMember';
import { DailyShell, shareDaily, useDaily } from '../common/DailyShell';
import { SprintRunner } from './SprintRunner';

const GAME = 'dailySprint';

export function DailySprint({ member }: { member: Member }) {
  const d = useDaily(GAME, member);
  const play = d.play;
  const problems = (play?.problems as string[] | undefined) ?? [];
  const [shared, setShared] = useState(false);
  const [sent, setSent] = useState(false);

  const onFinish = useCallback(
    (answers: string[]) => {
      if (sent) return;
      setSent(true);
      d.send('submit', { answers }).then((r) => !r && setSent(false));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sent, d.day],
  );

  const skipped = Number(play?.skipped ?? 0);
  const right = Number(play?.right ?? 0);

  return (
    <DailyShell
      game={GAME}
      back={{ href: '#/games/math-sprint', label: 'Sprint' }}
      d={d}
      startLabel="Go!"
      score={(s) => (
        <>
          <span className="who">{s.name}</span>
          <span className="g">{String(s.right ?? 0)}</span>
          <span className="off">right</span>
          <span className="pts">+{s.points}</span>
        </>
      )}
      intro={
        <>
          <h3>Today's sprint</h3>
          <p>
            Everyone in the family gets the same math problems today (two-digit adding and subtracting, times tables to 12).
            Answer as many as you can in <strong>60 seconds</strong>. Skipping costs nothing.
          </p>
          <p className="hint">Points: 20 or more right = 5, 15 = 4, 10 = 3, 5 = 2, and 1 for playing.</p>
        </>
      }
    >
      {play && !play.done && d.deadline !== null ? (
        sent ? (
          <p className="hint center-text">Adding up your score…</p>
        ) : (
          <SprintRunner problems={problems} seconds={SPRINT_SECONDS} deadline={d.deadline} initial={[]} onProgress={() => undefined} onFinish={onFinish} />
        )
      ) : play?.done ? (
        <section>
          <div className="cc-answer">
            <h3>{right} right in a minute! +{play.points}</h3>
            {skipped > 0 && <span className="hint">{skipped} skipped</span>}
          </div>
          <div className="card dw-done">
            <button
              className="primary"
              disabled={shared}
              onClick={async () => {
                await shareDaily(member, GAME, d.day, `${right} right in 60 seconds ⚡ +${play.points} points`);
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
