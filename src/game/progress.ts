import { measureTicks, tonicTriad } from '../music/theory';
import type { MelodyNote, Riff } from '../types/riff';

/**
 * Local-only practice history. It stores aggregates, never a per-note log, so
 * the device stays the only place the data exists and the file stays small.
 */
export interface PracticeDay {
  /** Completed runs that day. */
  runs: number;
  /** Target notes solved that day (the anchor is excluded). */
  notes: number;
  /** Of `notes`, how many were solved on the first guess. */
  firstTry: number;
  /** Interval-quiz answers that day. */
  quiz: number;
}

export interface IntervalStat {
  attempts: number;
  firstTry: number;
}

export interface PracticeHistory {
  version: 1;
  runs: number;
  notes: number;
  firstTry: number;
  /** Keyed by local calendar day, YYYY-MM-DD. */
  days: Record<string, PracticeDay>;
  /** Keyed by signed semitone distance, e.g. "7" or "-3". */
  intervals: Record<string, IntervalStat>;
  /** Absolute-pitch stats, keyed by pitch class "0" through "11". */
  pitches: Record<string, IntervalStat>;
  lastPracticedAt: string | null;
}

export interface IntervalSummary {
  semitones: number;
  label: string;
  attempts: number;
  firstTry: number;
  accuracy: number;
}

const DAY_WINDOW = 180;
const MIN_DRILL_ATTEMPTS = 2;

const INTERVAL_NAMES = [
  'unison',
  'm2',
  'M2',
  'm3',
  'M3',
  'P4',
  'tritone',
  'P5',
  'm6',
  'M6',
  'm7',
  'M7',
] as const;

export function emptyHistory(): PracticeHistory {
  return {
    version: 1,
    runs: 0,
    notes: 0,
    firstTry: 0,
    days: {},
    intervals: {},
    pitches: {},
    lastPracticedAt: null,
  };
}

/** Local calendar day, not UTC: a late-night session belongs to that evening. */
export function dayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

/** Rebuild a trustworthy history from whatever was in storage. */
export function sanitizeHistory(raw: unknown): PracticeHistory {
  const history = emptyHistory();
  if (!isRecord(raw)) return history;

  history.runs = count(raw.runs);
  history.notes = count(raw.notes);
  history.firstTry = count(raw.firstTry);
  history.lastPracticedAt = typeof raw.lastPracticedAt === 'string' ? raw.lastPracticedAt : null;

  if (isRecord(raw.days)) {
    for (const [key, value] of Object.entries(raw.days)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !isRecord(value)) continue;
      history.days[key] = {
        runs: count(value.runs),
        notes: count(value.notes),
        firstTry: count(value.firstTry),
        quiz: count(value.quiz),
      };
    }
  }

  if (isRecord(raw.intervals)) {
    for (const [key, value] of Object.entries(raw.intervals)) {
      if (!/^-?\d{1,3}$/.test(key) || !isRecord(value)) continue;
      const attempts = count(value.attempts);
      if (attempts === 0) continue;
      history.intervals[key] = {
        attempts,
        firstTry: Math.min(attempts, count(value.firstTry)),
      };
    }
  }

  if (isRecord(raw.pitches)) {
    for (const [key, value] of Object.entries(raw.pitches)) {
      if (!/^\d{1,2}$/.test(key) || Number(key) > 11 || !isRecord(value)) continue;
      const attempts = count(value.attempts);
      if (attempts === 0) continue;
      history.pitches[key] = {
        attempts,
        firstTry: Math.min(attempts, count(value.firstTry)),
      };
    }
  }

  return pruneHistory(history);
}

function pruneHistory(history: PracticeHistory): PracticeHistory {
  const keys = Object.keys(history.days).sort();
  if (keys.length <= DAY_WINDOW) return history;
  const kept: Record<string, PracticeDay> = {};
  for (const key of keys.slice(-DAY_WINDOW)) kept[key] = history.days[key];
  return { ...history, days: kept };
}

export interface RecordRunInput {
  completedAt: Date;
  /** Index-aligned with `melody.slice(1)`: first guess was correct. */
  firstTryByNote: readonly boolean[];
  melody: readonly MelodyNote[];
  completed: boolean;
}

