import { useEffect, useState } from 'react';
import type { BaseGame } from '../games/common/api';
import { useGame } from '../games/common/Phases';
import { markSeen, seen } from '../lib/prefs';
import { TopPlayersButton } from './TopPlayers';

type HowTo = { name: string; icon: string; steps: string[] };

/** Short how-to-play cards, keyed by the game's page address (#/games/<key>). */
export const HOW_TO: Record<string, HowTo> = {
  'mini-crossword': {
    name: 'Mini Crossword',
    icon: '/icons/mini-crossword.png',
    steps: [
      'A little 5-by-5 crossword. Everyone in the game gets the same puzzle.',
      'Tap a square and type. Tap the same square again to switch between across and down. The clue for the word you are on shows above the grid.',
      'Use ‹ and › to jump between clues, or tap a clue in the list.',
      'Solve it for 10 points plus up to 5 for speed. Out of time? 1 point for each word you got right, up to 5.',
    ],
  },
  'daily-crossword': {
    name: 'Daily Crossword',
    icon: '/icons/daily-crossword.png',
    steps: [
      'One mini crossword a day for the whole family. You have 6 minutes once you start.',
      'Tap a square and type. Tap it again to switch between across and down.',
      'It checks itself when every square is filled. If something is off, keep fixing.',
      'Solved in 1 minute = 5 points, 2 minutes = 4, 4 minutes = 3, later = 2, and 1 point for playing.',
    ],
  },
  'daily-trivia': {
    name: 'Daily Trivia',
    icon: '/icons/daily-trivia.png',
    steps: [
      'Five trivia questions a day, the same for everyone in the family.',
      'You have 20 seconds for each question. You see right away if you got it.',
      '1 point for each right answer, 5 for a perfect quiz, and at least 1 for playing.',
    ],
  },
  'daily-sprint': {
    name: 'Daily Sprint',
    icon: '/icons/daily-sprint.png',
    steps: [
      'One minute of math problems, the same for everyone in the family.',
      'Type the answer. It moves on by itself when you get it right. Skip costs nothing.',
      '20 or more right = 5 points, 15 = 4, 10 = 3, 5 = 2, and 1 point for playing.',
    ],
  },
  'daily-poker': {
    name: 'Daily Poker',
    icon: '/icons/daily-poker.png',
    steps: [
      'Everyone in the family gets the same 16 cards. Memorize them for 30 seconds.',
      'The cards flip face down and 3 community cards show up. Pick 2 cards in 30 seconds to make the best 5-card poker hand.',
      'The best hand possible = 5 points, the same kind of hand = 4, one kind lower = 3, a pair or better = 2, and 1 for playing.',
    ],
  },
  'daily-dash': {
    name: 'Daily Dash',
    icon: '/icons/daily-dash.png',
    steps: [
      'One letter and 5 categories, the same for everyone in the family.',
      'You have 2 minutes to write an answer for each category that starts with the letter.',
      '1 point for each answer that starts with the letter. Everyone sees everyone\u2019s answers afterward.',
    ],
  },
  'daily-letter-grid': {
    name: 'Daily Letter Grid',
    icon: '/icons/daily-letter-grid.png',
    steps: [
      'One 5-by-5 board of letters, the same for everyone in the family. You have 3 minutes and one try.',
      'Slide your finger across letters that touch (sideways, up and down, or diagonally) to spell a word, then let go. You can also type words.',
      'Longer words are worth more: 3 to 4 letters = 1, 5 = 2, 6 = 3, 7 = 5, 8 or more = 11. Words other people found still count.',
      'Words worth 40 or more = 5 points, 25 = 4, 15 = 3, 5 = 2, and 1 point for playing.',
    ],
  },
  'daily-word': {
    name: 'Daily Word',
    icon: '/icons/daily-word.png',
    steps: [
      'Guess the mystery 5-letter word in 6 tries. Everyone in the family gets the same word each day.',
      'Type a real word and tap Enter. Tap any box to put a letter there.',
      'Orange means the letter is in the right spot. Gold means it is in the word, but somewhere else. Gray means it is not in the word.',
      'Fewer guesses score more points. Daily Word is on Sundays and Fridays, with a new word at midnight Central.',
    ],
  },
  'daily-target': {
    name: 'Daily Target',
    icon: '/icons/daily-target.png',
    steps: [
      'Use six numbers and + − × ÷ to reach the target number, or get as close as you can.',
      'Tap a number, then a sign, then another number. The answer becomes a new number you can use again.',
      'You have 2 minutes and one try. Tap Save to keep a good answer while you look for a better one.',
      'Exact scores 5 points. The closer you get, the more you score.',
    ],
  },
  'daily-ladder': {
    name: 'Daily Ladder',
    icon: '/icons/daily-ladder.png',
    steps: [
      'Change the start word into the goal word, one letter at a time.',
      'Every step has to be a real word, like COLD › CORD › CARD › WARD › WARM.',
      'You have 3 minutes and one try each day.',
      'The fewest possible steps scores the most points.',
    ],
  },
  'daily-cubes': {
    name: 'Daily Cubes',
    icon: '/icons/daily-cubes.png',
    steps: [
      'Count the cubes in today\u2019s pile. Everyone in the family gets the same pile.',
      'Drag the pile to spin it and tilt it. Towers are always solid, so a cube you can\u2019t see sits under one you can.',
      'You have 60 seconds and one guess.',
      'Exact scores 5 points, off by 1 = 4, off by 2 = 3, within 5 = 2, and 1 point for playing.',
    ],
  },
  'word-guess': {
    name: 'Word Guess',
    icon: '/icons/word-guess.png',
    steps: [
      'Just like Daily Word, but you can play anytime, with a new word every round.',
      'Guess the 5-letter word in 6 tries. Orange = right spot, gold = in the word somewhere else.',
      'Fewer guesses score more, and finishing fast adds a bonus.',
      'Play live with everyone at once, or take turns any time over the next 24 hours.',
    ],
  },
  'letter-grid': {
    name: 'Letter Grid',
    icon: '/icons/letter-grid.png',
    steps: [
      'Slide your finger across letters that touch (sideways, up and down, or diagonally) to spell a word, then let go. You can also type words.',
      'Words need 3 or more letters, and each letter tile can be used once per word.',
      'Longer words score more: 3 to 4 letters = 1 point, 5 = 2, 6 = 3, 7 = 5, 8 or more = 11.',
      "Words someone else also found don't count, so hunt for unusual ones!",
    ],
  },
  'category-dash': {
    name: 'Category Dash',
    icon: '/icons/category-dash.png',
    steps: [
      'You get one letter and a list of categories, like "A fruit" or "Something in a kitchen".',
      'Type an answer for each category that starts with that letter before time runs out.',
      'Answers nobody else gave score a point. Extra words that start with the letter score extra.',
      "See an answer that doesn't fit? Tap 👎 Challenge on the results page. If more than half of the other players agree, it scores 0. You have until 1 hour after the game closes.",
    ],
  },
  'word-ladder': {
    name: 'Word Ladder',
    icon: '/icons/word-ladder.png',
    steps: [
      'Change the start word into the goal word, one letter at a time.',
      'Every step has to be a real word, like COLD › CORD › CARD › WARD › WARM.',
      'The fewest possible steps scores 10 points. Longer ladders score less, and finishing fast adds a bonus.',
      'Play live with everyone at once, or take turns any time over the next 24 hours.',
    ],
  },
  trivia: {
    name: 'Family Trivia',
    icon: '/icons/trivia.png',
    steps: [
      'Read each question and tap the answer you think is right.',
      'A right answer scores 100 points, plus up to 50 more for answering quickly.',
      'The clock runs on every question, so trust your gut!',
      'Everyone gets the same questions. Most points wins.',
    ],
  },
  'math-sprint': {
    name: 'Math Sprint',
    icon: '/icons/math-sprint.png',
    steps: [
      'Solve as many math problems as you can before the clock runs out.',
      'Type the answer on the number pad. It moves on by itself when you get it right.',
      'Stuck? Tap Skip to go to the next one.',
      'One point per right answer. Everyone gets the same problems in the same order.',
    ],
  },
  'number-target': {
    name: 'Number Target',
    icon: '/icons/number-target.png',
    steps: [
      'Everyone gets the same six numbers and a target. Use + − × ÷ to reach the target, or get as close as you can.',
      'Tap a number, then a sign, then another number. The answer becomes a new number you can use again.',
      'Each round has its own clock. Your closest answer counts when time runs out.',
      'Exact = 10 points plus up to 5 for speed. Within 5 = 7, within 10 = 5, within 25 = 2.',
    ],
  },
  'cube-count': {
    name: 'Cube Count',
    icon: '/icons/cube-count.png',
    steps: [
      'A pile of cubes sits on a turntable. Drag it to spin it around and tilt it up or down.',
      'Towers are always solid, with no gaps underneath, so every cube you can\u2019t see is under one you can. Add up each tower\u2019s height.',
      'Type how many cubes you count and tap Guess. One guess per pile.',
      'Exact = 10 points plus up to 5 for speed. Off by 1 = 6, off by 2 = 3. Afterward the buried cubes light up in blue.',
    ],
  },
  'light-trail': {
    name: 'Light Trail',
    icon: '/icons/light-trail.png',
    steps: [
      'The four buttons light up in a trail. Each one has its own color, shape and sound.',
      'When it says "Your turn", tap the same trail back in order. Get it right and the trail grows by one light and speeds up a little.',
      'One wrong tap, or 5 seconds without a tap, and you\u2019re out. Your score is the longest trail you finished.',
      'Play live and be the last one in, or take turns any time over the next 24 hours. Ties share the place. It works with the sound off too.',
    ],
  },
  'memory-poker': {
    name: 'Memory Poker',
    icon: '/icons/memory-poker.png',
    steps: [
      'Memorize 16 face-up cards before they flip face down.',
      'Three community cards show up. Tap the 2 face-down cards that make the best poker hand with them, then tap Done.',
      'All the cards flip over and the best 5-card hand wins.',
    ],
  },
};

