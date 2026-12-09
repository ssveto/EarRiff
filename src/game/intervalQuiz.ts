import { intervalName } from './progress';
import type { MelodyNote } from '../types/riff';

export type IntervalDirection = 'up' | 'down';

export interface QuizConfig {
  semitones: readonly number[];
  direction: IntervalDirection;
}

export interface QuizQuestion {
  /** Signed distance: negative when descending. */
  semitones: number;
  rootMidi: number;
  targetMidi: number;
}

export interface QuizChoice {
  semitones: number;
  label: string;
}

/** Pleasant starting set: M2, M3, P4, P5, P8. */
export const DEFAULT_INTERVALS: readonly number[] = [2, 4, 5, 7, 12];
export const ALL_INTERVALS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export const QUIZ_TEMPO = 120;
const LOW_MIDI = 51; // E♭3
const HIGH_MIDI = 84; // C6

export function validateIntervals(semitones: readonly number[]): number[] {
  return [...new Set(semitones)]
    .filter((value) => Number.isInteger(value) && value >= 1 && value <= 12)
    .sort((a, b) => a - b);
}

export function quizChoices(config: Pick<QuizConfig, 'semitones'>): QuizChoice[] {
  return validateIntervals(config.semitones).map((semitones) => ({
    semitones,
    label: intervalName(semitones),
  }));
}

/**
 * Pick an interval and a root that keeps both notes inside a comfortable
 * keyboard range. `previous` is avoided when there is another option, so the
 * same sound does not repeat back to back.
 */
export function pickQuestion(
  config: QuizConfig,
  random: () => number = Math.random,
  previous: QuizQuestion | null = null,
): QuizQuestion | null {
  const choices = quizChoices(config);
  if (choices.length === 0) return null;

  let pool = choices;
  if (choices.length > 1 && previous) {
    const withoutPrevious = choices.filter(
      (choice) => choice.semitones !== Math.abs(previous.semitones),
    );
    if (withoutPrevious.length > 0) pool = withoutPrevious;
  }

  const choice = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  const semitones = config.direction === 'down' ? -choice.semitones : choice.semitones;

  const span = HIGH_MIDI - LOW_MIDI + 1;
  let root = LOW_MIDI + Math.floor(random() * span);
  if (root + semitones > HIGH_MIDI) root = HIGH_MIDI - semitones;
  if (root + semitones < LOW_MIDI) root = LOW_MIDI - semitones;

  return { semitones, rootMidi: root, targetMidi: root + semitones };
}

/** The answer a player should choose for this question. */
export function correctChoice(question: QuizQuestion): number {
  return Math.abs(question.semitones);
}

export function isCorrect(question: QuizQuestion, guess: number): boolean {
  return correctChoice(question) === guess;
}

/** Root then target, spaced so the interval is audible as two events. */
export function questionNotes(question: QuizQuestion): MelodyNote[] {
  return [
    { midi: question.rootMidi, startTicks: 0, durationTicks: 480, phrase: 1 },
    { midi: question.targetMidi, startTicks: 720, durationTicks: 720, phrase: 1 },
  ];
}
