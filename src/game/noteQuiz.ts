export type NotePool = 'natural' | 'chromatic';

export interface NoteQuestion {
  midi: number;
  /** 0 = C, 1 = C♯, ... 11 = B. */
  pitchClass: number;
}

export interface NoteChoice {
  pitchClass: number;
  label: string;
}

export const NATURAL_PITCH_CLASSES: readonly number[] = [0, 2, 4, 5, 7, 9, 11];
export const ALL_PITCH_CLASSES: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
export const NOTE_LABELS: readonly string[] = [
  'C',
  'C♯',
  'D',
  'D♯',
  'E',
  'F',
  'F♯',
  'G',
  'G♯',
  'A',
  'A♯',
  'B',
];

// C3 (48) through B4 (71): one comfortable singing/playing octave pair.
const LOW_MIDI = 48;
const HIGH_MIDI = 71;

export function noteChoices(pool: NotePool): NoteChoice[] {
  const classes = pool === 'chromatic' ? ALL_PITCH_CLASSES : NATURAL_PITCH_CLASSES;
  return classes.map((pitchClass) => ({ pitchClass, label: NOTE_LABELS[pitchClass] }));
}

/**
 * Pick a pitch class and an octave (3 or 4), avoiding the previous pitch class
 * when there is another option so the same answer does not repeat.
 */
export function pickNoteQuestion(
  pool: NotePool,
  random: () => number = Math.random,
  previous: NoteQuestion | null = null,
): NoteQuestion | null {
  const classes = pool === 'chromatic' ? ALL_PITCH_CLASSES : NATURAL_PITCH_CLASSES;
  if (classes.length === 0) return null;

  let candidates = classes;
  if (classes.length > 1 && previous) {
    const withoutPrevious = classes.filter((pitchClass) => pitchClass !== previous.pitchClass);
    if (withoutPrevious.length > 0) candidates = withoutPrevious;
  }

  const pitchClass =
    candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))];
  const octaveMidi = random() < 0.5 ? LOW_MIDI + pitchClass : LOW_MIDI + 12 + pitchClass;
  const midi = Math.min(HIGH_MIDI, octaveMidi);
  return { midi, pitchClass };
}

export function isNoteCorrect(question: NoteQuestion, guess: number): boolean {
  return question.pitchClass === guess;
}

/** Short name for a pitch class, e.g. "F♯". */
export function noteLabel(pitchClass: number): string {
  return NOTE_LABELS[((pitchClass % 12) + 12) % 12];
}
