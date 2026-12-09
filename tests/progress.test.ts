import { describe, expect, it } from 'vitest';
import {
  buildIntervalDrill,
  dayKey,
  drillInterval,
  emptyHistory,
  intervalLabel,
  intervalName,
  practiceStreak,
  recordPitchAnswer,
  recordQuizAnswer,
  recordRun,
  sanitizeHistory,
  starterIntervals,
  weakIntervals,
  type PracticeHistory,
} from '../src/game/progress';
import { validateRiff } from '../src/music/validate';
import type { MelodyNote } from '../src/types/riff';

function notes(midis: readonly number[]): MelodyNote[] {
  return midis.map((midi, index) => ({
    midi,
    startTicks: index * 480,
    durationTicks: 480,
    phrase: index < 4 ? 1 : 2,
  }));
}

function run(history: PracticeHistory, midis: readonly number[], hits: readonly boolean[], date = new Date()) {
  return recordRun(history, {
    completedAt: date,
    firstTryByNote: hits,
    melody: notes(midis),
    completed: true,
  });
}

describe('practice history', () => {
  it('starts empty', () => {
    const history = emptyHistory();
    expect(history).toMatchObject({ runs: 0, notes: 0, firstTry: 0, lastPracticedAt: null });
    expect(practiceStreak(history)).toBe(0);
  });

  it('records a run against totals, the day, and each interval', () => {
    const history = run(emptyHistory(), [60, 62, 64, 67], [true, false, true], new Date(2026, 11, 9));
    expect(history.runs).toBe(1);
    expect(history.notes).toBe(3);
    expect(history.firstTry).toBe(2);
    expect(history.days['2026-12-09']).toEqual({ runs: 1, notes: 3, firstTry: 2, quiz: 0 });
    expect(history.intervals['2']).toEqual({ attempts: 2, firstTry: 1 });
    expect(history.intervals['3']).toEqual({ attempts: 1, firstTry: 1 });
    expect(new Date(history.lastPracticedAt ?? 0).getTime()).toBe(new Date(2026, 11, 9).getTime());
  });

  it('ignores repeated pitches for interval stats but still counts the note', () => {
    const history = run(emptyHistory(), [60, 60, 62], [true, false]);
    expect(history.notes).toBe(2);
    expect(history.intervals['0']).toBeUndefined();
    expect(history.intervals['2']).toEqual({ attempts: 1, firstTry: 0 });
  });

  it('does not record unfinished runs', () => {
    const history = recordRun(emptyHistory(), {
      completedAt: new Date(),
      firstTryByNote: [true],
      melody: notes([60, 62]),
      completed: false,
    });
    expect(history).toEqual(emptyHistory());
  });

  it('counts a streak across consecutive days and tolerates today being empty', () => {
    let history = emptyHistory();
    history = run(history, [60, 62], [true], new Date(2026, 11, 7));
    history = run(history, [60, 62], [true], new Date(2026, 11, 8));
    expect(practiceStreak(history, new Date(2026, 11, 9))).toBe(2);
    expect(practiceStreak(history, new Date(2026, 11, 8))).toBe(2);
    expect(practiceStreak(history, new Date(2026, 11, 10))).toBe(0);
  });

  it('ranks the least accurate interval first once there is evidence', () => {
    let history = emptyHistory();
    history = run(history, [60, 65, 70], [false, false]);
    history = run(history, [60, 65, 70], [true, false]);
    history = run(history, [60, 67, 74], [true, true]);

    const weak = weakIntervals(history);
    expect(weak[0]).toMatchObject({ semitones: 5, attempts: 4, accuracy: 25 });
    expect(weak[1]).toMatchObject({ semitones: 7, attempts: 2, accuracy: 100 });
    expect(weakIntervals(history, { minAttempts: 99 })).toEqual([]);
  });

  it('labels simple, descending, and compound intervals', () => {
    expect(intervalLabel(0)).toBe('unison');
    expect(intervalLabel(7)).toBe('up P5');
    expect(intervalLabel(-3)).toBe('down m3');
    expect(intervalLabel(12)).toBe('up P8');
    expect(intervalLabel(14)).toBe('up M2+1 oct');
    expect(intervalName(7)).toBe('P5');
    expect(intervalName(-12)).toBe('P8');
    expect(intervalName(0)).toBe('unison');
  });

  it('records quiz answers without touching riff totals', () => {
    let history = run(emptyHistory(), [60, 62, 64], [true, true], new Date(2026, 11, 9));
    const before = { runs: history.runs, notes: history.notes, firstTry: history.firstTry };

    history = recordQuizAnswer(history, -5, true, new Date(2026, 11, 9));
    history = recordQuizAnswer(history, -5, false, new Date(2026, 11, 9));

    expect({ runs: history.runs, notes: history.notes, firstTry: history.firstTry }).toEqual(before);
    expect(history.intervals['-5']).toEqual({ attempts: 2, firstTry: 1 });
    expect(history.days['2026-12-09']).toMatchObject({ runs: 1, quiz: 2 });
    expect(practiceStreak(history, new Date(2026, 11, 10))).toBe(1);
  });

  it('counts a quiz-only day toward the streak and preserves counts on a later run', () => {
    let history = recordQuizAnswer(emptyHistory(), 7, true, new Date(2026, 11, 8));
    expect(history.days['2026-12-08']).toEqual({ runs: 0, notes: 0, firstTry: 0, quiz: 1 });
    expect(practiceStreak(history, new Date(2026, 11, 8))).toBe(1);

    history = run(history, [60, 67], [true], new Date(2026, 11, 8));
    expect(history.days['2026-12-08']).toEqual({ runs: 1, notes: 1, firstTry: 1, quiz: 1 });
  });

  it('records absolute-pitch answers by pitch class', () => {
    let history = recordPitchAnswer(emptyHistory(), 6, true, new Date(2026, 11, 9));
    history = recordPitchAnswer(history, 6, false, new Date(2026, 11, 9));
    history = recordPitchAnswer(history, 13, true, new Date(2026, 11, 9));

    expect(history.pitches['6']).toEqual({ attempts: 2, firstTry: 1 });
    expect(history.pitches['1']).toEqual({ attempts: 1, firstTry: 1 });
    expect(history.notes).toBe(0);
    expect(history.days['2026-12-09']).toEqual({ runs: 0, notes: 0, firstTry: 0, quiz: 3 });
  });

  it('sanitises junk out of stored history', () => {
    const history = sanitizeHistory({
      version: 1,
      runs: 4.7,
      notes: -2,
      firstTry: 'lots',
      days: {
        '2026-12-09': { runs: 2, notes: 6, firstTry: 3 },
        nope: { runs: 1 },
      },
      intervals: {
        '5': { attempts: 3, firstTry: 9 },
        '0': { attempts: 0, firstTry: 0 },
        bad: { attempts: 2, firstTry: 1 },
      },
      pitches: {
        '4': { attempts: 2, firstTry: 1 },
        '12': { attempts: 5, firstTry: 5 },
        bad: { attempts: 2, firstTry: 1 },
      },
      lastPracticedAt: 42,
    });
    expect(history.runs).toBe(4);
    expect(history.notes).toBe(0);
    expect(history.firstTry).toBe(0);
    expect(Object.keys(history.days)).toEqual(['2026-12-09']);
    expect(history.days['2026-12-09']).toEqual({ runs: 2, notes: 6, firstTry: 3, quiz: 0 });
    expect(history.intervals['5']).toEqual({ attempts: 3, firstTry: 3 });
    expect(history.intervals['0']).toBeUndefined();
    expect(history.pitches['4']).toEqual({ attempts: 2, firstTry: 1 });
    expect(history.pitches['12']).toBeUndefined();
    expect(history.lastPracticedAt).toBeNull();
    expect(sanitizeHistory(null)).toEqual(emptyHistory());
  });

  it('formats local day keys without UTC drift', () => {
    expect(dayKey(new Date(2026, 0, 2, 23, 30))).toBe('2026-01-02');
    expect(dayKey(new Date(2026, 11, 31, 0, 5))).toBe('2026-12-31');
  });
});

