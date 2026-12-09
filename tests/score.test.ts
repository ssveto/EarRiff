import { describe, expect, it } from 'vitest';
import {
  beamGroups,
  decomposeRests,
  keyAlterations,
  keySignatureGlyphs,
  measureCount,
  noteValue,
  tiePairs,
} from '../src/music/score';
import type { MelodyNote } from '../src/types/riff';

function note(midi: number, startTicks: number, durationTicks: number): MelodyNote {
  return { midi, startTicks, durationTicks, phrase: 1 };
}

describe('score engraving helpers', () => {
  it('classifies note values, dots, hollow heads, and flags', () => {
    expect(noteValue(1920)).toMatchObject({ baseTicks: 1920, hollow: true, flags: 0, dotted: false });
    expect(noteValue(1440)).toMatchObject({ baseTicks: 960, hollow: true, dotted: true });
    expect(noteValue(720)).toMatchObject({ baseTicks: 480, hollow: false, dotted: true });
    expect(noteValue(480)).toMatchObject({ baseTicks: 480, flags: 0 });
    expect(noteValue(240)).toMatchObject({ baseTicks: 240, flags: 1 });
    expect(noteValue(120)).toMatchObject({ baseTicks: 120, flags: 2 });
  });

  it('splits silent gaps into readable rests', () => {
    expect(decomposeRests(480, 2400)).toEqual([
      { startTicks: 480, durationTicks: 1920, symbol: 'whole' },
      { startTicks: 2400, durationTicks: 480, symbol: 'quarter' },
    ]);
    expect(decomposeRests(0, 100)).toEqual([]);
  });

  it('ties only contiguous identical sustained pitches', () => {
    const tied = [note(60, 0, 960), note(60, 960, 960), note(62, 1920, 960)];
    expect(tiePairs(tied)).toEqual([{ from: 0, to: 1 }]);
    expect(tiePairs([note(60, 0, 960), note(60, 1080, 960)])).toEqual([]);
    expect(tiePairs([note(60, 0, 480), note(60, 480, 480)])).toEqual([]);
    expect(tiePairs([note(60, 0, 960), note(60, 960, 240)])).toEqual([]);
  });

  it('derives key-signature glyph counts and alterations', () => {
    expect(keySignatureGlyphs('C', 'treble')).toEqual([]);
    expect(keySignatureGlyphs('G', 'treble')).toEqual([{ kind: 'sharp', staffIndex: 38 }]);
    expect(keySignatureGlyphs('Bb', 'treble').map((glyph) => glyph.kind)).toEqual(['flat', 'flat']);

    const g = keyAlterations('G');
    expect(g.get(3)).toBe(1);
    expect(g.get(0)).toBeUndefined();
    const bb = keyAlterations('Bb');
    expect(bb.get(6)).toBe(-1);
    expect(bb.get(2)).toBe(-1);
  });

  it('groups adjacent short notes into beat-sized beams', () => {
    const eighths = [note(60, 0, 240), note(62, 240, 240), note(64, 480, 240), note(65, 720, 240)];
    expect(beamGroups(eighths, '4/4')).toEqual([
      { indexes: [0, 1], flags: 1 },
      { indexes: [2, 3], flags: 1 },
    ]);

    const sixteenths = [note(60, 0, 120), note(62, 120, 120), note(64, 240, 120), note(65, 360, 120)];
    expect(beamGroups(sixteenths, '4/4')).toEqual([{ indexes: [0, 1, 2, 3], flags: 2 }]);
  });

  it('does not beam across rests, bar lines, or non-beamed values', () => {
    expect(beamGroups([note(60, 0, 240), note(62, 360, 240)], '4/4')).toEqual([]);
    expect(beamGroups([note(60, 0, 240), note(62, 240, 240), note(64, 480, 480)], '4/4')).toEqual([
      { indexes: [0, 1], flags: 1 },
    ]);
    expect(beamGroups([note(60, 0, 720), note(62, 0, 240)], '3/8')).toEqual([]);
  });

  it('beams 3/8 eighth-note groups across the whole measure', () => {
    const notes = [note(60, 0, 240), note(62, 240, 240), note(64, 480, 240)];
    expect(beamGroups(notes, '3/8')).toEqual([{ indexes: [0, 1, 2], flags: 1 }]);
  });

  it('beams compound meter in dotted-quarter beats', () => {
    const notes = [0, 240, 480, 720, 960, 1200].map((start, index) =>
      note(60 + index, start, 240),
    );
    expect(beamGroups(notes, '6/8')).toEqual([
      { indexes: [0, 1, 2], flags: 1 },
      { indexes: [3, 4, 5], flags: 1 },
    ]);
    expect(beamGroups([note(60, 0, 240), note(62, 240, 240), note(64, 720, 240)], '6/8')).toEqual([
      { indexes: [0, 1], flags: 1 },
    ]);
    expect(beamGroups(notes, '9/8')).toHaveLength(2);
  });

  it('groups 16ths inside one compound beat', () => {
    const notes = [0, 120, 240, 360, 480, 600].map((start, index) => note(60 + index, start, 120));
    expect(beamGroups(notes, '6/8')).toEqual([{ indexes: [0, 1, 2, 3, 4, 5], flags: 2 }]);
  });

  it('engraves a full compound measure as a whole-measure rest', () => {
    expect(decomposeRests(0, 1440, '6/8')).toEqual([
      { startTicks: 0, durationTicks: 1440, symbol: 'whole' },
    ]);
    expect(decomposeRests(0, 1440, '4/4')).toEqual([
      { startTicks: 0, durationTicks: 960, symbol: 'half' },
      { startTicks: 960, durationTicks: 480, symbol: 'quarter' },
    ]);
    // A partial beat is still spelled with the simple values.
    expect(decomposeRests(720, 720, '6/8')).toEqual([
      { startTicks: 720, durationTicks: 480, symbol: 'quarter' },
      { startTicks: 1200, durationTicks: 240, symbol: 'eighth' },
    ]);
  });

  it('counts measures from the final note end', () => {
    expect(measureCount([note(60, 0, 1920)], 1920)).toBe(1);
    expect(measureCount([note(60, 0, 1921)], 1920)).toBe(2);
    expect(measureCount([], 1920)).toBe(1);
  });
});
