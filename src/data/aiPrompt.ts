import type { Riff } from '../types/riff';
import { riffToJson } from './transfer';

const SCHEMA_EXAMPLE: Riff = {
  id: 'example-riff',
  title: 'Example Riff',
  composer: 'Traditional',
  clef: 'treble',
  keySignature: 'C',
  timeSignature: '4/4',
  tempoBpm: 100,
  keyboardRange: { lowestMidi: 60, highestMidi: 67 },
  instrument: 'piano_grand',
  melody: [
    { midi: 64, startTicks: 0, durationTicks: 480, phrase: 1 },
    { midi: 64, startTicks: 480, durationTicks: 480, phrase: 1 },
    { midi: 65, startTicks: 960, durationTicks: 480, phrase: 1 },
    { midi: 67, startTicks: 1440, durationTicks: 480, phrase: 1 },
  ],
  accompaniment: {
    chords: [{ startTicks: 0, durationTicks: 1920, symbol: 'C', midis: [48, 55, 60] }],
    pattern: 'block',
  },
};

export function buildAiPrompt(current?: Riff): string {
  const example = current ?? SCHEMA_EXAMPLE;
  return [
    'You are writing a riff for EarRiff, an ear-first piano trainer.',
    'Return ONLY a single JSON object. No prose, no markdown fences.',
    '',
    'HARD RULES',
    '- Pitches are MIDI integers 0-127. Never note-name strings. Middle C = 60.',
    '- Time is integer ticks at 480 PPQ. Quarter = 480, eighth = 240, dotted quarter = 720, sixteenth = 120.',
    '- Melody must be monophonic, sorted by startTicks, non-overlapping.',
    '- Each phrase must contain 4-9 notes. Phrases start at 1, are contiguous, and stay in order.',
    '- keyboardRange must cover every melody note and span 7-19 semitones.',
    '- timeSignature must be one of "4/4", "3/4", "2/4", "3/8", "6/8", "9/8", "12/8".',
    '- keySignature must be a supported key such as "C", "G", "F", "Am", "F#m", or "Bb".',
    '- instrument must be "piano_grand", "synth_lead", or "synth_pluck".',
    '- accompaniment.pattern must be "block", "arpeggio", or "bass".',
    '- accompaniment.chords midis must agree with their chord symbol.',
    '- Use ONLY public-domain melodies or original material. Keep the excerpt 8-16 notes.',
    '- Make it recognizable, stepwise where possible, and playable in one octave.',
    '',
    'VALID EXAMPLE (shape only; replace the music):',
    riffToJson(example),
  ].join('\n');
}
