import { PADS } from './logic';

const SHAPES = [
  <path key="s" d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z" />,
  <circle key="c" cx="12" cy="12" r="9.5" />,
  <rect key="q" x="3" y="3" width="18" height="18" rx="3" />,
  <path key="t" d="M12 2.5L22.5 21h-21z" />,
];

/** A button's shape, so colors are never the only way to tell them apart. */
export function Shape({ pad }: { pad: number }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">{SHAPES[pad]}</svg>;
}

/** The row of dots: `lit` dots glow gold, and the ones with a known button show its color and shape. */
export function TrailDots({ length, lit = 0, pads = [] }: { length: number; lit?: number; pads?: number[] }) {
  const label = pads.length ? pads.map((p) => PADS[p]).join(', ') : `${lit} of ${length}`;
  return (
    <div className="lt-trail" role="img" aria-label={`Trail: ${label}`}>
      {Array.from({ length }, (_, i) => {
        const pad = pads[i];
        const on = pad !== undefined || i < lit;
        return (
          <i key={i} className={`${on ? 'lit' : ''} ${pad !== undefined ? `p${pad}` : ''}`}>
            <b>{pad !== undefined && <Shape pad={pad} />}</b>
          </i>
        );
      })}
    </div>
  );
}
