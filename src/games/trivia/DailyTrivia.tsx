import { useEffect, useRef, useState } from 'react';
import { TRIVIA_COUNT, TRIVIA_PER_QUESTION, TRIVIA_REVEAL } from '../../../functions/shared/dailies.js';
import type { Member } from '../../lib/useMember';
import { cue } from '../../lib/feedback';
import { DailyShell, shareDaily, useDaily, useTimeUp } from '../common/DailyShell';

const GAME = 'dailyTrivia';
type Q = { category: string; question: string; choices: string[] };

export function DailyTrivia({ member }: { member: Member }) {
  const d = useDaily(GAME, member);
  const play = d.play;
  const questions = (play?.questions as Q[] | undefined) ?? [];
  const serverPicks = (play?.picks as number[] | undefined) ?? [];
  // Your picks so far (the server tells you the right answer after each one).
  const [picks, setPicks] = useState<number[] | null>(null);
  const [got, setGot] = useState(0);
  const [shownAt, setShownAt] = useState(Date.now());
  const [reveal, setReveal] = useState<{ i: number; pick: number; right: number } | null>(null);
  const [shared, setShared] = useState(false);
  const sending = useRef(false);

  useEffect(() => {
    if (play && !play.done && picks === null) {
      setPicks(serverPicks);
      setShownAt(Date.now());
    }
  }, [play, picks, serverPicks]);

  const index = (picks ?? serverPicks).length;
  const qLeft = Math.max(0, TRIVIA_PER_QUESTION - (d.now - shownAt) / 1000);

  async function choose(choice: number) {
    if (!play || play.done || sending.current || reveal || index >= TRIVIA_COUNT) return;
    sending.current = true;
    const res = await d.send('answer', { i: index, choice });
    sending.current = false;
    if (!res || typeof res.right !== 'number') return;
    const right = res.right as number;
    cue(choice === right ? 'good' : choice < 0 ? 'timeUp' : 'bad');
    if (choice === right) setGot((g) => g + 1);
    setReveal({ i: index, pick: choice, right });
    setTimeout(() => {
      setReveal(null);
      setPicks((p) => [...(p ?? serverPicks), choice]);
      setShownAt(Date.now());
    }, TRIVIA_REVEAL * 1000);
  }

  // Out of time on this question counts as a miss.
  useEffect(() => {
    if (play && !play.done && picks && !reveal && index < TRIVIA_COUNT && qLeft <= 0) choose(-1);
  });
  useTimeUp(d, () => d.send('submit'));

  const answers = (play?.answers as number[] | undefined) ?? [];
  const right = Number(play?.right ?? 0);

  return (
    <DailyShell
      game={GAME}
      back={{ href: '#/games/trivia', label: 'Trivia' }}
      d={d}
      startLabel="Start the quiz"
      score={(s) => (
        <>
          <span className="who">{s.name}</span>
          <span className="g">{String(s.right ?? 0)}/{TRIVIA_COUNT}</span>
          <span className="off">{s.right === TRIVIA_COUNT ? '🎯 perfect' : 'right'}</span>
          <span className="pts">+{s.points}</span>
        </>
      )}
      intro={
        <>
          <h3>Today's 5 questions</h3>
          <p>
            Everyone in the family gets the same 5 trivia questions today. You have <strong>20 seconds</strong> for each one,
            and you'll see right away if you got it.
          </p>
          <p className="hint">Points: 1 for each right answer, so 5 for a perfect quiz. Everyone who plays gets at least 1.</p>
        </>
      }
    >
      {reveal || (play && !play.done && picks) ? (
        index < TRIVIA_COUNT || reveal ? (
          <Question
            q={questions[reveal ? reveal.i : index]}
            n={(reveal ? reveal.i : index) + 1}
            left={reveal ? 0 : qLeft}
            reveal={reveal}
            score={got}
            onPick={choose}
          />
        ) : (
          <p className="hint center-text">Adding up your score…</p>
        )
      ) : play?.done ? (
        <section>
          <div className="cc-answer">
            <h3>{right} of {TRIVIA_COUNT} right! +{play.points}</h3>
          </div>
          {questions.map((q, i) => (
            <div key={i} className="card tq-review-q">
              <p className="hint">{q.category}</p>
              <p><strong>{q.question}</strong></p>
              <p>
                {serverPicks[i] === answers[i] ? '✅ ' : '❌ '}
                {q.choices[answers[i]]}
                {serverPicks[i] !== answers[i] && <span className="hint"> (you said {serverPicks[i] >= 0 ? q.choices[serverPicks[i]] : 'nothing'})</span>}
              </p>
            </div>
          ))}
          <div className="card dw-done">
            <button
              className="primary"
              disabled={shared}
              onClick={async () => {
                await shareDaily(member, GAME, d.day, `${right}/${TRIVIA_COUNT} ${serverPicks.map((p, i) => (p === answers[i] ? '🟧' : '⬛')).join('')} +${play.points} points`);
                setShared(true);
              }}
            >
              {shared ? 'Shared to chat ✓' : 'Share my result in the chat'}
            </button>
            <p className="hint">Sharing doesn't give away the answers.</p>
          </div>
        </section>
      ) : null}
    </DailyShell>
  );
}

function Question({ q, n, left, reveal, score, onPick }: {
  q: Q;
  n: number;
  left: number;
  reveal: { pick: number; right: number } | null;
  score: number;
  onPick: (choice: number) => void;
}) {
  return (
    <section className="tq">
      <div className="lg-status">
        <span className="hint">Question {n} of {TRIVIA_COUNT}</span>
        <span className={left < 5 && !reveal ? 'lg-timer urgent' : 'lg-timer'}>{reveal ? '' : `${Math.ceil(left)}s`}</span>
        <span className="tq-score">{score} right</span>
      </div>
      <div className="tq-bar" aria-hidden="true">
        <div style={{ width: `${(left / TRIVIA_PER_QUESTION) * 100}%` }} className={left < 5 ? 'urgent' : ''} />
      </div>
      <p className="hint">{q.category}</p>
      <h3 className="tq-question">{q.question}</h3>
      <div className="tq-choices">
        {q.choices.map((c, i) => {
          const cls = reveal ? (i === reveal.right ? 'right' : i === reveal.pick ? 'wrong' : 'dim') : '';
          return (
            <button key={i} className={`tq-choice ${cls}`} disabled={!!reveal} onClick={() => onPick(i)}>
              {c}
            </button>
          );
        })}
      </div>
      {reveal && <p className="center-text">{reveal.pick === reveal.right ? 'Right! 🎉' : reveal.pick < 0 ? "Time's up." : 'Not this time.'}</p>}
    </section>
  );
}
