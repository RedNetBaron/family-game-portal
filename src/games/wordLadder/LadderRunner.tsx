import { useEffect, useMemo, useRef, useState } from 'react';
import { encodeRound, REVEAL_SECONDS, shortestLadder, type Ladder, type WordLists } from '../../../functions/shared/ladder.js';
import { ladderText, LadderBoard } from './LadderBoard';
import { roundResult } from './logic';
import { useTimeCues } from '../../lib/feedback';
import { Loading } from '../../components/Loading';

type Props = {
  lists: WordLists;
  puzzles: Ladder[];
  perRound: number;
  /** Hard stop for the whole game (ms). */
  deadline: number;
  initial: string[];
  onRound: (rounds: string[]) => void;
  onFinish: (rounds: string[]) => void;
};

export function LadderRunner({ lists, puzzles, perRound, deadline, initial, onRound, onFinish }: Props) {
  const [rounds, setRounds] = useState<string[]>(initial.slice(0, puzzles.length));
  const [index, setIndex] = useState(Math.min(initial.length, puzzles.length));
  const [roundStart, setRoundStart] = useState(Date.now());
  const [revealing, setRevealing] = useState(false);
  const [now, setNow] = useState(Date.now());
  const roundsRef = useRef(rounds);
  const wordsRef = useRef<string[]>([]);
  const finished = useRef(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);

  function finish(final: string[]) {
    if (finished.current) return;
    finished.current = true;
    onFinish(final);
  }

  function lock(solvedMs: number | null) {
    if (revealing || finished.current || index >= puzzles.length || roundsRef.current.length > index) return;
    const next = [...roundsRef.current, encodeRound(wordsRef.current, solvedMs)];
    roundsRef.current = next;
    setRounds(next);
    setRevealing(true);
    onRound(next);
    setTimeout(() => {
      setRevealing(false);
      wordsRef.current = [];
      if (next.length >= puzzles.length) finish(next);
      else {
        setIndex(next.length);
        setRoundStart(Date.now());
      }
    }, REVEAL_SECONDS * 1000);
  }

  const left = Math.max(0, perRound - (now - roundStart) / 1000);
  useTimeCues(left, !revealing && index < puzzles.length);

  useEffect(() => {
    if (!revealing && left <= 0 && index < puzzles.length) lock(null);
  });
  useEffect(() => {
    if (now > deadline) finish(roundsRef.current);
  });
  useEffect(() => {
    if (index >= puzzles.length) finish(roundsRef.current);
  }, [index, puzzles.length]);

  const p = puzzles[Math.min(index, puzzles.length - 1)];
  const oneWay = useMemo(() => (revealing ? shortestLadder(lists, p.start, p.end) : null), [revealing, p, lists]);

  if (index >= puzzles.length) return <Loading text="Turning in your ladders" />;

  const score = rounds.reduce((s, r, i) => s + roundResult(lists, puzzles[i], r, perRound).points, 0);
  const mine = revealing ? roundResult(lists, p, rounds[index], perRound) : null;

  return (
    <section className="tq wl">
      <div className="tq-top">
        <span className="hint">
          Round {index + 1} of {puzzles.length}
        </span>
        <span className="lg-timer">{revealing ? '' : `${Math.ceil(left)}s`}</span>
        <span className="tq-score">{score} pts</span>
      </div>
      <div className="tq-bar" aria-hidden="true">
        <div style={{ width: `${(revealing ? 0 : left / perRound) * 100}%` }} className={left < 10 ? 'urgent' : ''} />
      </div>
      {revealing && mine ? (
        <div className="card nt-reveal">
          <h3 className={mine.solved ? 'good' : ''}>
            {mine.solved
              ? `${mine.steps <= p.par ? 'Perfect! ' : ''}${mine.steps} ${mine.steps === 1 ? 'step' : 'steps'} · +${mine.points}`
              : `Time's up · +0`}
          </h3>
          {mine.solved && <p className="hint">{ladderText([p.start, ...mine.words])}</p>}
          {oneWay && (
            <p className="hint">
              Fewest steps ({p.par}): <strong>{ladderText(oneWay)}</strong>
            </p>
          )}
          <p className="hint">{index + 1 < puzzles.length ? 'Next round coming up…' : 'That was the last round.'}</p>
        </div>
      ) : (
        <LadderBoard
          key={index}
          lists={lists}
          start={p.start}
          end={p.end}
          par={p.par}
          startedAt={roundStart}
          onChange={(w) => (wordsRef.current = w)}
          onSolved={(w, ms) => {
            wordsRef.current = w;
            lock(ms);
          }}
        />
      )}
    </section>
  );
}