/**
 * Fold one finished run into the history. Incomplete runs are ignored: a
 * half-played riff is not evidence that an interval is weak.
 */
export function recordRun(history: PracticeHistory, input: RecordRunInput): PracticeHistory {
  if (!input.completed) return history;

  const day = dayKey(input.completedAt);
  const previousDay = history.days[day] ?? { runs: 0, notes: 0, firstTry: 0, quiz: 0 };
  const intervals = { ...history.intervals };

  let notes = 0;
  let firstTry = 0;
  for (let index = 1; index < input.melody.length; index += 1) {
    const hit = input.firstTryByNote[index - 1] === true;
    notes += 1;
    if (hit) firstTry += 1;

    const semitones = input.melody[index].midi - input.melody[index - 1].midi;
    if (semitones === 0) continue;
    const key = String(semitones);
    const previous = intervals[key] ?? { attempts: 0, firstTry: 0 };
    intervals[key] = {
      attempts: previous.attempts + 1,
      firstTry: previous.firstTry + (hit ? 1 : 0),
    };
  }

  return pruneHistory({
    ...history,
    version: 1,
    runs: history.runs + 1,
    notes: history.notes + notes,
    firstTry: history.firstTry + firstTry,
    days: {
      ...history.days,
      [day]: {
        runs: previousDay.runs + 1,
        notes: previousDay.notes + notes,
        firstTry: previousDay.firstTry + firstTry,
        quiz: previousDay.quiz,
      },
    },
    intervals,
    lastPracticedAt: input.completedAt.toISOString(),
  });
}

/** Consecutive days practised, allowing today to be still unplayed. */
export function practiceStreak(history: PracticeHistory, now = new Date()): number {  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!history.days[dayKey(cursor)]) cursor.setDate(cursor.getDate() - 1);

  let streak = 0;
  while (history.days[dayKey(cursor)]) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/**
 * Fold one interval-quiz answer into the same per-interval stats used by the
 * riff drills. Notes/runs stay untouched so riff accuracy is not diluted.
 */
export function recordQuizAnswer(
  history: PracticeHistory,
  semitones: number,
  correct: boolean,
  at = new Date(),
): PracticeHistory {
  const distance = Math.round(semitones);
  if (distance === 0) return history;

  const day = dayKey(at);
  const previousDay = history.days[day] ?? { runs: 0, notes: 0, firstTry: 0, quiz: 0 };
  const key = String(distance);
  const previous = history.intervals[key] ?? { attempts: 0, firstTry: 0 };

  return {
    ...history,
    days: {
      ...history.days,
      [day]: { ...previousDay, quiz: previousDay.quiz + 1 },
    },
    intervals: {
      ...history.intervals,
      [key]: {
        attempts: previous.attempts + 1,
        firstTry: previous.firstTry + (correct ? 1 : 0),
      },
    },
    lastPracticedAt: at.toISOString(),
  };
}

/**
 * Fold one absolute-pitch answer into the pitch-class stats. Like the interval
 * quiz, this counts toward the day's practice but not riff accuracy.
 */
export function recordPitchAnswer(
  history: PracticeHistory,
  pitchClass: number,
  correct: boolean,
  at = new Date(),
): PracticeHistory {
  const key = String(((Math.round(pitchClass) % 12) + 12) % 12);
  const day = dayKey(at);
  const previousDay = history.days[day] ?? { runs: 0, notes: 0, firstTry: 0, quiz: 0 };
  const previous = history.pitches[key] ?? { attempts: 0, firstTry: 0 };

  return {
    ...history,
    days: {
      ...history.days,
      [day]: { ...previousDay, quiz: previousDay.quiz + 1 },
    },
    pitches: {
      ...history.pitches,
      [key]: {
        attempts: previous.attempts + 1,
        firstTry: previous.firstTry + (correct ? 1 : 0),
      },
    },
    lastPracticedAt: at.toISOString(),
  };
}

