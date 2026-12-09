import { describe, expect, it } from 'vitest';
import {
  beatTicks,
  beatsPerMeasure,
  diatonicNeighborSet,
  groupByPhrase,
  isBlackKey,
  isCompoundMeter,
  measureTicks,
  midiToFreq,
  midiToSpell,
  parseKeySignature,
  phraseBounds,
  spellPitch,
  ticksToSeconds,
  tonicTriad,
} from '../src/music/theory';
import { odeToJoyOpening } from '../src/data/riffs';

describe('pitch helpers', () => {
  it('converts MIDI to frequency', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 6);
    expect(midiToFreq(60)).toBeCloseTo(261.6256, 3);
    expect(midiToFreq(81)).toBeCloseTo(880, 6);
  });

  it('spells notes using the key signature', () => {
    expect(midiToSpell(60, 'C')).toBe('C4');
    expect(midiToSpell(69, 'Am')).toBe('A4');
    expect(midiToSpell(66, 'G')).toBe('F♯4');
    expect(midiToSpell(70, 'F')).toBe('B♭4');
    expect(midiToSpell(61, 'Db')).toBe('D♭4');
    expect(midiToSpell(75, 'Am')).toBe('D♯5');
  });

  it('parses major and minor keys', () => {
    expect(parseKeySignature('Am')).toMatchObject({ root: 'A', mode: 'minor', accidentalCount: 0 });
    expect(parseKeySignature('F#m')).toMatchObject({ root: 'F#', mode: 'minor', accidentalCount: 3 });
    expect(parseKeySignature('B♭ minor')).toMatchObject({ root: 'Bb', mode: 'minor', accidentalCount: -5 });
    expect(parseKeySignature('C major')).toMatchObject({ root: 'C', mode: 'major', accidentalCount: 0 });
    expect(parseKeySignature('H')).toBeNull();
  });

  it('identifies black keys', () => {
    expect(isBlackKey(61)).toBe(true);
    expect(isBlackKey(60)).toBe(false);
    expect(isBlackKey(66)).toBe(true);
    expect(isBlackKey(67)).toBe(false);
  });

  it('splits spellings into staff steps', () => {
    expect(spellPitch(60, 'C')).toMatchObject({ step: 0, octave: 4, accidental: 0, name: 'C' });
    expect(spellPitch(66, 'G')).toMatchObject({ step: 3, octave: 4, accidental: 1, name: 'F♯' });
    expect(spellPitch(70, 'F')).toMatchObject({ step: 6, octave: 4, accidental: -1, name: 'B♭' });
  });

  it('builds a tonic triad for simple accompaniment', () => {
    expect(tonicTriad('C')).toEqual({ symbol: 'C', midis: [48, 52, 55] });
    expect(tonicTriad('Am')).toEqual({ symbol: 'Am', midis: [57, 60, 64] });
    expect(tonicTriad('F#')).toEqual({ symbol: 'F♯', midis: [54, 58, 61] });
    expect(tonicTriad('H')).toBeNull();
  });
});

describe('time helpers', () => {
  it('converts ticks to seconds at a tempo', () => {
    expect(ticksToSeconds(480, 120)).toBeCloseTo(0.5, 8);
    expect(ticksToSeconds(120, 120)).toBeCloseTo(0.125, 8);
    expect(ticksToSeconds(720, 90)).toBeCloseTo(1, 8);
  });

  it('derives measure length from the time signature', () => {
    expect(measureTicks('4/4')).toBe(1920);
    expect(measureTicks('3/4')).toBe(1440);
    expect(measureTicks('2/4')).toBe(960);
    expect(measureTicks('3/8')).toBe(720);
    expect(measureTicks('6/8')).toBe(1440);
    expect(measureTicks('9/8')).toBe(2160);
    expect(measureTicks('12/8')).toBe(2880);
  });

  it('distinguishes compound meters and their dotted-quarter beats', () => {
    expect(isCompoundMeter('6/8')).toBe(true);
    expect(isCompoundMeter('9/8')).toBe(true);
    expect(isCompoundMeter('12/8')).toBe(true);
    expect(isCompoundMeter('3/8')).toBe(false);
    expect(isCompoundMeter('3/4')).toBe(false);

    expect(beatTicks('6/8')).toBe(720);
    expect(beatTicks('9/8')).toBe(720);
    expect(beatTicks('12/8')).toBe(720);
    expect(beatTicks('3/8')).toBe(720);
    expect(beatTicks('4/4')).toBe(480);
    expect(beatTicks('2/4')).toBe(480);

    expect(beatsPerMeasure('6/8')).toBe(2);
    expect(beatsPerMeasure('9/8')).toBe(3);
    expect(beatsPerMeasure('12/8')).toBe(4);
    expect(beatsPerMeasure('4/4')).toBe(4);
  });
});

describe('phrase and hint helpers', () => {
  it('finds the full phrase around an index', () => {
    expect(phraseBounds(odeToJoyOpening.melody, 0)).toEqual({ start: 0, end: 7 });
    expect(phraseBounds(odeToJoyOpening.melody, 5)).toEqual({ start: 0, end: 7 });
    expect(phraseBounds(odeToJoyOpening.melody, 8)).toEqual({ start: 8, end: 14 });
    expect(phraseBounds(odeToJoyOpening.melody, 14)).toEqual({ start: 8, end: 14 });
  });

  it('groups notes by phrase in order', () => {
    const groups = groupByPhrase(odeToJoyOpening.melody);
    expect(groups).toHaveLength(2);
    expect(groups[0].notes).toHaveLength(8);
    expect(groups[1].notes).toHaveLength(7);
  });

  it('returns the target plus its nearest diatonic neighbours', () => {
    expect(diatonicNeighborSet(69, 'Am')).toEqual([67, 69, 71]);
    expect(diatonicNeighborSet(66, 'G')).toEqual([64, 66, 67]);
    expect(diatonicNeighborSet(60, 'C')).toEqual([59, 60, 62]);
  });
});
