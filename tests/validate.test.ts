import { describe, expect, it } from 'vitest';
import { furEliseOpening, odeToJoyOpening, RIFFS } from '../src/data/riffs';
import { validateRiff } from '../src/music/validate';

function clone<T>(value: T): T {
  return structuredClone(value);
}

describe('built-in riffs', () => {
  it('all validate', () => {
    for (const riff of RIFFS) {
      const result = validateRiff(riff);
      expect(result.errors, riff.id).toEqual([]);
      expect(result.ok, riff.id).toBe(true);
    }
  });

  it('uses the canonical Für Elise fixture', () => {
    expect(furEliseOpening.melody).toHaveLength(9);
    expect(furEliseOpening.melody[0].midi).toBe(76);
    expect(furEliseOpening.melody[8]).toMatchObject({ midi: 69, startTicks: 960, durationTicks: 480 });
    expect(furEliseOpening.timeSignature).toBe('3/8');
  });

  it('keeps repeated Ode to Joy notes as distinct melody entries', () => {
    expect(odeToJoyOpening.melody[0].midi).toBe(64);
    expect(odeToJoyOpening.melody[1].midi).toBe(64);
    expect(odeToJoyOpening.melody[0].startTicks).not.toBe(odeToJoyOpening.melody[1].startTicks);
  });
});

describe('validation failures', () => {
  it('rejects note-name strings instead of MIDI integers', () => {
    const riff = clone(furEliseOpening) as unknown as { melody: Array<Record<string, unknown>> };
    riff.melody[0].midi = 'E5';
    const result = validateRiff(riff);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('melody[0].midi');
  });

  it('rejects floating-point tick values', () => {
    const riff = clone(furEliseOpening);
    riff.melody[1].startTicks = 120.5;
    const result = validateRiff(riff);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('startTicks');
  });

  it('rejects a keyboard range that does not cover the melody', () => {
    const riff = clone(furEliseOpening);
    riff.keyboardRange = { lowestMidi: 70, highestMidi: 77 };
    const result = validateRiff(riff);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('lowestMidi');
  });

  it('rejects a keyboard span outside 7-19 semitones', () => {
    const riff = clone(furEliseOpening);
    riff.keyboardRange = { lowestMidi: 69, highestMidi: 73 };
    const result = validateRiff(riff);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('span');
  });

  it('rejects short phrases', () => {
    const riff = clone(furEliseOpening);
    riff.melody[0].phrase = 1;
    for (let index = 1; index < riff.melody.length; index += 1) {
      riff.melody[index].phrase = index < 3 ? 1 : 2;
    }
    // Phrase 2 has 6 notes, but phrase 1 has 3.
    const result = validateRiff(riff);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('Phrase 1');
  });

  it('rejects unsupported time signatures', () => {
    const riff = clone(furEliseOpening) as unknown as { timeSignature: string };
    riff.timeSignature = '5/4';
    const result = validateRiff(riff);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('timeSignature');
  });

  it('rejects overlapping monophonic melody notes', () => {
    const riff = clone(furEliseOpening);
    riff.melody[1].startTicks = 60;
    const result = validateRiff(riff);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('overlaps');
  });

  it('rejects unknown instruments', () => {
    const riff = clone(furEliseOpening) as unknown as { instrument: string };
    riff.instrument = 'theremin';
    const result = validateRiff(riff);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('instrument');
  });
});
