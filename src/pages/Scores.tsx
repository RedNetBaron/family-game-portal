import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
  DAILY_GAME_CAP,
  DAILY_GAMES,
  familyDay,
  familyMonth,
  GAME_LABELS,
  monthName,
  PLACE_POINTS,
  PLAY_POINTS,
  previousMonth,
  standings,
  type DailyScore,
  type GameResult,
} from '../../functions/shared/scoring.js';
import { db } from '../lib/firebase';
import type { Member } from '../lib/useMember';
import { useNow } from '../lib/useNow';
import { FamilyStandings } from './Families';
import { useFamilyStreaks } from '../lib/streak';
import { Loading } from '../components/Loading';
import { PlayerStats } from './PlayerStats';

export type Champion = { month: string; uid: string; name: string; points: number; family?: { name: string; avg: number } | null };

const BOARDS = [
  { id: 'overall', label: 'Overall' },
  { id: 'dailyWord', label: GAME_LABELS.dailyWord },
  { id: 'dailyLetterGrid', label: GAME_LABELS.dailyLetterGrid },
  { id: 'letterGrid', label: GAME_LABELS.letterGrid },
  { id: 'categoryDash', label: GAME_LABELS.categoryDash },
  { id: 'trivia', label: GAME_LABELS.trivia },
  { id: 'dailyTarget', label: GAME_LABELS.dailyTarget },
  { id: 'numberTarget', label: GAME_LABELS.numberTarget },
  { id: 'mathSprint', label: GAME_LABELS.mathSprint },
  { id: 'dailyLadder', label: GAME_LABELS.dailyLadder },
  { id: 'wordLadder', label: GAME_LABELS.wordLadder },
  { id: 'wordGuess', label: GAME_LABELS.wordGuess },
  { id: 'memoryPoker', label: GAME_LABELS.memoryPoker },
  { id: 'dailyCubes', label: GAME_LABELS.dailyCubes },
  { id: 'cubeCount', label: GAME_LABELS.cubeCount },
  { id: 'dailyCrossword', label: GAME_LABELS.dailyCrossword },
  { id: 'miniCrossword', label: GAME_LABELS.miniCrossword },
  { id: 'lightTrail', label: GAME_LABELS.lightTrail },
  { id: 'dailyTrivia', label: GAME_LABELS.dailyTrivia },
  { id: 'dailySprint', label: GAME_LABELS.dailySprint },
  { id: 'dailyPoker', label: GAME_LABELS.dailyPoker },
  { id: 'dailyDash', label: GAME_LABELS.dailyDash },
];

/** Games no longer on the Games tab: their board shows only in months that have their scores. */
const RETIRED: string[] = [];

export function useMonthData(month: string) {
  const [results, setResults] = useState<GameResult[] | null>(null);
  const [daily, setDaily] = useState<DailyScore[] | null>(null);
  useEffect(() => {
    setResults(null);
    setDaily(null);
    const a = onSnapshot(query(collection(db, 'results'), where('month', '==', month)), (s) => setResults(s.docs.map((d) => d.data() as GameResult)), () => setResults([]));
    const b = onSnapshot(query(collection(db, 'dailyScores'), where('month', '==', month)), (s) => setDaily(s.docs.map((d) => d.data() as DailyScore)), () => setDaily([]));
    return () => {
      a();
      b();
    };
  }, [month]);
  return { results, daily };
}

export function useChampions() {
  const [list, setList] = useState<Champion[]>([]);
  useEffect(
    () => onSnapshot(query(collection(db, 'champions'), orderBy('month', 'desc')), (s) => setList(s.docs.map((d) => d.data() as Champion)), () => undefined),
    [],
  );
  return list;
}

