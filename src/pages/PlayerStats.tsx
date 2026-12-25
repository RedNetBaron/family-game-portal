import { useEffect, useState } from 'react';
import { DAILY_GAME_CAP, DAILY_GAMES, monthName, standings, type StandingRow } from '../../functions/shared/scoring.js';
import { Loading } from '../components/Loading';
import { useMonthData, type Champion } from './Scores';

type Board = { id: string; label: string };

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const winWord = (id: string, n: number) => (id === 'dailyWord' ? 'solved' : id === 'dailyTarget' ? 'bullseye' : DAILY_GAMES.includes(id) ? 'solved' : n === 1 ? 'win' : 'wins');

/** One player's game stats for a month: overall rank, points, games, wins, and a row per game they played. */
export function PlayerStats(props: {
  uid: string;
  name: string;
  isMe: boolean;
  months: string[];
  startMonth: string;
  boards: Board[];
  champions: Champion[];
  streak: number;
  onClose: () => void;
}) {
  const { uid, name, isMe, months, startMonth, boards, champions, streak, onClose } = props;
  const [month, setMonth] = useState(startMonth);
  const { results, daily } = useMonthData(month);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const titles = champions.filter((c) => c.uid === uid);
  let overall: { row: StandingRow; of: number } | null = null;
  let games: { board: Board; row: StandingRow; of: number }[] = [];
  if (results && daily) {
    const all = standings(results, daily);
    const row = all.find((r) => r.uid === uid);
    if (row) overall = { row, of: all.length };
    games = boards
      .filter((b) => b.id !== 'overall')
      .map((b) => {
        const list = standings(results, daily, b.id);
        const r = list.find((x) => x.uid === uid);
        return r ? { board: b, row: r, of: list.length } : null;
      })
      .filter((g): g is { board: Board; row: StandingRow; of: number } => !!g)
      .sort((a, b) => b.row.games - a.row.games || b.row.points - a.row.points || a.board.label.localeCompare(b.board.label));
  }
  const played = overall?.row.games ?? 0;
  const wins = overall?.row.wins ?? 0;
  const solved = games.filter((g) => DAILY_GAMES.includes(g.board.id)).reduce((s, g) => s + g.row.wins, 0);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet card player-stats" role="dialog" aria-modal="true" aria-label={`${name} stats`} onClick={(e) => e.stopPropagation()}>
        <button className="sheet-close link" onClick={onClose} aria-label="Close">✕</button>
        <h3>
          <small>{isMe ? 'Your stats' : 'Player stats'}</small>
          {name}
        </h3>
        {(titles.length > 0 || streak > 1) && (
          <div className="ps-badges">
            {titles.length > 0 && (
              <span className="ps-badge" title={titles.map((t) => `${monthName(t.month)} ${t.month.slice(0, 4)}`).join(', ')}>
                🏆 {titles.length === 1 ? `${monthName(titles[0].month)} champion` : `${titles.length}× champion`}
              </span>
            )}
            {streak > 1 && <span className="ps-badge">🔥 {streak}-day Dailies streak</span>}
          </div>
        )}
        <div className="chips">
          {months.map((m) => (
            <button key={m} className={month === m ? 'chip on' : 'chip'} onClick={() => setMonth(m)}>
              {monthName(m)}
            </button>
          ))}
        </div>
        {!results || !daily ? (
          <Loading text="Loading" />
        ) : !overall ? (
          <p className="hint">{isMe ? "You haven't" : `${name} hasn't`} played any scored games in {monthName(month)} yet.</p>
        ) : (
          <>
            <div className="ps-tiles">
              <div className="ps-tile">
                <b>{ordinal(overall.row.place)}</b>
                <small>of {overall.of}</small>
              </div>
              <div className="ps-tile">
                <b>{overall.row.points}</b>
                <small>points</small>
              </div>
              <div className="ps-tile">
                <b>{played}</b>
                <small>{played === 1 ? 'game' : 'games'}</small>
              </div>
              <div className="ps-tile">
                <b>{wins}</b>
                <small>{wins === 1 ? 'win' : 'wins'}</small>
              </div>
            </div>
            <h4>By game</h4>
            <ul className="ps-games">
              {games.map(({ board, row, of }) => {
                const daily = DAILY_GAMES.includes(board.id);
                return (
                  <li key={board.id}>
                    <span className="ps-game">
                      {board.label}
                      <small className="hint">
                        {row.games} {daily ? (row.games === 1 ? 'day' : 'days') : row.games === 1 ? 'game' : 'games'}
                        {row.wins ? ` · ${row.wins} ${winWord(board.id, row.wins)}` : ''} · {ordinal(row.place)} of {of}
                      </small>
                    </span>
                    <span className="pts">{row.points}</span>
                  </li>
                );
              })}
            </ul>
            <p className="hint ps-note">
              Wins are 1st places in anytime games{solved ? ` (plus ${solved} Dailies solved)` : ''}. Only the best {DAILY_GAME_CAP} anytime games a day count toward Overall, so game points can add up to more.
            </p>
          </>
        )}
        <button className="primary" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}