describe('interval drills', () => {
  it('builds a valid riff that repeats one interval', () => {
    const riff = buildIntervalDrill(7);
    expect(riff).not.toBeNull();
    const result = validateRiff(riff);
    expect(result.errors).toEqual([]);
    expect(riff?.melody).toHaveLength(8);
    expect(riff?.melody.map((note) => note.midi)).toEqual([60, 67, 60, 67, 60, 67, 60, 67]);
    expect(new Set(riff?.melody.map((note) => note.phrase))).toEqual(new Set([1, 2]));
  });

  it('keeps a descending drill in a comfortable window', () => {
    const riff = buildIntervalDrill(-12);
    expect(riff).not.toBeNull();
    expect(validateRiff(riff).ok).toBe(true);
    expect(riff?.keyboardRange.lowestMidi).toBeLessThanOrEqual(60);
    expect(riff?.keyboardRange.highestMidi).toBeGreaterThanOrEqual(72);
  });

  it('rejects a unison or an interval past an octave', () => {
    expect(buildIntervalDrill(0)).toBeNull();
    expect(buildIntervalDrill(13)).toBeNull();
  });

  it('recovers the drilled interval from the riff id', () => {
    const riff = buildIntervalDrill(-5);
    expect(riff && drillInterval(riff)).toBe(-5);
    expect(drillInterval({ ...riff!, id: 'ode-to-joy-opening' })).toBeNull();
  });

  it('offers starter drills before there is history', () => {
    expect(starterIntervals()).toEqual([2, 4, 5, 7]);
  });
});
