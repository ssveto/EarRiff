/** Canonical data model for EarRiff.
 *
 * Rules:
 * - Pitches are always MIDI integers. Never note-name strings.
 * - Time is always integer ticks at 480 PPQ. Never floating-point seconds.
 * - Enharmonic spelling is derived at render time from `keySignature`.
 */

export const PPQ = 480;

export type Clef = 'treble' | 'bass';

export type TimeSignature = '4/4' | '3/4' | '2/4' | '3/8' | '6/8' | '9/8' | '12/8';

export type InstrumentId = 'piano_grand' | 'synth_lead' | 'synth_pluck';

export type AccompanimentPattern = 'block' | 'arpeggio' | 'bass';

export interface MelodyNote {
  midi: number;
  startTicks: number;
  durationTicks: number;
  /** 1-based phrase grouping. Each phrase contains 4-9 notes. */
  phrase: number;
}

export interface AccompanimentChord {
  startTicks: number;
  durationTicks: number;
  symbol: string;
  midis: number[];
}

export interface Accompaniment {
  chords: AccompanimentChord[];
  pattern: AccompanimentPattern;
}

export interface KeyboardRange {
  lowestMidi: number;
  highestMidi: number;
}

export interface Riff {
  id: string;
  title: string;
  composer: string;
  clef: Clef;
  keySignature: string;
  timeSignature: TimeSignature;
  tempoBpm: number;
  keyboardRange: KeyboardRange;
  instrument: InstrumentId;
  melody: MelodyNote[];
  accompaniment: Accompaniment;
}
