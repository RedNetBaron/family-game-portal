// Light Trail: watch the four buttons light up, then tap the same trail back.
// Everyone in a game gets the same trail. Round n shows its first n lights.

/** The four buttons, in screen order. */
export const PADS = ['Star', 'Circle', 'Square', 'Triangle'] as const;

export const SPEEDS = ['relaxed', 'normal', 'fast'] as const;
export type Speed = (typeof SPEEDS)[number];
export const SPEED_LABELS: Record<Speed, string> = { relaxed: 'Relaxed', normal: 'Normal', fast: 'Fast' };

/** Milliseconds per light: at the first round, and the fastest it gets. Never more than 3 flashes a second. */
const PACE: Record<Speed, { first: number; fastest: number }> = {
  relaxed: { first: 900, fastest: 620 },
  normal: { first: 720, fastest: 450 },
  fast: { first: 560, fastest: 360 },
};

/** Nobody is expected to get here; finishing it ends the game. */
export const MAX_TRAIL = 40;
/** Out after this long without a tap. */
export const IDLE_MS = 5000;
/** Pause before a round's first light. */
export const LEAD_MS = 600;
/** Pause after a finished round. */
export const GAP_MS = 1200;
/** How long a player can be silent after a live round closes before the others stop waiting for them. */
export const DROP_MS = 8000;

export function stepMs(speed: Speed, round: number) {
  const p = PACE[speed];
  return Math.max(p.fastest, p.first - (round - 1) * 25);
}

/** How long the lights of a round take, including the pause before them. */
export const watchMs = (speed: Speed, round: number) => LEAD_MS + round * stepMs(speed, round);

/** Live: everyone has this long to tap a round back, so the rounds stay in step. */
export const answerMs = (round: number) => 3000 + round * 1000;

/** Live: when a round starts, counted from the start of the game. Round MAX_TRAIL + 1 is the end. */
export function roundOffset(speed: Speed, round: number) {
  let t = 0;
  for (let n = 1; n < round; n++) t += watchMs(speed, n) + answerMs(n) + GAP_MS;
  return t;
}

/** Live: the round on screen this long after the start. */
export function roundAt(speed: Speed, elapsed: number) {
  let n = 1;
  while (n < MAX_TRAIL && elapsed >= roundOffset(speed, n + 1)) n++;
  return n;
}

export const totalSeconds = (speed: Speed) => Math.ceil(roundOffset(speed, MAX_TRAIL + 1) / 1000);

/** A new trail. The same button never lights more than twice in a row. */
export function makeTrail(rand: () => number = Math.random): number[] {
  const out: number[] = [];
  while (out.length < MAX_TRAIL) {
    const p = Math.floor(rand() * PADS.length);
    const n = out.length;
    if (n >= 2 && out[n - 1] === p && out[n - 2] === p) continue;
    out.push(p);
  }
  return out;
}

/** A play stores one entry: the longest trail finished so far. */
export const encodeScore = (score: number) => [String(score)];
export function decodeScore(words: string[] | undefined) {
  const n = parseInt(words?.[0] ?? '', 10);
  return n >= 0 && n <= MAX_TRAIL ? n : 0;
}

export type LivePlayer = { uid: string; name: string; score: number; out: boolean };

/**
 * Live: who's still in. Someone is out once their play is turned in, or when they
 * fall behind (phone locked, page closed) and don't come back in time.
 */
export function livePlayers(
  players: Record<string, string>,
  plays: { uid: string; words: string[]; submittedAt: unknown }[],
  speed: Speed,
  elapsed: number,
): LivePlayer[] {
  return Object.entries(players).map(([uid, name]) => {
    const play = plays.find((p) => p.uid === uid);
    const score = decodeScore(play?.words);
    const next = Math.min(MAX_TRAIL, score + 1);
    const closes = roundOffset(speed, next) + watchMs(speed, next) + answerMs(next);
    return { uid, name, score, out: !!play?.submittedAt || elapsed > closes + DROP_MS };
  });
}

/** Live: true once this player is the only one left and has gone further than everyone else. */
export function isLastStanding(rows: LivePlayer[], uid: string) {
  const me = rows.find((r) => r.uid === uid);
  const others = rows.filter((r) => r.uid !== uid);
  return !!me && !me.out && others.length > 0 && others.every((r) => r.out && r.score < me.score);
}
