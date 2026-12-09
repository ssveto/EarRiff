import type { MelodyNote, TimeSignature } from '../types/riff';
import { PPQ } from '../types/riff';

export type Mode = 'major' | 'minor';

export interface ParsedKey {
  /** Canonical root spelling, e.g. "F#". */
  root: string;
  mode: Mode;
  /** Positive = sharps, negative = flats, 0 = naturals. */
  accidentalCount: number;
  rootPitchClass: number;
}

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

const MAJOR_ACCIDENTALS: Record<string, number> = {
  C: 0,
  G: 1,
  D: 2,
  A: 3,
  E: 4,
  B: 5,
  'F#': 6,
  'C#': 7,
  F: -1,
  Bb: -2,
  Eb: -3,
  Ab: -4,
  Db: -5,
  Gb: -6,
  Cb: -7,
};

const MINOR_ACCIDENTALS: Record<string, number> = {
  A: 0,
  E: 1,
  B: 2,
  'F#': 3,
  'C#': 4,
  'G#': 5,
  'D#': 6,
  'A#': 7,
  D: -1,
  G: -2,
  C: -3,
  F: -4,
  Bb: -5,
  Eb: -6,
  Ab: -7,
};

const PITCH_CLASS: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
const MINOR_STEPS = [0, 2, 3, 5, 7, 8, 10];

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function mod(n: number, divisor: number): number {
  return ((n % divisor) + divisor) % divisor;
}

export function midiToOctave(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function normalizeKeySignature(keySignature: string): string {
  return keySignature.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/[\u2010-\u2015]/g, '-').trim();
}

