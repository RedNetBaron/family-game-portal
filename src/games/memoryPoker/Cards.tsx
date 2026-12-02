import { useEffect, useState } from 'react';
import { cardLabel, isRed, rankLabel, SUIT_SYMBOL, suitOf } from './logic';

type CardProps = {
  card: string;
  down?: boolean;
  className?: string;
  tick?: number;
  tags?: string[];
  onClick?: () => void;
  label?: string;
};

/** One playing card that flips between face up and face down. */
export function PlayingCard({ card, down, className = '', tick, tags, onClick, label }: CardProps) {
  const inner = (
    <span className="mp-flip">
      <span className={`mp-face ${isRed(card) ? 'red' : ''}`} aria-hidden={down}>
        <span className="r">{rankLabel(card)}<small>{SUIT_SYMBOL[suitOf(card)]}</small></span>
        <span className="s">{SUIT_SYMBOL[suitOf(card)]}</span>
        {tags && tags.length > 0 && (
          <span className="who-tags">{tags.map((t) => <span key={t}>{t}</span>)}</span>
        )}
      </span>
      <span className="mp-back"><img src="/logo-badge.png" alt="" /></span>
    </span>
  );
  const cls = `pc ${down ? 'down' : ''} ${className}`;
  return onClick ? (
    <button type="button" className={cls} onClick={onClick} aria-label={label} aria-pressed={className.includes('sel')}>
      {inner}
      {tick ? <span className="tick">{tick}</span> : null}
    </button>
  ) : (
    <div className={cls} aria-label={down ? 'Face-down card' : cardLabel(card)} role="img">
      {inner}
      {tick ? <span className="tick">{tick}</span> : null}
    </div>
  );
}

/** Starts face down and flips face up just after it appears. */
export function useFlipUp(delay = 150) {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setUp(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  return up;
}

/** Small inline cards for a hand: picked cards are outlined. */
export function MiniHand({ five, picked }: { five: string[]; picked: number }) {
  return (
    <span className="mp-mini">
      {five.map((c, i) => (
        <i key={i} className={`${isRed(c) ? 'red' : ''} ${i < picked ? 'pk' : ''}`}>{cardLabel(c)}</i>
      ))}
    </span>
  );
}
