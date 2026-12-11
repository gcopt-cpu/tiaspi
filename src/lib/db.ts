/** Local-first storage in IndexedDB via Dexie (BRIEF.md 11). Nothing leaves the device. */
import Dexie, { type EntityTable } from "dexie";
import type { StoredCard } from "./srs";
import type { ReviewDecision } from "./content-types";

export interface CardRow { itemId: string; card: StoredCard; updatedAt: string }
export interface ProgressRow { lessonId: string; completedAt: string; correct: number; total: number }
export interface DayRow { day: string; xp: number }
export interface ReviewRow extends ReviewDecision { id?: number; reviewer: string }
/** A take kept by the recording studio, stored in this browser until it reaches content/audio/incoming. */
export interface TakeRow {
  id: string;
  target_id: string;
  target_kind: "letter" | "word" | "mark" | "sentence" | "liturgy" | "conversation";
  speaker_id: string;
  system: "greco_bohairic" | "old_bohairic";
  speed: "normal" | "slow";
  origin: "studio" | "archive";
  archive?: { file: string; start: number; end: number };
  wav: Blob;
  duration: number;
  created: string;
  /** where the take went: written by the local server, downloaded, or only kept here */
  sent: "server" | "download" | "no";
  /** word start times from the timing tool */
  starts?: number[];
}

class TiaspiDB extends Dexie {
  cards!: EntityTable<CardRow, "itemId">;
  progress!: EntityTable<ProgressRow, "lessonId">;
  days!: EntityTable<DayRow, "day">;
  reviews!: EntityTable<ReviewRow, "id">;
  takes!: EntityTable<TakeRow, "id">;
  constructor() {
    super("tiaspi");
    this.version(1).stores({ cards: "itemId", progress: "lessonId", days: "day", reviews: "++id, item_id, reviewer" });
    this.version(2).stores({ takes: "id, target_id, speaker_id" });
  }
}

let instance: TiaspiDB | null = null;
export function db(): TiaspiDB {
  if (!instance) instance = new TiaspiDB();
  return instance;
}

export function today(d = new Date()): string {
  return d.toLocaleDateString("en-CA"); // YYYY-MM-DD in local time
}

export const FREEZE_EVERY = 7;
export const MAX_FREEZES = 2;

export interface StreakState {
  /** consecutive days counted, ending today (or yesterday if today has no practice yet) */
  streak: number;
  /** freezes held now */
  freezes: number;
  /** days that a freeze covered, oldest first */
  frozen: string[];
}

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return today(d);
}

/**
 * Streak with freezes (BRIEF.md 8): every 7 practice days in a row earns a freeze (at most 2 held).
 * A missed day uses a freeze automatically; with none left, the streak starts again.
 */
export function streakState(practiceDays: string[], now = new Date()): StreakState {
  const days = [...new Set(practiceDays)].sort();
  if (days.length === 0) return { streak: 0, freezes: 0, frozen: [] };
  const end = today(now);
  let streak = 0;
  let run = 0;
  let freezes = 0;
  let frozen: string[] = [];
  const set = new Set(days);
  for (let d = days[0]; d <= end; d = addDays(d, 1)) {
    if (set.has(d)) {
      streak++;
      run++;
      if (run % FREEZE_EVERY === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
    } else if (d === end) {
      // today without practice yet does not break anything
    } else if (freezes > 0) {
      freezes--;
      frozen = [...frozen, d];
      run = 0;
    } else {
      streak = 0;
      run = 0;
      frozen = [];
    }
  }
  return { streak, freezes, frozen };
}

/** Kept for callers that only need the number. */
export function streakFrom(days: string[], now = new Date()): number {
  return streakState(days, now).streak;
}