/** Interval name without direction, e.g. "M3" or "M2+1 oct". */
export function intervalName(semitones: number): string {  const size = Math.abs(semitones);
  if (size === 0) return 'unison';

  const octaves = Math.floor(size / 12);
  const simple = size % 12;
  if (simple === 0) return `P${8 * octaves}`;
  const base = INTERVAL_NAMES[simple];
  return octaves === 0 ? base : `${base}+${octaves} oct`;
}

/** Human-readable interval name, including the direction. */
export function intervalLabel(semitones: number): string {
  if (semitones === 0) return 'unison';
  return `${semitones < 0 ? 'down' : 'up'} ${intervalName(semitones)}`;
}

export function intervalAccuracy(stat: IntervalStat): number {
  return stat.attempts > 0 ? Math.round((stat.firstTry / stat.attempts) * 100) : 0;
}

/** Weakest intervals with enough evidence to be worth drilling. */
export function weakIntervals(
  history: PracticeHistory,
  options: { minAttempts?: number; limit?: number } = {},
): IntervalSummary[] {
  const minAttempts = options.minAttempts ?? MIN_DRILL_ATTEMPTS;
  const limit = options.limit ?? 3;
  return Object.entries(history.intervals)
    .map(([key, stat]) => ({
      semitones: Number(key),
      label: intervalLabel(Number(key)),
      attempts: stat.attempts,
      firstTry: stat.firstTry,
      accuracy: intervalAccuracy(stat),
    }))
    .filter((entry) => entry.attempts >= minAttempts)
    .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts)
    .slice(0, limit);
}

/** Fallback drills shown before the player has enough data. */
export function starterIntervals(): number[] {
  return [2, 4, 5, 7];
}

function expandRange(notes: readonly MelodyNote[]): { lowestMidi: number; highestMidi: number } {
  const low = Math.min(...notes.map((note) => note.midi));
  const high = Math.max(...notes.map((note) => note.midi));
  let lowest = low;
  let highest = high;
  // The keyboard window must be at least 7 semitones and at most 19.
  while (highest - lowest < 7) {
    if (highest < 127) highest += 1;
    else if (lowest > 0) lowest -= 1;
    else break;
  }
  while (highest - lowest > 19) {
    if (highest > low) highest -= 1;
    else if (lowest < high) lowest += 1;
    else break;
  }
  return { lowestMidi: lowest, highestMidi: highest };
}

/**
 * A short riff that repeats one interval in context, so the drill uses the same
 * ear-first loop as real material instead of a separate quiz screen.
 */
export function buildIntervalDrill(semitones: number): Riff | null {
  const distance = Math.round(semitones);
  if (distance === 0 || Math.abs(distance) > 12) return null;

  const anchor = distance > 0 ? 60 : 60 + Math.abs(distance);
  const target = anchor + distance;
  const melody: MelodyNote[] = [];
  for (let index = 0; index < 8; index += 1) {
    melody.push({
      midi: index % 2 === 0 ? anchor : target,
      startTicks: index * 480,
      durationTicks: 480,
      phrase: index < 4 ? 1 : 2,
    });
  }

  const triad = tonicTriad('C', 3) ?? { symbol: 'C', midis: [48, 52, 55] };
  const measure = measureTicks('4/4');
  const label = intervalLabel(distance);
  const total = melody[melody.length - 1].startTicks + melody[melody.length - 1].durationTicks;
  const chords = [];
  for (let start = 0; start < total; start += measure) {
    chords.push({ startTicks: start, durationTicks: measure, symbol: triad.symbol, midis: [...triad.midis] });
  }

  return {
    id: `interval-drill-${distance}`,
    title: `Interval drill: ${label}`,
    composer: 'EarRiff drill',
    clef: 'treble',
    keySignature: 'C',
    timeSignature: '4/4',
    tempoBpm: 96,
    keyboardRange: expandRange(melody),
    instrument: 'piano_grand',
    melody,
    accompaniment: { chords, pattern: 'block' },
  };
}

/** The interval a drill riff is teaching, recovered from its id. */
export function drillInterval(riff: Riff): number | null {
  const match = /^interval-drill-(-?\d+)$/.exec(riff.id);
  return match ? Number(match[1]) : null;
}
