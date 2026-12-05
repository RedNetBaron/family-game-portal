import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { familyDay, familyMonth, previousDay, previousMonth } from '../../functions/shared/scoring.js';
import { db } from './firebase';
import { useNow } from './useNow';
import { dailyDocId } from './dailies';
import { dailiesFor } from '../../functions/shared/schedule.js';

/**
 * Dailies streak: how many days in a row someone has played at least one of
 * the Dailies (whichever are on that day). A streak is still
 * alive today if they played yesterday; it ends after a full day off.
 */
export type Streak = { days: number; today: boolean };

/** Counts back from today through a set of 'YYYY-MM-DD' days played. */
export function streakFrom(played: Set<string>, today: string): Streak {
  const playedToday = played.has(today);
  let d = playedToday ? today : previousDay(today);
  let days = 0;
  while (played.has(d)) {
    days++;
    d = previousDay(d);
  }
  return { days, today: playedToday };
}

/** The dailyScores document ids for one person on one day, one per Daily. */
// Before the weekly schedule, Word, Target, Ladder (and Cubes) were on every day.
const ALWAYS_BEFORE = ['dailyWord', 'dailyTarget', 'dailyLadder', 'dailyCubes'];
const idsFor = (day: string, uid: string) => [...new Set([...ALWAYS_BEFORE, ...dailiesFor(day)])].map((g) => dailyDocId(g, day, uid));

const WINDOW = 14;

/** This member's own Dailies streak. Looks at a couple of weeks at a time, so it needs no special index. */
export function useMyStreak(uid: string): Streak | null {
  const now = useNow(60_000);
  const today = familyDay(now);
  const [streak, setStreak] = useState<Streak | null>(null);
  // Re-check when today's plays change (someone finishes a Daily).
  const [bump, setBump] = useState(0);
  useEffect(() => {
    const stops = idsFor(today, uid).map((id) => onSnapshot(doc(db, 'dailyScores', id), () => setBump((b) => b + 1), () => undefined));
    return () => stops.forEach((s) => s());
  }, [today, uid]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const played = new Set<string>();
      let day = today;
      for (let round = 0; round < 26; round++) {
        const days: string[] = [];
        for (let i = 0; i < WINDOW; i++) {
          days.push(day);
          day = previousDay(day);
        }
        const hits = await Promise.all(
          days.map(async (d) => {
            const snaps = await Promise.all(idsFor(d, uid).map((id) => getDoc(doc(db, 'dailyScores', id)).catch(() => null)));
            return snaps.some((s) => s?.exists()) ? d : null;
          }),
        );
        hits.forEach((d) => d && played.add(d));
        // Stop once there's a gap (today itself may still be unplayed).
        if (days.some((d) => d !== today && !played.has(d))) break;
      }
      if (!cancelled) setStreak(streakFrom(played, today));
    })();
    return () => {
      cancelled = true;
    };
  }, [today, uid, bump]);
  return streak;
}

/** Everyone's Dailies streaks (from this month and last month's plays), longest first. */
export function useFamilyStreaks(): { uid: string; name: string; days: number; today: boolean }[] | null {
  const now = useNow(60_000);
  const today = familyDay(now);
  const month = familyMonth(now);
  const [rows, setRows] = useState<{ uid: string; name: string; day: string }[] | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'dailyScores'), where('month', 'in', [month, previousMonth(month)])),
        (s) => setRows(s.docs.map((d) => d.data() as { uid: string; name: string; day: string })),
        () => setRows([]),
      ),
    [month],
  );
  if (!rows) return null;
  const byUid = new Map<string, { name: string; days: Set<string> }>();
  for (const r of rows) {
    const p = byUid.get(r.uid) ?? { name: r.name, days: new Set<string>() };
    p.days.add(r.day);
    byUid.set(r.uid, p);
  }
  return [...byUid.entries()]
    .map(([uid, p]) => ({ uid, name: p.name, ...streakFrom(p.days, today) }))
    .filter((s) => s.days > 1)
    .sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
}
