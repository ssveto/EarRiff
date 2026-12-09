import { describe, expect, it } from 'vitest';
import {
  ALL_INTERVALS,
  DEFAULT_INTERVALS,
  correctChoice,
  isCorrect,
  pickQuestion,
  questionNotes,
  quizChoices,
  validateIntervals,
  type QuizConfig,
  type QuizQuestion,
} from '../src/game/intervalQuiz';

function sequence(values: readonly number[]): () => number {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)] ?? 0;
}

describe('interval quiz', () => {
  it('sorts, de-duplicates, and filters the configured intervals', () => {
    expect(validateIntervals([7, 2, 7, 0, 13, 4.5, 12])).toEqual([2, 7, 12]);
    expect(quizChoices({ semitones: [7, 2] })).toEqual([
      { semitones: 2, label: 'M2' },
      { semitones: 7, label: 'P5' },
    ]);
    expect(quizChoices({ semitones: [] })).toEqual([]);
  });

  it('picks the requested interval and keeps both notes in range', () => {
    const up: QuizConfig = { semitones: [12], direction: 'up' };
    const question = pickQuestion(up, sequence([0, 0.99]));
    expect(question).toMatchObject({ semitones: 12 });
    expect(question).not.toBeNull();
    expect(question!.targetMidi).toBeLessThanOrEqual(84);
    expect(question!.targetMidi - question!.rootMidi).toBe(12);

    const down: QuizConfig = { semitones: [12], direction: 'down' };
    const descending = pickQuestion(down, sequence([0, 0]));
    expect(descending).toMatchObject({ semitones: -12 });
    expect(descending!.targetMidi).toBeGreaterThanOrEqual(51);
  });

  it('avoids repeating the previous interval when another is available', () => {
    const config: QuizConfig = { semitones: [2, 7], direction: 'up' };
    const previous: QuizQuestion = { semitones: 7, rootMidi: 60, targetMidi: 67 };
    for (let run = 0; run < 5; run += 1) {
      const next = pickQuestion(config, Math.random, previous);
      expect(next?.semitones).toBe(2);
    }
  });

  it('still repeats when the previous interval is the only option', () => {
    const config: QuizConfig = { semitones: [7], direction: 'up' };
    const previous: QuizQuestion = { semitones: 7, rootMidi: 60, targetMidi: 67 };
    expect(pickQuestion(config, sequence([0, 0.5]), previous)?.semitones).toBe(7);
  });

  it('returns null when nothing is selected', () => {
    expect(pickQuestion({ semitones: [], direction: 'up' })).toBeNull();
  });

  it('checks answers by distance, not direction', () => {
    const question: QuizQuestion = { semitones: -4, rootMidi: 64, targetMidi: 60 };
    expect(correctChoice(question)).toBe(4);
    expect(isCorrect(question, 4)).toBe(true);
    expect(isCorrect(question, 5)).toBe(false);
  });

  it('plays the root first and the target second', () => {
    const notes = questionNotes({ semitones: 7, rootMidi: 60, targetMidi: 67 });
    expect(notes.map((note) => note.midi)).toEqual([60, 67]);
    expect(notes[0].startTicks).toBeLessThan(notes[1].startTicks);
    expect(notes[0].startTicks + notes[0].durationTicks).toBeLessThanOrEqual(notes[1].startTicks);
  });

  it('offers a beginner default and the full chromatic set', () => {
    expect(DEFAULT_INTERVALS).toEqual([2, 4, 5, 7, 12]);
    expect(ALL_INTERVALS).toHaveLength(12);
  });
});
