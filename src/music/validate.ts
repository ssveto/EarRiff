import type {
  AccompanimentChord,
  AccompanimentPattern,
  Clef,
  InstrumentId,
  MelodyNote,
  Riff,
  TimeSignature,
} from '../types/riff';
import { parseKeySignature } from './theory';

export const SUPPORTED_TIME_SIGNATURES: readonly TimeSignature[] = [
  '4/4',
  '3/4',
  '2/4',
  '3/8',
  '6/8',
  '9/8',
  '12/8',
];
export const SUPPORTED_INSTRUMENTS: readonly InstrumentId[] = [
  'piano_grand',
  'synth_lead',
  'synth_pluck',
];
export const SUPPORTED_PATTERNS: readonly AccompanimentPattern[] = ['block', 'arpeggio', 'bass'];
export const MIN_KEY_SPAN = 7;
export const MAX_KEY_SPAN = 19;
export const MIN_PHRASE_NOTES = 4;
export const MAX_PHRASE_NOTES = 9;

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  riff?: Riff;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isInteger(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isMidi(value: unknown): value is number {
  return isInteger(value) && value >= 0 && value <= 127;
}

function validateMelodyNote(note: unknown, index: number, errors: string[]): note is MelodyNote {
  const label = `melody[${index}]`;
  if (!isRecord(note)) {
    errors.push(`${label} must be an object.`);
    return false;
  }
  if (!isMidi(note.midi)) errors.push(`${label}.midi must be an integer from 0 to 127.`);
  if (!isInteger(note.startTicks) || note.startTicks < 0) {
    errors.push(`${label}.startTicks must be a non-negative integer at 480 PPQ.`);
  }
  if (!isInteger(note.durationTicks) || note.durationTicks <= 0) {
    errors.push(`${label}.durationTicks must be a positive integer at 480 PPQ.`);
  }
  if (!isInteger(note.phrase) || note.phrase < 1) {
    errors.push(`${label}.phrase must be a 1-based integer.`);
  }
  return true;
}

function validateChord(chord: unknown, index: number, errors: string[]): chord is AccompanimentChord {
  const label = `accompaniment.chords[${index}]`;
  if (!isRecord(chord)) {
    errors.push(`${label} must be an object.`);
    return false;
  }
  if (!isInteger(chord.startTicks) || chord.startTicks < 0) {
    errors.push(`${label}.startTicks must be a non-negative integer at 480 PPQ.`);
  }
  if (!isInteger(chord.durationTicks) || chord.durationTicks <= 0) {
    errors.push(`${label}.durationTicks must be a positive integer at 480 PPQ.`);
  }
  if (!isNonEmptyString(chord.symbol)) errors.push(`${label}.symbol must be a non-empty string.`);
  if (!Array.isArray(chord.midis) || chord.midis.length === 0) {
    errors.push(`${label}.midis must be a non-empty array of MIDI integers.`);
  } else {
    chord.midis.forEach((midi, midiIndex) => {
      if (!isMidi(midi)) errors.push(`${label}.midis[${midiIndex}] must be a MIDI integer from 0 to 127.`);
    });
  }
  return true;
}

export function validateRiff(data: unknown): ValidationResult {
  const errors: string[] = [];

  if (!isRecord(data)) {
    return { ok: false, errors: ['Riff must be a JSON object.'] };
  }

  if (!isNonEmptyString(data.id)) errors.push('id must be a non-empty string.');
  if (!isNonEmptyString(data.title)) errors.push('title must be a non-empty string.');
  if (!isNonEmptyString(data.composer)) errors.push('composer must be a non-empty string.');

  if (data.clef !== 'treble' && data.clef !== 'bass') {
    errors.push('clef must be "treble" or "bass".');
  }

  if (!isNonEmptyString(data.keySignature) || !parseKeySignature(data.keySignature)) {
    errors.push('keySignature must be a supported key such as "C", "G", "F", "Am", "F#m", or "Bb".');
  }

  if (
    !isNonEmptyString(data.timeSignature) ||
    !SUPPORTED_TIME_SIGNATURES.includes(data.timeSignature as TimeSignature)
  ) {
    errors.push(`timeSignature must be one of: ${SUPPORTED_TIME_SIGNATURES.join(', ')}.`);
  }

  if (!isFiniteNumber(data.tempoBpm) || data.tempoBpm < 20 || data.tempoBpm > 300) {
    errors.push('tempoBpm must be a number between 20 and 300.');
  }

  if (!SUPPORTED_INSTRUMENTS.includes(data.instrument as InstrumentId)) {
    errors.push(`instrument must be one of: ${SUPPORTED_INSTRUMENTS.join(', ')}.`);
  }

  const range = data.keyboardRange;
  let lowest = Number.NaN;
  let highest = Number.NaN;
  if (!isRecord(range)) {
    errors.push('keyboardRange must be an object with lowestMidi and highestMidi.');
  } else {
    if (!isMidi(range.lowestMidi)) errors.push('keyboardRange.lowestMidi must be a MIDI integer from 0 to 127.');
    else lowest = range.lowestMidi;
    if (!isMidi(range.highestMidi)) errors.push('keyboardRange.highestMidi must be a MIDI integer from 0 to 127.');
    else highest = range.highestMidi;

    if (Number.isFinite(lowest) && Number.isFinite(highest)) {
      if (lowest >= highest) {
        errors.push('keyboardRange.lowestMidi must be lower than highestMidi.');
      } else {
        const span = highest - lowest;
        if (span < MIN_KEY_SPAN || span > MAX_KEY_SPAN) {
          errors.push(`keyboard span must be between ${MIN_KEY_SPAN} and ${MAX_KEY_SPAN} semitones (got ${span}).`);
        }
      }
    }
  }

  const melody = data.melody;
  if (!Array.isArray(melody) || melody.length < 2) {
    errors.push('melody must contain at least 2 notes (one given anchor note plus at least one target).');
  } else {
    const notes: MelodyNote[] = [];
    melody.forEach((note, index) => {
      if (validateMelodyNote(note, index, errors)) notes.push(note);
    });

    if (notes.length === melody.length) {
      for (let index = 1; index < notes.length; index += 1) {
        const previous = notes[index - 1];
        const current = notes[index];
        if (current.startTicks <= previous.startTicks) {
          errors.push(`melody[${index}].startTicks must be greater than melody[${index - 1}].startTicks.`);
        }
        if (current.startTicks < previous.startTicks + previous.durationTicks) {
          errors.push(`melody[${index}] overlaps melody[${index - 1}]. Melody notes must be monophonic.`);
        }
      }

      const phraseSizes = new Map<number, number>();
      let previousPhrase = 0;
      notes.forEach((note, index) => {
        phraseSizes.set(note.phrase, (phraseSizes.get(note.phrase) ?? 0) + 1);
        if (index === 0 && note.phrase !== 1) {
          errors.push('The first melody phrase must be phrase 1.');
        }
        if (index > 0) {
          if (note.phrase !== previousPhrase && note.phrase !== previousPhrase + 1) {
            errors.push(`Phrases must be contiguous and start at 1 (found phrase ${note.phrase} after ${previousPhrase}).`);
          }
        }
        previousPhrase = note.phrase;
      });

      for (const [phrase, count] of phraseSizes) {
        if (count < MIN_PHRASE_NOTES || count > MAX_PHRASE_NOTES) {
          errors.push(
            `Phrase ${phrase} has ${count} notes; each phrase must contain ${MIN_PHRASE_NOTES}-${MAX_PHRASE_NOTES} notes.`,
          );
        }
      }

      if (Number.isFinite(lowest) && Number.isFinite(highest)) {
        const minMidi = Math.min(...notes.map((note) => note.midi));
        const maxMidi = Math.max(...notes.map((note) => note.midi));
        if (minMidi < lowest) errors.push('keyboardRange.lowestMidi must be at or below every melody note.');
        if (maxMidi > highest) errors.push('keyboardRange.highestMidi must be at or above every melody note.');
      }
    }
  }

  const accompaniment = data.accompaniment;
  if (!isRecord(accompaniment)) {
    errors.push('accompaniment must be an object.');
  } else {
    if (!SUPPORTED_PATTERNS.includes(accompaniment.pattern as AccompanimentPattern)) {
      errors.push(`accompaniment.pattern must be one of: ${SUPPORTED_PATTERNS.join(', ')}.`);
    }
    if (!Array.isArray(accompaniment.chords)) {
      errors.push('accompaniment.chords must be an array.');
    } else {
      accompaniment.chords.forEach((chord, index) => validateChord(chord, index, errors));
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, errors: [], riff: data as unknown as Riff };
}

export function parseRiff(data: unknown): Riff {
  const result = validateRiff(data);
  if (!result.ok || !result.riff) {
    throw new Error(`Invalid riff:\n${result.errors.join('\n')}`);
  }
  return result.riff;
}

export function assertValidRiff(data: unknown): void {
  const result = validateRiff(data);
  if (!result.ok) throw new Error(result.errors.join('\n'));
}

export function validateClef(value: string): value is Clef {
  return value === 'treble' || value === 'bass';
}
