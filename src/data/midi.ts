import { measureTicks, tonicTriad } from '../music/theory';
import { validateRiff } from '../music/validate';
import type { AccompanimentChord, MelodyNote, Riff, TimeSignature } from '../types/riff';
import { PPQ } from '../types/riff';

interface NotePair {
  start: number;
  end: number;
  midi: number;
}

interface ParsedTrack {
  notes: NotePair[];
  name: string | null;
  tempoUs: number | null;
  timeSignature: string | null;
  rawTimeSignature: string | null;
  keySignature: string | null;
}

export interface MidiImportResult {
  ok: boolean;
  errors: string[];
  riff?: Riff;
}

export interface MidiImportOptions {
  /** Index into the parsed track list. Omit to use the recommended track. */
  trackIndex?: number;
  /** Shift by whole octaves into a comfortable keyboard range. */
  transpose?: boolean;
}

export interface MidiTrackSummary {
  index: number;
  name: string;
  noteCount: number;
  rawNoteCount: number;
  lowestMidi: number | null;
  highestMidi: number | null;
  recommended: boolean;
}

export interface MidiInspection {
  ok: boolean;
  errors: string[];
  tracks: MidiTrackSummary[];
  tempoBpm: number;
  timeSignature: TimeSignature | null;
  rawTimeSignature: string | null;
  keySignature: string | null;
}

interface ParsedMidiFile {
  tracks: ParsedTrack[];
  division: number;
  tempoUs: number | null;
  rawTimeSignature: string | null;
  timeSignature: TimeSignature;
  keySignature: string;
}

const MAJOR_KEYS = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
const MINOR_KEYS = ['Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#'];
const SUPPORTED_TIMES = new Set(['4/4', '3/4', '2/4', '3/8', '6/8', '9/8', '12/8']);
const QUANTUM = 120; // 16th note at 480 PPQ

function readVar(data: Uint8Array, offset: number): { value: number; next: number } {
  let value = 0;
  let index = offset;
  for (let count = 0; count < 4; count += 1) {
    if (index >= data.length) throw new Error('Unexpected end of MIDI data.');
    const byte = data[index];
    index += 1;
    value = (value << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) return { value, next: index };
  }
  throw new Error('Invalid variable-length MIDI value.');
}

function readText(data: Uint8Array, offset: number, length: number): string {
  return new TextDecoder().decode(data.subarray(offset, offset + length)).trim();
}

function keyFromSignature(sf: number, minor: boolean): string | null {
  if (sf < -7 || sf > 7) return null;
  return (minor ? MINOR_KEYS : MAJOR_KEYS)[sf + 7] ?? null;
}

function timeFromSignature(numerator: number, denominatorPower: number): string | null {
  const denominator = 2 ** denominatorPower;
  const signature = `${numerator}/${denominator}`;
  return SUPPORTED_TIMES.has(signature) ? signature : null;
}

function parseTrack(data: Uint8Array): ParsedTrack {
  const track: ParsedTrack = {
    notes: [],
    name: null,
    tempoUs: null,
    timeSignature: null,
    rawTimeSignature: null,
    keySignature: null,
  };
  const active = new Map<number, { start: number; midi: number }>();
  let tick = 0;
  let offset = 0;
  let runningStatus = 0;

  const closeNote = (midi: number, at: number) => {
    const open = active.get(midi);
    if (!open) return;
    active.delete(midi);
    if (at > open.start) track.notes.push({ start: open.start, end: at, midi });
  };

  while (offset < data.length) {
    const delta = readVar(data, offset);
    offset = delta.next;
    tick += delta.value;
    if (offset >= data.length) break;

    let status = data[offset];
    if (status < 0x80) {
      if (!runningStatus) throw new Error('MIDI running status without a status byte.');
      status = runningStatus;
    } else {
      offset += 1;
      if (status < 0xf0) runningStatus = status;
    }

    if (status === 0xff) {
      runningStatus = 0;
      if (offset >= data.length) break;
      const type = data[offset];
      offset += 1;
      const length = readVar(data, offset);
      offset = length.next;
      const payload = data.subarray(offset, offset + length.value);
      offset += length.value;

      if (type === 0x03) track.name = readText(data, offset - length.value, length.value);
      if (type === 0x51 && payload.length >= 3) {
        track.tempoUs = (payload[0] << 16) | (payload[1] << 8) | payload[2];
      }
      if (type === 0x58 && payload.length >= 2) {
        const denominator = 2 ** payload[1];
        track.rawTimeSignature = `${payload[0]}/${denominator}`;
        track.timeSignature = timeFromSignature(payload[0], payload[1]);
      }
      if (type === 0x59 && payload.length >= 2) {
        track.keySignature = keyFromSignature((payload[0] << 24) >> 24, payload[1] === 1);
      }
      continue;
    }

    if (status === 0xf0 || status === 0xf7) {
      runningStatus = 0;
      const length = readVar(data, offset);
      offset = length.next + length.value;
      continue;
    }

    const type = status & 0xf0;
    if (type === 0x90 || type === 0x80) {
      if (offset + 1 >= data.length) break;
      const midi = data[offset];
      const velocity = data[offset + 1];
      offset += 2;
      if (type === 0x90 && velocity > 0) {
        closeNote(midi, tick);
        active.set(midi, { start: tick, midi });
      } else {
        closeNote(midi, tick);
      }
    } else if (type === 0xa0 || type === 0xb0 || type === 0xe0) {
      offset += 2;
    } else if (type === 0xc0 || type === 0xd0) {
      offset += 1;
    } else {
      throw new Error(`Unsupported MIDI status byte 0x${status.toString(16)}.`);
    }
  }

  for (const open of active.values()) {
    if (tick > open.start) track.notes.push({ start: open.start, end: tick, midi: open.midi });
  }
  return track;
}

