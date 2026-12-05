import type { Clef, MelodyNote } from '../types/riff';
import { PPQ } from '../types/riff';
import { measureTicks, parseKeySignature } from './theory';

export type NoteBase = 1920 | 960 | 480 | 240 | 120;
export type RestSymbol = 'whole' | 'half' | 'quarter' | 'eighth' | '16th';

export interface NoteValue {
  baseTicks: NoteBase;
  dotted: boolean;
  hollow: boolean;
  flags: 0 | 1 | 2;
}

export interface RestSlice {
  startTicks: number;
  durationTicks: number;
  symbol: RestSymbol;
}

const REST_BASES: ReadonlyArray<{ ticks: NoteBase; symbol: RestSymbol }> = [
  { ticks: 1920, symbol: 'whole' },
  { ticks: 960, symbol: 'half' },
  { ticks: 480, symbol: 'quarter' },
  { ticks: 240, symbol: 'eighth' },
  { ticks: 120, symbol: '16th' },
];

/** Classify a tick duration for noteheads, stems, dots, and flags. */
export function noteValue(durationTicks: number): NoteValue {
  const duration = Math.max(1, Math.round(durationTicks));
  for (const { ticks } of REST_BASES) {
    if (duration === Math.round(ticks * 1.5)) {
      return {
        baseTicks: ticks,
        dotted: true,
        hollow: ticks >= 960,
        flags: ticks === 240 ? 1 : ticks === 120 ? 2 : 0,
      };
    }
  }
  for (const { ticks } of REST_BASES) {
    if (duration >= ticks) {
      return {
        baseTicks: ticks,
        dotted: false,
        hollow: ticks >= 960,
        flags: ticks === 240 ? 1 : ticks === 120 ? 2 : 0,
      };
    }
  }
  return { baseTicks: 120, dotted: false, hollow: false, flags: 2 };
}

/** Split a silent gap into readable rest symbols, largest value first. */
export function decomposeRests(startTicks: number, durationTicks: number): RestSlice[] {
  const slices: RestSlice[] = [];
  let cursor = Math.max(0, Math.round(startTicks));
  let remaining = Math.max(0, Math.round(durationTicks));
  for (const { ticks, symbol } of REST_BASES) {
    while (remaining >= ticks) {
      slices.push({ startTicks: cursor, durationTicks: ticks, symbol });
      cursor += ticks;
      remaining -= ticks;
    }
  }
  // A partial 16th gap is not worth engraving.
  return slices;
}

/** Pairs of note indexes that should be tied: same pitch, no gap, and both sustained. */
export function tiePairs(notes: readonly MelodyNote[]): Array<{ from: number; to: number }> {
  const pairs: Array<{ from: number; to: number }> = [];
  for (let index = 1; index < notes.length; index += 1) {
    const previous = notes[index - 1];
    const current = notes[index];
    const sustained = previous.durationTicks >= 720 && current.durationTicks >= 720;
    if (
      sustained &&
      current.midi === previous.midi &&
      current.startTicks === previous.startTicks + previous.durationTicks
    ) {
      pairs.push({ from: index - 1, to: index });
    }
  }
  return pairs;
}

export interface BeamGroup {
  indexes: number[];
  flags: 1 | 2;
}

/**
 * Group adjacent eighth/16th notes into simple beams. Notes are grouped by beat
 * in simple meters and by whole measure in 3/8, so beams never cross a bar line.
 */
export function beamGroups(notes: readonly MelodyNote[], timeSignature: string): BeamGroup[] {
  const measure = measureTicks(timeSignature);
  const groups: BeamGroup[] = [];
  let current: number[] = [];
  let currentSlot = Number.NaN;
  let previousEnd = -1;

  const flush = (): void => {
    if (current.length >= 2) {
      const flags = current.some((index) => noteValue(notes[index].durationTicks).flags === 2) ? 2 : 1;
      groups.push({ indexes: current, flags });
    }
    current = [];
    currentSlot = Number.NaN;
  };

  notes.forEach((note, index) => {
    const value = noteValue(note.durationTicks);
    const slot =
      measure === 720 ? Math.floor(note.startTicks / measure) : Math.floor(note.startTicks / 480);
    const contiguous = previousEnd < 0 || note.startTicks === previousEnd;
    if (value.flags === 0 || value.dotted || !contiguous || slot !== currentSlot) flush();
    if (value.flags === 0 || value.dotted) {
      previousEnd = note.startTicks + note.durationTicks;
      return;
    }
    currentSlot = slot;
    current.push(index);
    previousEnd = note.startTicks + note.durationTicks;
    if (current.length >= (measure === 720 ? 3 : 4)) flush();
  });
  flush();
  return groups;
}

export interface KeyGlyph {
  kind: 'sharp' | 'flat';
  /** Absolute diatonic staff index: octave * 7 + step, C=0. */
  staffIndex: number;
}

// Staff indexes in key-signature order: F C G D A E B for sharps,
// B E A D G C F for flats. Treble bottom line is E4 (index 30).
const TREBLE_SHARP = [38, 35, 39, 36, 33, 37, 34];
const TREBLE_FLAT = [34, 37, 33, 36, 32, 35, 31];
// Bass clef bottom line is G2 (index 18).
const BASS_SHARP = [24, 21, 25, 22, 19, 23, 20];
const BASS_FLAT = [20, 23, 19, 22, 18, 21, 17];

export function keySignatureGlyphs(keySignature: string, clef: Clef): KeyGlyph[] {
  const parsed = parseKeySignature(keySignature);
  if (!parsed || parsed.accidentalCount === 0) return [];
  const count = Math.min(7, Math.abs(parsed.accidentalCount));
  const sharp = parsed.accidentalCount > 0;
  const positions = clef === 'bass' ? (sharp ? BASS_SHARP : BASS_FLAT) : sharp ? TREBLE_SHARP : TREBLE_FLAT;
  return positions.slice(0, count).map((staffIndex) => ({
    kind: sharp ? 'sharp' : 'flat',
    staffIndex,
  }));
}

const SHARP_STEPS = [3, 0, 4, 1, 5, 2, 6]; // F C G D A E B
const FLAT_STEPS = [6, 2, 5, 1, 4, 0, 3]; // B E A D G C F

/** Which diatonic letters the key signature alters, by letter step. */
export function keyAlterations(keySignature: string): Map<number, -1 | 1> {
  const parsed = parseKeySignature(keySignature);
  const alterations = new Map<number, -1 | 1>();
  if (!parsed || parsed.accidentalCount === 0) return alterations;
  const count = Math.min(7, Math.abs(parsed.accidentalCount));
  const steps = parsed.accidentalCount > 0 ? SHARP_STEPS : FLAT_STEPS;
  const direction = parsed.accidentalCount > 0 ? 1 : -1;
  for (const step of steps.slice(0, count)) alterations.set(step, direction);
  return alterations;
}

export function measureCount(notes: readonly MelodyNote[], measureTicks: number): number {
  if (notes.length === 0 || measureTicks <= 0) return 1;
  const end = notes[notes.length - 1].startTicks + notes[notes.length - 1].durationTicks;
  return Math.max(1, Math.ceil(end / measureTicks));
}

export function ticksPerQuarter(): number {
  return PPQ;
}