/** Game type (as stored on a game) to its how-to key. */
const TYPE_KEYS: Record<string, string> = {
  letterGrid: 'letter-grid',
  categoryDash: 'category-dash',
  trivia: 'trivia',
  mathSprint: 'math-sprint',
  numberTarget: 'number-target',
  wordLadder: 'word-ladder',
  wordGuess: 'word-guess',
  memoryPoker: 'memory-poker',
  cubeCount: 'cube-count',
  miniCrossword: 'mini-crossword',
  lightTrail: 'light-trail',
};

const OPEN_EVENT = 'openhowto';

/** A game header's buttons: 🏆 top 5 this month, then the "How to play" ?. */
export function HowToLink({ game }: { game: string }) {
  if (!HOW_TO[game]) return null;
  return (
    <>
      <TopPlayersButton game={game} />
      <button type="button" className="howto-btn" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: game }))} aria-label="How to play">
      ?
      </button>
    </>
  );
}

/**
 * Shows the how-to card the first time someone opens a game's page, and
 * whenever they tap a game's "?" button.
 */
export function HowToPlayHost({ hash, uid }: { hash: string; uid: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const pageKey = hash.match(/^#\/games\/([a-z-]+)$/)?.[1] ?? null;

  useEffect(() => {
    if (pageKey && HOW_TO[pageKey] && !seen(`howto-${pageKey}`)) setOpen(pageKey);
  }, [pageKey]);

  useEffect(() => {
    const show = (e: Event) => setOpen((e as CustomEvent<string>).detail);
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);

  const gameId = hash.match(/^#\/game\/([A-Za-z0-9]+)$/)?.[1] ?? null;

  return (
    <>
      {gameId && <FirstGameVisit key={gameId} gameId={gameId} uid={uid} onShow={setOpen} />}
      {open && HOW_TO[open] && (
        <HowToSheet
          howTo={HOW_TO[open]}
          onClose={() => {
            markSeen(`howto-${open}`);
            setOpen(null);
          }}
        />
      )}
    </>
  );
}

/** Someone who jumps straight into a game (from a notification or the chat) still gets the card first. */
function FirstGameVisit({ gameId, uid, onShow }: { gameId: string; uid: string; onShow: (key: string) => void }) {
  const game = useGame<BaseGame>(gameId);
  const key = game ? TYPE_KEYS[game.type] : undefined;
  // Only before they start playing, never over a running clock.
  const before = !!game && (game.mode === 'live' ? game.status === 'lobby' : !Object.prototype.hasOwnProperty.call(game.players ?? {}, uid));
  useEffect(() => {
    if (key && before && !seen(`howto-${key}`)) onShow(key);
  }, [key, before, onShow]);
  return null;
}

function HowToSheet({ howTo, onClose }: { howTo: HowTo; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet card howto" role="dialog" aria-modal="true" aria-label={`How to play ${howTo.name}`} onClick={(e) => e.stopPropagation()}>
        <h3 className="with-icon">
          <img src={howTo.icon} alt="" width="48" height="48" />
          <span>
            <small>How to play</small>
            {howTo.name}
          </span>
        </h3>
        <ol className="howto-steps">
          {howTo.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <button className="primary wide" onClick={onClose}>
          Got it, let's play
        </button>
        <p className="hint center-text">Tap the ? button on the game's page to see this again.</p>
      </div>
    </div>
  );
}