/** Greedy top-line extraction. Chord tracks collapse to their highest note. */
function monophonic(notes: readonly NotePair[]): NotePair[] {
  const sorted = [...notes].sort((a, b) => a.start - b.start || b.midi - a.midi);
  const result: NotePair[] = [];
  let end = -1;
  for (const note of sorted) {
    if (note.start < end) continue;
    result.push({ ...note });
    end = note.end;
  }
  return result;
}

function bestTrackIndex(tracks: readonly ParsedTrack[]): number {
  let best = -1;
  let bestScore = -Infinity;
  tracks.forEach((track, index) => {
    const line = monophonic(track.notes);
    if (line.length === 0) return;
    const average = line.reduce((sum, note) => sum + note.midi, 0) / line.length;
    const score = line.length * 100 + average;
    if (score > bestScore) {
      bestScore = score;
      best = index;
    }
  });
  return best;
}

function quantize(notes: readonly NotePair[]): NotePair[] {
  const result: NotePair[] = [];
  let lastEnd = 0;
  for (const note of notes) {
    const start = Math.max(lastEnd, Math.round(note.start / QUANTUM) * QUANTUM);
    const duration = Math.max(QUANTUM, Math.round((note.end - note.start) / QUANTUM) * QUANTUM);
    const end = start + duration;
    result.push({ start, end, midi: note.midi });
    lastEnd = end;
  }
  if (result.length > 0) {
    const shift = result[0].start;
    for (const note of result) {
      note.start -= shift;
      note.end -= shift;
    }
  }
  return result;
}

/** Split N notes into contiguous chunks that all satisfy the 4-9 rule. */
function phraseSizes(count: number): number[] {
  const groups = Math.max(1, Math.ceil(count / 9));
  const base = Math.floor(count / groups);
  const remainder = count % groups;
  return Array.from({ length: groups }, (_, index) => base + (index < remainder ? 1 : 0));
}

function toMelody(notes: readonly NotePair[]): MelodyNote[] {
  const sizes = phraseSizes(notes.length);
  const melody: MelodyNote[] = [];
  let index = 0;
  sizes.forEach((size, phraseIndex) => {
    for (let offset = 0; offset < size; offset += 1) {
      const note = notes[index];
      if (!note) return;
      melody.push({
        midi: note.midi,
        startTicks: note.start,
        durationTicks: Math.max(1, note.end - note.start),
        phrase: phraseIndex + 1,
      });
      index += 1;
    }
  });
  return melody;
}

function rangeFor(melody: readonly MelodyNote[]): { lowestMidi: number; highestMidi: number } {
  let low = Math.min(...melody.map((note) => note.midi));
  let high = Math.max(...melody.map((note) => note.midi));
  while (high - low < 7) {
    if (high < 127) high += 1;
    else if (low > 0) low -= 1;
    else break;
  }
  return { lowestMidi: low, highestMidi: high };
}

