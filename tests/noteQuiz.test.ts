import { describe, expect, it } from 'vitest';
import {
  ALL_PITCH_CLASSES,
  NATURAL_PITCH_CLASSES,
  NOTE_LABELS,
  isNoteCorrect,
  noteChoices,
  noteLabel,
  pickNoteQuestion,
} from '../src/game/noteQuiz';

function sequence(values: readonly number[]): () => number {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)] ?? 0;
}

describe('note quiz', () => {
  it('offers naturals or all twelve pitch classes', () => {
    expect(noteChoices('natural').map((choice) => choice.label)).toEqual([
      'C',
      'D',
      'E',
      'F',
      'G',
      'A',
      'B',
    ]);
    expect(noteChoices('chromatic')).toHaveLength(12);
    expect(NATURAL_PITCH_CLASSES).toEqual([0, 2, 4, 5, 7, 9, 11]);
    expect(ALL_PITCH_CLASSES).toHaveLength(12);
  });

  it('picks a matching midi note in octave 3 or 4', () => {
    const low = pickNoteQuestion('natural', sequence([0, 0]));
    expect(low).toEqual({ midi: 48, pitchClass: 0 });

    const high = pickNoteQuestion('natural', sequence([0, 0.9]));
    expect(high).toEqual({ midi: 60, pitchClass: 0 });

    expect(pickNoteQuestion('chromatic', sequence([0.99, 0.1]))).toMatchObject({ pitchClass: 11 });
  });

  it('avoids the previous pitch class when possible', () => {
    const previous = { midi: 60, pitchClass: 0 };
    for (let run = 0; run < 5; run += 1) {
      const question = pickNoteQuestion('natural', Math.random, previous);
      expect(question?.pitchClass).not.toBe(0);
    }
  });

  it('checks the pitch class, not the octave', () => {
    expect(isNoteCorrect({ midi: 60, pitchClass: 0 }, 0)).toBe(true);
    expect(isNoteCorrect({ midi: 72, pitchClass: 0 }, 0)).toBe(true);
    expect(isNoteCorrect({ midi: 60, pitchClass: 0 }, 1)).toBe(false);
  });

  it('names black keys with sharps and wraps pitch classes', () => {
    expect(noteLabel(6)).toBe('F♯');
    expect(noteLabel(18)).toBe('F♯');
    expect(noteLabel(-1)).toBe('B');
    expect(NOTE_LABELS).toHaveLength(12);
  });
});
