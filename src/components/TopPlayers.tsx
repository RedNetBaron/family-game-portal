import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { DAILY_GAMES, familyMonth, GAME_LABELS, monthName, standings, type DailyScore, type GameResult, type StandingRow } from '../../functions/shared/scoring.js';
import { auth, db } from '../lib/firebase';
import { Loading } from './Loading';

const TOP = 5;

/** A game's page address key (letter-grid) to its Scoreboard board id (letterGrid). */
export const boardOf = (pageKey: string) => pageKey.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

/** 🏆 button for a game's header: opens this month's top 5 on that game. */
export function TopPlayersButton({ game }: { game: string }) {
  const [open, setOpen] = useState(false);
  const board = boardOf(game);
  if (!(board in GAME_LABELS)) return null;
  return (
    <>
      <button type="button" className="howto-btn top-btn" onClick={() => setOpen(true)} aria-label="Top 5 players this month" title="Top 5 this month">
        <span aria-hidden="true">🏆</span>
      </button>
      {open && <TopPlayersSheet board={board} icon={`/icons/${game}.png`} onClose={() => setOpen(false)} />}
    </>
  );
}

function useBoard(board: string, month: string) {
  const [rows, setRows] = useState<StandingRow[] | null>(null);
  useEffect(() => {
    setRows(null);
    const daily = DAILY_GAMES.includes(board);
    // Same data and math as the Scoreboard, for this one game.
    const ref = daily ? query(collection(db, 'dailyScores'), where('month', '==', month)) : query(collection(db, 'results'), where('month', '==', month));
    return onSnapshot(
      ref,
      (s) => {
        const docs = s.docs.map((d) => d.data());
        setRows(daily ? standings([], docs as DailyScore[], board) : standings(docs as GameResult[], [], board));
      },
      () => setRows([]),
    );
  }, [board, month]);
  return rows;
}

function TopPlayersSheet({ board, icon, onClose }: { board: string; icon: string; onClose: () => void }) {
  const month = familyMonth(Date.now());
  const rows = useBoard(board, month);
  const me = auth.currentUser?.uid;
  const daily = DAILY_GAMES.includes(board);
  const label = GAME_LABELS[board as keyof typeof GAME_LABELS];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const top = rows?.filter((r, i) => i < TOP || (r.place <= TOP && r.place === rows[TOP - 1]?.place)) ?? [];
  const mine = rows?.find((r) => r.uid === me);
  const unit = (n: number) => (daily ? (n === 1 ? 'day' : 'days') : n === 1 ? 'game' : 'games');
  const wins = (n: number) => (board === 'dailyWord' ? 'solved' : board === 'dailyTarget' ? 'bullseye' : n === 1 ? 'win' : 'wins');

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet card howto top-players" role="dialog" aria-modal="true" aria-label={`Top ${TOP} in ${label} this month`} onClick={(e) => e.stopPropagation()}>
        <h3 className="with-icon">
          <img src={icon} alt="" width="48" height="48" />
          <span>
            <small>Top {TOP} · {monthName(month)}</small>
            {label}
          </span>
        </h3>
        {!rows ? (
          <Loading text="Loading" />
        ) : !rows.length ? (
          <p className="hint">Nobody has scored in {label} yet this month. Play a game to take the top spot!</p>
        ) : (
          <ol className="lg-standings">
            {top.map((r) => (
              <li key={r.uid} className={r.uid === me ? 'me' : ''}>
                <span className="place">{r.place === 1 ? '🥇' : r.place === 2 ? '🥈' : r.place === 3 ? '🥉' : `${r.place}.`}</span>
                <span className="who">
                  {r.name}{' '}
                  <small className="hint">
                    {r.games} {unit(r.games)}
                    {r.wins ? ` · ${r.wins} ${wins(r.wins)}` : ''}
                  </small>
                </span>
                <span className="pts">{r.points}</span>
              </li>
            ))}
          </ol>
        )}
        {mine && !top.includes(mine) && (
          <p className="hint center-text">
            You're {ordinal(mine.place)} of {rows!.length} with {mine.points} {mine.points === 1 ? 'point' : 'points'}.
          </p>
        )}
        <button className="primary wide" onClick={onClose}>
          Close
        </button>
        <p className="hint center-text">
          Points for this game only. <a href="#/scores" onClick={onClose}>See the full Scoreboard</a>
        </p>
      </div>
    </div>
  );
}

function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
}