function accompanimentFor(
  melody: readonly MelodyNote[],
  keySignature: string,
  timeSignature: TimeSignature,
): AccompanimentChord[] {
  if (melody.length === 0) return [];
  const triad = tonicTriad(keySignature, 3);
  if (!triad) return [];
  const measure = measureTicks(timeSignature);
  const end = melody.reduce((last, note) => Math.max(last, note.startTicks + note.durationTicks), 0);
  const chords: AccompanimentChord[] = [];
  for (let start = 0; start < end; start += measure) {
    chords.push({ startTicks: start, durationTicks: measure, symbol: triad.symbol, midis: [...triad.midis] });
  }
  return chords;
}

function titleFromName(name: string): string {
  const base = name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return base || 'MIDI import';
}

function parseStandardMidi(bytes: Uint8Array): ParsedMidiFile {
  if (bytes.length < 14) throw new Error('The file is too small to be a MIDI file.');

  const header = String.fromCharCode(...bytes.subarray(0, 4));
  if (header !== 'MThd') throw new Error('Not a Standard MIDI File (missing MThd header).');

  const headerLength = (bytes[4] << 24) | (bytes[5] << 16) | (bytes[6] << 8) | bytes[7];
  const division = (bytes[12] << 8) | bytes[13];
  if (division & 0x8000) throw new Error('SMPTE time division is not supported. Use PPQ MIDI files.');
  if (division <= 0) throw new Error('Invalid MIDI time division.');

  let offset = 8 + headerLength;
  const tracks: ParsedTrack[] = [];
  while (offset + 8 <= bytes.length) {
    const id = String.fromCharCode(...bytes.subarray(offset, offset + 4));
    const length =
      (bytes[offset + 4] << 24) |
      (bytes[offset + 5] << 16) |
      (bytes[offset + 6] << 8) |
      bytes[offset + 7];
    offset += 8;
    if (id !== 'MTrk') {
      offset += length;
      continue;
    }
    tracks.push(parseTrack(bytes.subarray(offset, offset + length)));
    offset += length;
  }

  if (tracks.length === 0) throw new Error('The file contains no MIDI tracks.');

  const tempoUs = tracks.find((track) => track.tempoUs)?.tempoUs ?? null;
  const rawTimeSignature = tracks.find((track) => track.rawTimeSignature)?.rawTimeSignature ?? null;
  const timeSignature = (tracks.find((track) => track.timeSignature)?.timeSignature ?? '4/4') as TimeSignature;
  const keySignature = tracks.find((track) => track.keySignature)?.keySignature ?? 'C';
  return { tracks, division, tempoUs, rawTimeSignature, timeSignature, keySignature };
}

function trackSummaries(tracks: readonly ParsedTrack[], recommended: number): MidiTrackSummary[] {
  const summaries: MidiTrackSummary[] = [];
  tracks.forEach((track, index) => {
    const line = monophonic(track.notes);
    if (line.length === 0) return;
    const midis = line.map((note) => note.midi);
    summaries.push({
      index,
      name: track.name?.trim() || `Track ${index + 1}`,
      noteCount: line.length,
      rawNoteCount: track.notes.length,
      lowestMidi: Math.min(...midis),
      highestMidi: Math.max(...midis),
      recommended: index === recommended,
    });
  });
  return summaries;
}

/** Inspect a MIDI file without building a riff, so the user can pick a track. */
export function inspectMidiFile(data: ArrayBuffer): MidiInspection {
  try {
    const parsed = parseStandardMidi(new Uint8Array(data));
    if (parsed.rawTimeSignature && !SUPPORTED_TIMES.has(parsed.rawTimeSignature)) {
      return {
        ok: false,
        errors: [
          `${parsed.rawTimeSignature} meter is not supported yet. Convert the MIDI to ${[...SUPPORTED_TIMES].join(', ')} first.`,
        ],
        tracks: [],
        tempoBpm: 100,
        timeSignature: null,
        rawTimeSignature: parsed.rawTimeSignature,
        keySignature: parsed.keySignature,
      };
    }
    const recommended = bestTrackIndex(parsed.tracks);
    const tracks = trackSummaries(parsed.tracks, recommended).filter((track) => track.noteCount >= 4);
    if (tracks.length === 0) {
      return {
        ok: false,
        errors: ['No track with enough notes was found.'],
        tracks: [],
        tempoBpm: 100,
        timeSignature: parsed.timeSignature,
        rawTimeSignature: parsed.rawTimeSignature,
        keySignature: parsed.keySignature,
      };
    }
    return {
      ok: true,
      errors: [],
      tracks,
      tempoBpm: parsed.tempoUs ? Math.round(60_000_000 / parsed.tempoUs) : 100,
      timeSignature: parsed.timeSignature,
      rawTimeSignature: parsed.rawTimeSignature,
      keySignature: parsed.keySignature,
    };
  } catch (error) {
    return {
      ok: false,
      errors: [error instanceof Error ? error.message : 'Could not parse the MIDI file.'],
      tracks: [],
      tempoBpm: 100,
      timeSignature: null,
      rawTimeSignature: null,
      keySignature: null,
    };
  }
}