export function Scores({ member }: { member: Member }) {
  const now = useNow(60_000);
  const thisMonth = familyMonth(now);
  const [month, setMonth] = useState(thisMonth);
  const [board, setBoard] = useState('overall');
  const [showFilters, setShowFilters] = useState(false);
  const [player, setPlayer] = useState<{ uid: string; name: string } | null>(null);
  const { results, daily } = useMonthData(month);
  const champions = useChampions();
  const lastChamp = champions.find((c) => c.month === previousMonth(thisMonth));

  const rows = results && daily ? standings(results, daily, board) : null;
  const overall = results && daily ? (board === 'overall' ? rows : standings(results, daily)) : null;
  const today = familyDay(now);
  const streaks = useFamilyStreaks() ?? [];
  const daysLeft = month === thisMonth ? daysLeftIn(today) : 0;
  const boards = BOARDS.filter((b) => !RETIRED.includes(b.id) || board === b.id || results?.some((r) => r.type === b.id));
  const boardLabel = BOARDS.find((b) => b.id === board)?.label ?? 'Overall';

  return (
    <section className="scores">
      <h2 className="menu-title with-icon"><img src="/icons/scores.png" alt="" width="40" height="40" />Scoreboard</h2>
      <div className="card">
        <div className="filters-row">
          <button className="filters-btn" onClick={() => setShowFilters(true)} aria-haspopup="dialog">
            <span className="filters-icon" aria-hidden="true">☰</span>
            <span className="filters-text">
              <small>Filters · {monthName(month)}</small>
              <span>{board === 'overall' ? 'Overall (all games)' : boardLabel}</span>
            </span>
            <span className="filters-caret" aria-hidden="true">▾</span>
          </button>
          {(board !== 'overall' || month !== thisMonth) && (
            <button
              className="filters-clear"
              aria-label="Clear filters"
              title="Clear filters"
              onClick={() => {
                setBoard('overall');
                setMonth(thisMonth);
              }}
            >
              ✕
            </button>
          )}
        </div>
        <p className="hint">
          {month === thisMonth
            ? `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left in ${monthName(month)}. The champion is crowned on the 1st.`
            : `Final standings for ${monthName(month)}.`}
        </p>
        {!rows ? (
          <Loading text="Loading" />
        ) : !rows.length ? (
          <p className="hint">No points yet. Play a game to get on the board!</p>
        ) : (
          <ol className="lg-standings">
            {rows.map((r) => (
              <li key={r.uid} className={r.uid === member.uid ? 'me' : ''}>
                <span className="place">{r.place === 1 && r.points > 0 ? '🥇' : r.place === 2 ? '🥈' : r.place === 3 ? '🥉' : `${r.place}.`}</span>
                <span className="who">
                  <button className="who-btn" onClick={() => setPlayer({ uid: r.uid, name: r.name })} aria-label={`${r.name}: see game stats`}>
                    {r.name}
                  </button>
                  {lastChamp?.uid === r.uid ? ' 🏆' : ''}{' '}
                  <small className="hint">
                    {r.games} {DAILY_GAMES.includes(board) ? (r.games === 1 ? 'day' : 'days') : r.games === 1 ? 'game' : 'games'}
                    {r.wins ? ` · ${r.wins} ${board === 'dailyWord' ? 'solved' : board === 'dailyTarget' ? 'bullseye' : r.wins === 1 ? 'win' : 'wins'}` : ''}
                  </small>
                </span>
                <span className="pts">{r.points}</span>
              </li>
            ))}
          </ol>
        )}
        {rows && rows.length > 0 && <p className="hint tap-hint">Tap a name to see that player's game stats.</p>}
      </div>

      {showFilters && (
        <ScoreFilters
          months={[thisMonth, previousMonth(thisMonth)]}
          month={month}
          setMonth={setMonth}
          boards={boards}
          board={board}
          setBoard={setBoard}
          onClose={() => setShowFilters(false)}
        />
      )}

      {player && (
        <PlayerStats
          uid={player.uid}
          name={player.name}
          isMe={player.uid === member.uid}
          months={[thisMonth, previousMonth(thisMonth)]}
          startMonth={month}
          boards={boards}
          champions={champions}
          streak={streaks.find((s) => s.uid === player.uid)?.days ?? 0}
          onClose={() => setPlayer(null)}
        />
      )}

      <FamilyStandings member={member} rows={overall} />

      {streaks.length > 0 && (
        <div className="card">
          <h3>🔥 Dailies streaks</h3>
          <p className="hint">Days in a row playing at least one Daily.</p>
          <ul className="plain-list streak-list">
            {streaks.map((s) => (
              <li key={s.uid} className={s.uid === member.uid ? 'me' : ''}>
                <span className="streak-chip">🔥 {s.days}</span> {s.name}
                {!s.today && <small className="hint"> · not played yet today</small>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        <h3>🏆 Hall of Fame</h3>
        {!champions.length ? (
          <p className="hint">The first champion will be crowned on the 1st of next month.</p>
        ) : (
          <ul className="plain-list">
            {champions.map((c) => (
              <li key={c.month}>
                <strong>{monthName(c.month)} {c.month.slice(0, 4)}:</strong> {c.name} ({c.points} pts)
                {c.family ? ` · 👪 ${c.family.name} (${c.family.avg} avg)` : ''}
              </li>
            ))}
          </ul>
        )}
      </div>

      <details className="card">
        <summary>How points work</summary>
        <ul className="plain-list hint">
          <li>
            Each finished game: 1st = {PLACE_POINTS[0]}, 2nd = {PLACE_POINTS[1]}, 3rd = {PLACE_POINTS[2]}, everyone else who played = {PLAY_POINTS}. Ties share the higher place.
          </li>
          <li>A game with only one player earns {PLAY_POINTS} point for playing.</li>
          <li>Word Ladder: fewest possible steps = 10, one more = 7, two more = 5, longer = 3, plus up to 5 for speed. Daily Ladder: fewest possible = 5, one more = 4, two more = 3, longer = 2, not finished = 1.</li>
          <li>Only your best {DAILY_GAME_CAP} games each day count, so more games don't automatically win.</li>
          <li>Daily Word: solved in 1–2 guesses = 5, 3 = 4, 4 = 3, 5–6 = 2, not solved = 1.</li>
          <li>Daily Target: exact = 5, within 5 = 4, within 10 = 3, within 25 = 2, anything else = 1.</li>
          <li>Daily Letter Grid: words worth 40 or more = 5, 25 = 4, 15 = 3, 5 = 2, anything less = 1. Words other people found still count.</li>
          <li>Daily Winner: the most points across the day's three Dailies, added together. Ties share the win. It's posted in Chat just after midnight Central, with a pop-up the next day, and doesn't add extra points.</li>
          <li>Family standings: a family's score is the average Overall points of its members who played that month. Members who didn't play aren't counted, so bigger families don't get an edge.</li>
          <li>Points reset each month. The top player is crowned champion on the 1st.</li>
        </ul>
      </details>
    </section>
  );
}

type Board = { id: string; label: string };

/** The Scoreboard's filter choices (month and game), in a sheet so the main screen stays clean. */
function ScoreFilters(props: {
  months: string[];
  month: string;
  setMonth: (m: string) => void;
  boards: Board[];
  board: string;
  setBoard: (b: string) => void;
  onClose: () => void;
}) {
  const { months, month, setMonth, boards, board, setBoard, onClose } = props;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const dailies = boards.filter((b) => DAILY_GAMES.includes(b.id)).sort((a, b) => a.label.localeCompare(b.label));
  const anytime = boards.filter((b) => b.id !== 'overall' && !DAILY_GAMES.includes(b.id)).sort((a, b) => a.label.localeCompare(b.label));
  const pick = (id: string) => {
    setBoard(id);
    onClose();
  };
  const chips = (list: Board[]) => (
    <div className="chips small">
      {list.map((b) => (
        <button key={b.id} className={board === b.id ? 'chip on' : 'chip'} onClick={() => pick(b.id)}>
          {b.label}
        </button>
      ))}
    </div>
  );
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet card score-filters" role="dialog" aria-modal="true" aria-label="Scoreboard filters" onClick={(e) => e.stopPropagation()}>
        <button className="sheet-close link" onClick={onClose} aria-label="Close">✕</button>
        <h3>Filters</h3>
        <h4>Month</h4>
        <div className="chips">
          {months.map((m) => (
            <button key={m} className={month === m ? 'chip on' : 'chip'} onClick={() => setMonth(m)}>
              {monthName(m)}
            </button>
          ))}
        </div>
        <h4>Scores for</h4>
        <div className="chips">
          <button className={board === 'overall' ? 'chip on' : 'chip'} onClick={() => pick('overall')}>
            Overall (all games)
          </button>
        </div>
        {dailies.length > 0 && (
          <>
            <h4>Dailies</h4>
            {chips(dailies)}
          </>
        )}
        {anytime.length > 0 && (
          <>
            <h4>Anytime games</h4>
            {chips(anytime)}
          </>
        )}
        <button className="primary" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}

function daysLeftIn(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return last - d + 1;
}
