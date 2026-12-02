import { useEffect, useRef, useState } from 'react';
import { encodeRound, REVEAL_SECONDS } from '../../../functions/shared/wordguess.js';
import { GuessBoard, GuessTiles } from './GuessBoard';
import { roundResult } from './logic';
import { useTimeCues } from '../../lib/feedback';
import { Loading } from '../../components/Loading';

const clock = (left: number) => {
  const s = Math.ceil(left);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

type Props = {
  valid: Set<string>;
  words: string[];
  perRound: number;
  /** Hard stop for the whole game (ms). */
  deadline: number;
  initial: string[];
  onRound: (rounds: string[]) => void;
  onFinish: (rounds: string[]) => void;
};

export function GuessRunner({ valid, words, perRound, deadline, initial, onRound, onFinish }: Props) {
  const [rounds, setRounds] = useState<string[]>(initial.slice(0, words.length));
  const [index, setIndex] = useState(Math.min(initial.length, words.length));
  const [roundStart, setRoundStart] = useState(Date.now());
  const [revealing, setRevealing] = useState(false);
  const [now, setNow] = useState(Date.now());
  const roundsRef = useRef(rounds);
  const guessesRef = useRef<string[]>([]);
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
    if (revealing || finished.current || index >= words.length || roundsRef.current.length > index) return;
    const next = [...roundsRef.current, encodeRound(guessesRef.current, solvedMs)];
    roundsRef.current = next;
    setRounds(next);
    setRevealing(true);
    onRound(next);
    setTimeout(() => {
      setRevealing(false);
      guessesRef.current = [];
      if (next.length >= words.length) finish(next);
      else {
        setIndex(next.length);
        setRoundStart(Date.now());
      }
    }, REVEAL_SECONDS * 1000);
  }

  const left = Math.max(0, perRound - (now - roundStart) / 1000);
  useTimeCues(left, !revealing && index < words.length);

  useEffect(() => {
    if (!revealing && left <= 0 && index < words.length) lock(null);
  });
  useEffect(() => {
    if (now > deadline) finish(roundsRef.current);
  });
  useEffect(() => {
    if (index >= words.length) finish(roundsRef.current);
  }, [index, words.length]);

  if (index >= words.length) return <Loading text="Turning in your words" />;

  const answer = words[index];
  const score = rounds.reduce((s, r, i) => s + roundResult(valid, words[i], r, perRound).points, 0);
  const mine = revealing ? roundResult(valid, answer, rounds[index], perRound) : null;

  return (
    <section className="tq wg">
      <div className="tq-top">
        <span className="hint">
          Word {index + 1} of {words.length}
        </span>
        <span className="lg-timer">{revealing ? '' : clock(left)}</span>
        <span className="tq-score">{score} pts</span>
      </div>
      <div className="tq-bar" aria-hidden="true">
        <div style={{ width: `${(revealing ? 0 : left / perRound) * 100}%` }} className={left < 20 ? 'urgent' : ''} />
      </div>
      {revealing && mine ? (
        <div className="card nt-reveal dw-done">
          <h3 className={mine.solved ? 'good' : ''}>
            {mine.solved ? `Got it in ${mine.guesses.length}! · +${mine.points}` : `The word was ${answer.toUpperCase()} · +0`}
          </h3>
          {mine.guesses.length > 0 && <GuessTiles guesses={mine.guesses} marks={mine.marks} small />}
          <p className="hint">{index + 1 < words.length ? 'Next word coming up…' : 'That was the last word.'}</p>
        </div>
      ) : (
        <GuessBoard
          key={index}
          valid={valid}
          answer={answer}
          onGuess={(g) => (guessesRef.current = g)}
          onDone={(g, solved) => {
            guessesRef.current = g;
            lock(solved ? Date.now() - roundStart : null);
          }}
        />
      )}
    </section>
  );
}
