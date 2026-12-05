import { useEffect, useRef, useState } from 'react';
import { blankGrid, isSolved, type Crossword } from '../../../functions/shared/crossword.js';
import { cue, useTimeCues } from '../../lib/feedback';
import { Loading } from '../../components/Loading';
import { CrosswordBoard, emptyFill } from './CrosswordBoard';
import { encodeRound, REVEAL_SECONDS, roundResult, timeText } from './logic';

type Props = {
  puzzles: Crossword[];
  perRound: number;
  /** Hard stop for the whole game (ms). */
  deadline: number;
  initial: string[];
  onRound: (rounds: string[]) => void;
  onFinish: (rounds: string[]) => void;
};

/** Plays the puzzles one after another: solve (or run out of time), see the answers, next puzzle. */
export function CrosswordRunner({ puzzles, perRound, deadline, initial, onRound, onFinish }: Props) {
  const [rounds, setRounds] = useState<string[]>(initial.slice(0, puzzles.length));
  const [index, setIndex] = useState(Math.min(initial.length, puzzles.length));
  const [roundStart, setRoundStart] = useState(Date.now());
  const [fill, setFill] = useState<string[]>(() => emptyFill(blankGrid(puzzles[Math.min(initial.length, puzzles.length - 1)].grid)));
  const [revealing, setRevealing] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const roundsRef = useRef(rounds);
  const fillRef = useRef(fill);
  const finished = useRef(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  function finish(final: string[]) {
    if (finished.current) return;
    finished.current = true;
    onFinish(final);
  }

  function lock(solved: boolean) {
    if (revealing !== null || finished.current || index >= puzzles.length || roundsRef.current.length > index) return;
    const next = [...roundsRef.current, encodeRound(fillRef.current, solved ? Date.now() - roundStart : null)];
    roundsRef.current = next;
    setRounds(next);
    cue(solved ? 'good' : 'timeUp');
    setRevealing(Date.now());
    onRound(next);
    setTimeout(() => {
      setRevealing(null);
      if (next.length >= puzzles.length) finish(next);
      else {
        setIndex(next.length);
        const blank = emptyFill(blankGrid(puzzles[next.length].grid));
        fillRef.current = blank;
        setFill(blank);
        setRoundStart(Date.now());
      }
    }, REVEAL_SECONDS * 1000);
  }

  function change(f: string[]) {
    fillRef.current = f;
    setFill(f);
    if (isSolved(puzzles[index].grid, f)) lock(true);
  }

  const left = Math.max(0, perRound - (now - roundStart) / 1000);
  useTimeCues(left, revealing === null && index < puzzles.length);

  useEffect(() => {
    if (revealing === null && left <= 0 && index < puzzles.length) lock(false);
  });
  useEffect(() => {
    if (now > deadline) finish(roundsRef.current);
  });
  useEffect(() => {
    if (index >= puzzles.length) finish(roundsRef.current);
  }, [index, puzzles.length]);

  if (index >= puzzles.length) return <Loading text="Turning in your answers" />;

  const p = puzzles[index];
  const score = rounds.reduce((s, r, i) => s + roundResult(puzzles[i], r, perRound).points, 0);
  const mine = revealing !== null ? roundResult(p, rounds[index], perRound) : null;
  const nextIn = revealing !== null ? Math.max(0, Math.ceil(REVEAL_SECONDS - (now - revealing) / 1000)) : 0;
  const clock = `${Math.floor(Math.ceil(left) / 60)}:${String(Math.ceil(left) % 60).padStart(2, '0')}`;

  return (
    <section className="tq">
      {mine ? (
        <>
          <div className="cc-answer">
            <h3>{mine.solved ? `Solved in ${timeText(mine.ms!)}! +${mine.points}` : `Time's up. ${mine.words} of ${mine.total} words right. +${mine.points}`}</h3>
            <span className="hint">{index + 1 < puzzles.length ? `Next puzzle in ${nextIn}s` : 'Last puzzle'}</span>
          </div>
          <CrosswordBoard pattern={blankGrid(p.grid)} clues={p.clues} fill={mine.fill} answer={p.grid} />
        </>
      ) : (
        <>
          <div className="lg-status">
            <span className="hint">{puzzles.length > 1 ? `Puzzle ${index + 1} of ${puzzles.length}` : 'Mini Crossword'}</span>
            <span className={left < 15 ? 'lg-timer urgent' : 'lg-timer'}>{clock}</span>
            <span className="tq-score">{score} pts</span>
          </div>
          <div className="tq-bar" aria-hidden="true">
            <div style={{ width: `${(left / perRound) * 100}%` }} className={left < 15 ? 'urgent' : ''} />
          </div>
          <CrosswordBoard key={index} pattern={blankGrid(p.grid)} clues={p.clues} fill={fill} onChange={change} />
        </>
      )}
    </section>
  );
}
