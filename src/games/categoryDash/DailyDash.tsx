import { useCallback, useState } from 'react';
import { DASH_COUNT } from '../../../functions/shared/dailies.js';
import type { Member } from '../../lib/useMember';
import { DailyShell, shareDaily, useDaily } from '../common/DailyShell';
import { AnswerSheet } from './AnswerSheet';

const GAME = 'dailyDash';

export function DailyDash({ member }: { member: Member }) {
  const d = useDaily(GAME, member);
  const play = d.play;
  const letter = String(play?.letter ?? '');
  const categories = (play?.categories as string[] | undefined) ?? [];
  const [sent, setSent] = useState(false);
  const [shared, setShared] = useState(false);

  const onFinish = useCallback(
    (answers: string[]) => {
      if (sent) return;
      setSent(true);
      d.send('submit', { answers }).then((r) => !r && setSent(false));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sent, d.day],
  );

  const answers = (play?.answers as string[] | undefined) ?? [];
  const marks = (play?.marks as boolean[] | undefined) ?? [];
  const got = marks.filter(Boolean).length;

  return (
    <DailyShell
      game={GAME}
      back={{ href: '#/games/category-dash', label: 'Dash' }}
      d={d}
      startLabel="Show me the letter"
      score={(s) => {
        const a = (s.answers as string[] | undefined) ?? [];
        const m = (s.marks as boolean[] | undefined) ?? [];
        return (
          <>
            <span className="who">
              {s.name}
              <div className="dash-family">{a.map((x, i) => (x ? <span key={i} className={m[i] ? "" : "ans no"}>{i ? ' · ' : ''}{x}</span> : null))}</div>
            </span>
            <span className="g">{m.filter(Boolean).length}/{DASH_COUNT}</span>
            <span className="off" />
            <span className="pts">+{s.points}</span>
          </>
        );
      }}
      intro={
        <>
          <h3>Today's letter</h3>
          <p>
            Everyone in the family gets the same letter and the same 5 categories today. You have <strong>2 minutes</strong> to
            fill in an answer for each one that starts with the letter.
          </p>
          <p className="hint">
            Points: 1 for each answer that starts with the letter, so 5 for all of them. Everyone sees everyone's answers
            afterward, so keep it honest!
          </p>
        </>
      }
    >
      {play && !play.done && d.deadline !== null ? (
        sent ? (
          <p className="hint center-text">Adding up your score…</p>
        ) : (
          <AnswerSheet
            letter={letter}
            categories={categories}
            deadline={d.deadline}
            initial={[]}
            onChange={() => undefined}
            onFinish={onFinish}
            hint={`Every answer must start with ${letter}. Each one that does scores a point.`}
          />
        )
      ) : play?.done ? (
        <section>
          <div className="cc-answer">
            <h3>{got} of {DASH_COUNT} for {letter}! +{play.points}</h3>
          </div>
          <div className="card">
            <ul className="dash-answers">
              {categories.map((c, i) => (
                <li key={i}>
                  <span>
                    <span className="cat">{c}</span>
                    <br />
                    <span className={marks[i] ? 'ans' : 'ans no'}>{answers[i] || '(blank)'}</span>
                  </span>
                  <span>{marks[i] ? '✅' : '❌'}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="card dw-done">
            <button
              className="primary"
              disabled={shared}
              onClick={async () => {
                await shareDaily(member, GAME, d.day, `${got}/${DASH_COUNT} for the letter ${letter} 🏃 +${play.points} points`);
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
