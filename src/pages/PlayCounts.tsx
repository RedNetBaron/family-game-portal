import { httpsCallable } from 'firebase/functions';
import { useEffect, useState } from 'react';
import { familyMonth, GAME_LABELS, monthName, previousMonth } from '../../functions/shared/scoring.js';
import { functions } from '../lib/firebase';
import { useIsAdmin } from '../lib/useIsAdmin';
import type { Member } from '../lib/useMember';
import { Loading } from '../components/Loading';

type Row = {
  type: string;
  plays: number;
  games: number;
  players: number;
  modes: Record<string, number>;
  gameModes: Record<string, number>;
  months: Record<string, number>;
  firstAt: number | null;
  lastAt: number | null;
};

const load = httpsCallable<void, { rows: Row[]; since: number | null }>(functions, 'playCounts');

const label = (type: string) =>
  (GAME_LABELS as Record<string, string>)[type] ?? type.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const icon = (type: string) => `/icons/${type.replace(/([A-Z])/g, '-$1').toLowerCase()}.png`;
const day = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Chicago' });
const s = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Admin only: how many times each game has been played, to help decide what to retire. */
export function PlayCounts({ member }: { member: Member }) {
  const admin = useIsAdmin(member);
  const thisMonth = familyMonth(Date.now());
  const [period, setPeriod] = useState<'all' | string>('all');
  const [data, setData] = useState<{ rows: Row[]; since: number | null } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!admin) return;
    load()
      .then((r) => setData(r.data))
      .catch((e) => setError(e?.code === 'functions/permission-denied' ? 'Only the family admin can see play counts.' : "Couldn't load play counts. Try again in a moment."));
  }, [admin]);

  if (!admin) {
    return (
      <section className="scores">
        <h2 className="menu-title">Play counts</h2>
        <p className="hint">Only the family admin can see play counts.</p>
      </section>
    );
  }

  const byType = new Map((data?.rows ?? []).map((r) => [r.type, r]));
  const types = [...new Set([...Object.keys(GAME_LABELS), ...byType.keys()])];
  const count = (r: Row | undefined) => (!r ? 0 : period === 'all' ? r.plays : r.months[period] ?? 0);
  const rows = types
    .map((t) => ({ type: t, row: byType.get(t), n: count(byType.get(t)) }))
    .sort((a, b) => b.n - a.n || label(a.type).localeCompare(label(b.type)));
  const total = rows.reduce((sum, r) => sum + r.n, 0);
  const periods = ['all', thisMonth, previousMonth(thisMonth)];

  return (
    <section className="scores play-counts">
      <h2 className="menu-title">📊 Play counts</h2>
      <p className="hint">
        One play = one person playing one game or daily puzzle. Least played games are at the bottom. Only you can see this page.
      </p>
      <div className="chips">
        {periods.map((p) => (
          <button key={p} className={period === p ? 'chip on' : 'chip'} onClick={() => setPeriod(p)}>
            {p === 'all' ? 'All time' : monthName(p)}
          </button>
        ))}
      </div>
      {error ? (
        <p className="error">{error}</p>
      ) : !data ? (
        <Loading text="Counting games (the first time can take a minute)" slowAfter={60000} />
      ) : (
        <div className="card">
          <ul className="pc-list">
            {rows.map(({ type, row, n }) => (
              <li key={type} className={n === 0 ? 'none' : ''}>
                <img src={icon(type)} alt="" width="40" height="40" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
                <span className="who">
                  <strong>{label(type)}</strong>
                  <small className="hint">
                    {!row || !row.plays
                      ? 'Never played'
                      : [
                          row.modes.daily ? s(row.gameModes.daily ?? 0, 'day') : s(row.games, 'game'),
                          s(row.players, 'player'),
                          row.modes.live ? `${row.modes.live} live` : '',
                          row.modes.turns ? `${row.modes.turns} take turns` : '',
                          row.modes.solo ? `${row.modes.solo} practice` : '',
                          row.lastAt ? `last ${day(row.lastAt)}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                  </small>
                </span>
                <span className="pts">{n}</span>
              </li>
            ))}
          </ul>
          <p className="hint pc-total">
            {s(total, 'play')} {period === 'all' ? 'in all' : `in ${monthName(period)}`}
            {data.since ? `. Past games were added up on ${day(data.since)}.` : '.'}
          </p>
        </div>
      )}
    </section>
  );
}
