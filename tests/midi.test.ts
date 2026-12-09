import { describe, expect, it } from 'vitest';
import { inspectMidiFile, parseMidiFile } from '../src/data/midi';

function vlq(value: number): number[] {
  if (value < 0x80) return [value];
  const bytes: number[] = [];
  let remaining = value;
  bytes.unshift(remaining & 0x7f);
  remaining >>= 7;
  while (remaining > 0) {
    bytes.unshift((remaining & 0x7f) | 0x80);
    remaining >>= 7;
  }
  return bytes;
}

function u32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function buildMidi(
  midis: readonly number[],
  options: { numerator?: number; denominatorPower?: number; tempoUs?: number; division?: number } = {},
): ArrayBuffer {
  const { numerator = 4, denominatorPower = 2, tempoUs = 500_000, division = 480 } = options;
  const events: number[] = [];
  events.push(0, 0xff, 0x51, 0x03, (tempoUs >> 16) & 0xff, (tempoUs >> 8) & 0xff, tempoUs & 0xff);
  events.push(0, 0xff, 0x58, 0x04, numerator, denominatorPower, 24, 8);

  midis.forEach((midi) => {
    events.push(0, 0x90, midi, 100);
    events.push(...vlq(480), 0x80, midi, 64);
  });

  const track = [...u32(events.length), ...events];
  return new Uint8Array([
    ...Array.from(new TextEncoder().encode('MThd')),
    ...u32(6),
    0,
    0,
    0,
    1,
    (division >> 8) & 0xff,
    division & 0xff,
    ...Array.from(new TextEncoder().encode('MTrk')),
    ...track,
  ]).buffer;
}

function buildMultiTrackMidi(tracks: ReadonlyArray<{ name: string; midis: readonly number[] }>): ArrayBuffer {
  const trackChunks: number[] = [];
  for (const { name, midis } of tracks) {
    const events: number[] = [0, 0xff, 0x03, name.length, ...Array.from(new TextEncoder().encode(name))];
    midis.forEach((midi) => {
      events.push(0, 0x90, midi, 100);
      events.push(...vlq(480), 0x80, midi, 64);
    });
    trackChunks.push(...Array.from(new TextEncoder().encode('MTrk')), ...u32(events.length), ...events);
  }
  return new Uint8Array([
    ...Array.from(new TextEncoder().encode('MThd')),
    ...u32(6),
    0,
    1,
    0,
    tracks.length,
    0x01,
    0xe0,
    ...trackChunks,
  ]).buffer;
}

describe('MIDI import', () => {
  it('extracts a monophonic melody and legal phrases', () => {
    const result = parseMidiFile(buildMidi([60, 62, 64, 65, 67, 65, 64, 62]), 'ode.mid');
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.riff?.melody).toHaveLength(8);
    expect(result.riff?.melody[0]).toMatchObject({ midi: 60, startTicks: 0, phrase: 1 });
    expect(result.riff?.melody[1].startTicks).toBe(480);
    expect(result.riff?.tempoBpm).toBe(120);
    expect(result.riff?.timeSignature).toBe('4/4');
    expect(result.riff?.title).toBe('ode');
  });

  it('splits long melodies into 4-9 note phrases', () => {
    const result = parseMidiFile(buildMidi(Array.from({ length: 19 }, (_, index) => 60 + (index % 5))), 'long.mid');
    expect(result.ok).toBe(true);
    const phrases = new Map<number, number>();
    for (const note of result.riff?.melody ?? []) phrases.set(note.phrase, (phrases.get(note.phrase) ?? 0) + 1);
    expect([...phrases.values()].every((count) => count >= 4 && count <= 9)).toBe(true);
  });

  it('accepts compound meter and keeps the 6/8 signature', () => {
    const result = parseMidiFile(
      buildMidi([60, 62, 64, 65, 67, 65, 64, 62], { numerator: 6, denominatorPower: 3 }),
      'compound.mid',
    );
    expect(result.ok).toBe(true);
    expect(result.riff?.timeSignature).toBe('6/8');
  });

  it('still rejects meters outside the supported list', () => {
    const result = parseMidiFile(
      buildMidi([60, 62, 64, 65, 67, 65, 64, 62], { numerator: 5, denominatorPower: 3 }),
      'quintuple.mid',
    );
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('5/8');
  });

  it('rejects melodies wider than the 19-semitone window', () => {
    const result = parseMidiFile(
      buildMidi(Array.from({ length: 8 }, (_, index) => 40 + index * 6)),
      'wide.mid',
    );
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('semitones');
  });

  it('rejects non-MIDI data', () => {
    const result = parseMidiFile(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]).buffer);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('MThd');
  });

  it('lists tracks and imports the manually selected one', () => {
    const file = buildMultiTrackMidi([
      { name: 'Bass', midis: [36, 38, 40, 41] },
      { name: 'Melody', midis: [72, 74, 76, 77, 79, 77, 76, 74] },
    ]);
    const inspection = inspectMidiFile(file);
    expect(inspection.ok).toBe(true);
    expect(inspection.tracks.map((track) => track.name)).toEqual(['Bass', 'Melody']);
    expect(inspection.tracks.find((track) => track.recommended)?.name).toBe('Melody');

    const selected = parseMidiFile(file, 'multi.mid', { trackIndex: 0 });
    expect(selected.ok).toBe(true);
    expect(selected.riff?.melody.map((note) => note.midi).slice(0, 4)).toEqual([36, 38, 40, 41]);
  });

  it('transposes a low melody into a comfortable octave on request', () => {
    const file = buildMultiTrackMidi([{ name: 'Low', midis: [36, 38, 40, 41] }]);
    const result = parseMidiFile(file, 'low.mid', { transpose: true });
    expect(result.ok).toBe(true);
    expect(result.riff?.melody[0].midi).toBe(60);
    expect(result.riff?.keyboardRange.lowestMidi).toBeGreaterThanOrEqual(60);
  });
});