/** Shift by whole octaves, preserving pitch classes and the key signature. */
function transposeComfortably(notes: readonly NotePair[]): NotePair[] {
  if (notes.length === 0) return [];
  const low = Math.min(...notes.map((note) => note.midi));
  const high = Math.max(...notes.map((note) => note.midi));
  let shift = 0;
  const center = (low + high) / 2;
  while (center + shift < 58 && high + shift + 12 <= 96) shift += 12;
  while (center + shift > 72 && low + shift - 12 >= 24) shift -= 12;
  if (shift === 0) return [...notes];
  return notes.map((note) => ({ ...note, midi: note.midi + shift }));
}

/**
 * Minimal Standard MIDI File importer. It can import the recommended track or a
 * user-selected track, collapse chords to the top line, quantize to 16ths at
 * 480 PPQ, optionally transpose by octaves, and split notes into legal phrases.
 * No network, no evaluation.
 */
export function parseMidiFile(
  data: ArrayBuffer,
  fileName = 'MIDI import',
  options: MidiImportOptions = {},
): MidiImportResult {
  try {
    const parsed = parseStandardMidi(new Uint8Array(data));
    const filteredIndexes = parsed.tracks
      .map((track, index) => ({ track, index }))
      .filter(({ track }) => track.notes.length >= 4);
    if (filteredIndexes.length === 0) {
      return { ok: false, errors: ['No track with enough notes was found.'] };
    }

    const recommended = bestTrackIndex(parsed.tracks);
    const selectedIndex = options.trackIndex ?? recommended;
    const selected = parsed.tracks[selectedIndex];
    if (!selected) {
      return { ok: false, errors: ['That MIDI track does not exist.'] };
    }
    const source = monophonic(selected.notes);
    if (source.length < 4) {
      return { ok: false, errors: ['The selected track has fewer than 4 non-overlapping notes.'] };
    }

    if (parsed.rawTimeSignature && !SUPPORTED_TIMES.has(parsed.rawTimeSignature)) {
      return {
        ok: false,
        errors: [`${parsed.rawTimeSignature} meter is not supported yet. Convert the MIDI to ${[...SUPPORTED_TIMES].join(', ')} first.`],
      };
    }
    const timeSignature = parsed.timeSignature;
    const keySignature = parsed.keySignature;

    // Rescale from the file's PPQ to the app's 480 PPQ before quantizing.
    const scaled = source.map((note) => ({
      ...note,
      start: Math.round((note.start * PPQ) / parsed.division),
      end: Math.round((note.end * PPQ) / parsed.division),
    }));
    const quantized = quantize(scaled);
    const transposed = options.transpose ? transposeComfortably(quantized) : quantized;
    const melody = toMelody(transposed);
    if (melody.length < 4) return { ok: false, errors: ['The melody is too short after quantizing.'] };

    const range = rangeFor(melody);
    if (range.highestMidi - range.lowestMidi > 19) {
      return {
        ok: false,
        errors: [
          `The melody spans ${range.highestMidi - range.lowestMidi} semitones; EarRiff supports 19. Choose a narrower excerpt.`,
        ],
      };
    }
    if (range.lowestMidi < 0 || range.highestMidi > 127) {
      return { ok: false, errors: ['The melody falls outside the MIDI range after transposition.'] };
    }

    const tempoBpm = parsed.tempoUs ? Math.round(60_000_000 / parsed.tempoUs) : 100;
    const riff: Riff = {
      id: 'midi-import',
      title: titleFromName(fileName),
      composer: 'MIDI import',
      clef: 'treble',
      keySignature,
      timeSignature,
      tempoBpm: Math.min(200, Math.max(40, tempoBpm)),
      keyboardRange: range,
      instrument: 'piano_grand',
      melody,
      accompaniment: {
        chords: accompanimentFor(melody, keySignature, timeSignature),
        pattern: 'block',
      },
    };

    const validation = validateRiff(riff);
    if (!validation.ok) {
      return { ok: false, errors: validation.errors.slice(0, 5) };
    }
    return { ok: true, errors: [], riff };
  } catch (error) {
    return {
      ok: false,
      errors: [error instanceof Error ? error.message : 'Could not parse the MIDI file.'],
    };
  }
}