export function parseKeySignature(keySignature: string): ParsedKey | null {
  const match = /^([A-Ga-g])([#b]?)\s*(.*)$/.exec(normalizeKeySignature(keySignature));
  if (!match) return null;

  const root = `${match[1].toUpperCase()}${match[2]}`;
  const suffix = match[3].toLowerCase().replace(/[\s._-]+/g, '');

  let mode: Mode;
  if (suffix === '' || suffix === 'maj' || suffix === 'major') {
    mode = 'major';
  } else if (suffix === 'm' || suffix === 'min' || suffix === 'minor') {
    mode = 'minor';
  } else {
    return null;
  }

  const table = mode === 'major' ? MAJOR_ACCIDENTALS : MINOR_ACCIDENTALS;
  const accidentalCount = table[root];
  const rootPitchClass = PITCH_CLASS[root];
  if (accidentalCount === undefined || rootPitchClass === undefined) return null;

  return { root, mode, accidentalCount, rootPitchClass };
}

function prettyAccidental(name: string): string {
  return name.replace(/#/g, '♯').replace(/b/g, '♭');
}

/** Spell a MIDI pitch for a key. C4 = 60, A4 = 69. */
export function midiToSpell(midi: number, keySignature: string): string {
  const parsed = parseKeySignature(keySignature);
  const names = parsed && parsed.accidentalCount < 0 ? FLAT_NAMES : SHARP_NAMES;
  const name = names[mod(Math.round(midi), 12)];
  return `${prettyAccidental(name)}${midiToOctave(Math.round(midi))}`;
}

export interface SpelledPitch {
  /** Diatonic letter index: C=0, D=1, ... B=6. */
  step: number;
  octave: number;
  /** -1 flat, 0 natural, +1 sharp. */
  accidental: number;
  /** Pretty name without octave, e.g. "F♯". */
  name: string;
}

const LETTER_STEPS: Record<string, number> = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };

/** Split a MIDI pitch into the spelling pieces a staff renderer needs. */
export function spellPitch(midi: number, keySignature: string): SpelledPitch {
  const parsed = parseKeySignature(keySignature);
  const names = parsed && parsed.accidentalCount < 0 ? FLAT_NAMES : SHARP_NAMES;
  const rounded = Math.round(midi);
  const name = names[mod(rounded, 12)];
  const accidental = name.includes('#') ? 1 : name.includes('b') ? -1 : 0;
  return {
    step: LETTER_STEPS[name[0]] ?? 0,
    octave: midiToOctave(rounded),
    accidental,
    name: prettyAccidental(name),
  };
}

/** Tonic triad voicing around the given octave, for simple accompaniment. */
export function tonicTriad(
  keySignature: string,
  octave = 3,
): { symbol: string; midis: number[] } | null {
  const parsed = parseKeySignature(keySignature);
  if (!parsed) return null;
  const root = (octave + 1) * 12 + parsed.rootPitchClass;
  const third = parsed.mode === 'major' ? 4 : 3;
  const symbol = `${prettyAccidental(parsed.root)}${parsed.mode === 'minor' ? 'm' : ''}`;
  return { symbol, midis: [root, root + third, root + 7] };
}

export function ticksToSeconds(ticks: number, bpm: number): number {
  if (!Number.isFinite(ticks)) throw new Error('ticks must be finite');
  if (!Number.isFinite(bpm) || bpm <= 0) throw new Error('bpm must be a positive number');
  return (ticks / PPQ) * (60 / bpm);
}

export function parseTimeSignature(timeSignature: string): { numerator: number; denominator: number } {
  const match = /^(\d+)\s*\/\s*(\d+)$/.exec(timeSignature.trim());
  if (!match) throw new Error(`Invalid time signature: ${timeSignature}`);
  const numerator = Number(match[1]);
  const denominator = Number(match[2]);
  if (!Number.isInteger(numerator) || !Number.isInteger(denominator) || numerator <= 0 || denominator <= 0) {
    throw new Error(`Invalid time signature: ${timeSignature}`);
  }
  return { numerator, denominator };
}

/** Length of one measure in ticks, derived from the time signature. */
export function measureTicks(timeSignature: TimeSignature | string): number {
  const { numerator, denominator } = parseTimeSignature(timeSignature);
  return numerator * ((PPQ * 4) / denominator);
}

/**
 * True compound meter: the beat divides into three and there is more than one
 * beat per bar (6/8, 9/8, 12/8). 3/8 is simple triple but is still grouped in
 * dotted-quarter beats by `beatTicks`.
 */
export function isCompoundMeter(timeSignature: TimeSignature | string): boolean {
  const { numerator, denominator } = parseTimeSignature(timeSignature);
  return denominator >= 8 && numerator > 3 && numerator % 3 === 0;
}

/**
 * One conducted beat in ticks. Compound meters (and 3/8) group eighths into
 * dotted-quarter beats; everything else uses the note value in the denominator.
 */
export function beatTicks(timeSignature: TimeSignature | string): number {
  const { numerator, denominator } = parseTimeSignature(timeSignature);
  const unit = (PPQ * 4) / denominator;
  if (denominator >= 8 && numerator % 3 === 0) return unit * 3;
  return unit;
}

/** Conducted beats per measure. */
export function beatsPerMeasure(timeSignature: TimeSignature | string): number {
  return measureTicks(timeSignature) / beatTicks(timeSignature);
}

export function scalePitchClasses(keySignature: string): number[] {
  const parsed = parseKeySignature(keySignature);
  if (!parsed) return [];
  const steps = parsed.mode === 'major' ? MAJOR_STEPS : MINOR_STEPS;
  return steps.map((step) => mod(parsed.rootPitchClass + step, 12));
}

/** Target key plus its nearest diatonic neighbours above and below. */
export function diatonicNeighborSet(midi: number, keySignature: string): number[] {
  const scale = new Set(scalePitchClasses(keySignature));
  if (scale.size === 0) return [midi - 1, midi, midi + 1];

  const result = new Set<number>([midi]);
  for (let distance = 1; distance <= 3; distance += 1) {
    const below = midi - distance;
    if (below >= 0 && scale.has(mod(below, 12))) {
      result.add(below);
      break;
    }
  }
  for (let distance = 1; distance <= 3; distance += 1) {
    const above = midi + distance;
    if (above <= 127 && scale.has(mod(above, 12))) {
      result.add(above);
      break;
    }
  }
  return [...result].sort((a, b) => a - b);
}

export function phraseBounds(
  notes: readonly { phrase: number }[],
  index: number,
): { start: number; end: number } {
  if (notes.length === 0) return { start: 0, end: -1 };
  const clamped = clamp(Math.floor(index), 0, notes.length - 1);
  const phrase = notes[clamped].phrase;

  let start = clamped;
  while (start > 0 && notes[start - 1].phrase === phrase) start -= 1;
  let end = clamped;
  while (end < notes.length - 1 && notes[end + 1].phrase === phrase) end += 1;
  return { start, end };
}

export function groupByPhrase<T extends { phrase: number }>(
  notes: readonly T[],
): Array<{ phrase: number; notes: T[] }> {
  const groups: Array<{ phrase: number; notes: T[] }> = [];
  for (const note of notes) {
    const last = groups[groups.length - 1];
    if (last && last.phrase === note.phrase) {
      last.notes.push(note);
    } else {
      groups.push({ phrase: note.phrase, notes: [note] });
    }
  }
  return groups;
}

export function noteName(midi: number, keySignature: string): string {
  return midiToSpell(midi, keySignature);
}

export function isBlackKey(midi: number): boolean {
  return [1, 3, 6, 8, 10].includes(mod(midi, 12));
}

export function melodyDurationTicks(notes: readonly MelodyNote[]): number {
  if (notes.length === 0) return 0;
  const last = notes[notes.length - 1];
  return last.startTicks + last.durationTicks;
}

export function melodySeconds(notes: readonly MelodyNote[], bpm: number): number {
  return ticksToSeconds(melodyDurationTicks(notes), bpm);
}
