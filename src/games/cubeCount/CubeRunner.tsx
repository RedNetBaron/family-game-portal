import { useEffect, useRef, useState } from 'react';
import { CubeView, RevealLegend } from './CubeView';
import { GuessPad } from './GuessPad';
import { encodeRound, REVEAL_SECONDS, roundResult } from './logic';
import { cue, useTimeCues } from '../../lib/feedback';
import { Loading } from '../../components/Loading';

type Props = {
  piles: string[];
  perRound: number;
  /** Hard stop for the whole game (ms). */
  deadline: number;
  initial: string[];
  onRound: (rounds: string[]) => void;
  onFinish: (rounds: string[]) => void;
};

/** Plays the piles one after another: count, guess, see the answer, next pile. */
export function CubeRunner({ piles, perRound, deadline, initial, onRound, onFinish }: Props) {
  const [rounds, setRounds] = useState<string[]>(initial.slice(0, piles.length));
  const [index, setIndex] = useState(Math.min(initial.length, piles.length));
  const [roundStart, setRoundStart] = useState(Date.now());
  const [revealing, setRevealing] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const roundsRef = useRef(rounds);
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

  function lock(guess: number | null) {
    if (revealing !== null || finished.current || index >= piles.length || roundsRef.current.length > index) return;
    const next = [...roundsRef.current, encodeRound(guess, Date.now() - roundStart)];
    roundsRef.current = next;
    setRounds(next);
    const r = roundResult(piles[index], next[index], perRound);
    cue(r.off === 0 ? 'good' : guess === null ? 'timeUp' : 'bad');
    setRevealing(Date.now());
    onRound(next);
    setTimeout(() => {
      setRevealing(null);
      if (next.length >= piles.length) finish(next);
      else {
        setIndex(next.length);
        setRoundStart(Date.now());
      }
    }, REVEAL_SECONDS * 1000);
  }

  const left = Math.max(0, perRound - (now - roundStart) / 1000);
  useTimeCues(left, revealing === null && index < piles.length);

  useEffect(() => {
    if (revealing === null && left <= 0 && index < piles.length) lock(null);
  });
  useEffect(() => {
    if (now > deadline) finish(roundsRef.current);
  });
  useEffect(() => {
    if (index >= piles.length) finish(roundsRef.current);
  }, [index, piles.length]);

  if (index >= piles.length) return <Loading text="Turning in your answers" />;

  const pile = piles[index];
  const score = rounds.reduce((s, r, i) => s + roundResult(piles[i], r, perRound).points, 0);
  const mine = revealing !== null ? roundResult(pile, rounds[index], perRound) : null;
  const nextIn = revealing !== null ? Math.max(0, Math.ceil(REVEAL_SECONDS - (now - revealing) / 1000)) : 0;

  return (
    <section className="tq cc">
      {mine ? (
        <>
          <div className="cc-answer">
            <h3>
              {piles.length > 1 ? `Round ${index + 1}: ` : ''}<b>{mine.answer}</b> cubes
            </h3>
            <span className="hint">{index + 1 < piles.length ? `Next in ${nextIn}s` : 'Last pile'}</span>
          </div>
          <p className={mine.off === 0 ? 'cc-sub good' : 'cc-sub'}>
            {mine.guess === null
              ? 'Time ran out before you guessed. +0'
              : mine.off === 0
                ? `Exactly right! +${mine.points}`
                : `You guessed ${mine.guess}, off by ${mine.off}. +${mine.points}`}
          </p>
          <CubeView pile={pile} reveal height={280} hint={false} />
          <RevealLegend pile={pile} />
        </>
      ) : (
        <>
          <div className="lg-status">
            <span className="hint">
              Round {index + 1} of {piles.length}
            </span>
            <span className={left < 6 ? 'lg-timer urgent' : 'lg-timer'}>{Math.ceil(left)}s</span>
            <span className="tq-score">{score} pts</span>
          </div>
          <div className="tq-bar" aria-hidden="true">
            <div style={{ width: `${(left / perRound) * 100}%` }} className={left < 6 ? 'urgent' : ''} />
          </div>
          <CubeView key={index} pile={pile} />
          <GuessPad key={`pad${index}`} onGuess={(n) => lock(n)} />
          <p className="hint center-text">One guess per pile. Faster exact answers earn up to 5 bonus points.</p>
        </>
      )}
    </section>
  );
}
