import { describe, expect, it } from 'vitest';
import type { Playback, SequenceOptions } from '../src/audio/AudioEngine';
import { furEliseOpening, odeToJoyOpening } from '../src/data/riffs';
import { EarTrainer, type TrainerSnapshot } from '../src/game/EarTrainer';
import type { InstrumentId, MelodyNote } from '../src/types/riff';

class FakeAudio {
  notes: number[] = [];
  sequences: MelodyNote[][] = [];
  stopAllCount = 0;

  setDefaultInstrument(_instrument: InstrumentId): void {
    // no-op
  }

  playNote(midi: number, _durationSec: number, _time?: number, _velocity?: number): void {
    this.notes.push(midi);
  }

  playSequence(
    notes: readonly MelodyNote[],
    _bpm: number,
    _options?: SequenceOptions,
  ): Playback {
    this.sequences.push(notes.map((note) => ({ ...note })));
    return { done: Promise.resolve(), stop: () => undefined };
  }

  stopAll(): void {
    this.stopAllCount += 1;
  }
}

function makeTrainer(riff = furEliseOpening) {
  const audio = new FakeAudio();
  const snapshots: TrainerSnapshot[] = [];
  const trainer = new EarTrainer(
    riff,
    audio,
    {
      onChange: (snapshot) => snapshots.push(snapshot),
      onHighlight: () => undefined,
    },
    { delay: () => Promise.resolve(), gapMs: 0, startGapMs: 0 },
  );
  return { audio, snapshots, trainer };
}

describe('EarTrainer', () => {
  it('gives note 1 as an anchor and starts hunting note 2', async () => {
    const { audio, trainer } = makeTrainer();
    await trainer.start();

    const snapshot = trainer.snapshot;
    expect(snapshot.currentIndex).toBe(1);
    expect(snapshot.solvedCount).toBe(1);
    expect(snapshot.selectedMidi).toBeNull();
    expect(snapshot.feedback.kind).toBe('target');
    expect(audio.notes).toEqual([76, 75]);
  });

  it('counts a wrong confirm, plays it back, and gives a direction hint', async () => {
    const { audio, trainer } = makeTrainer();
    await trainer.start();
    const before = audio.notes.length;

    trainer.tapKey(76);
    await trainer.confirm();

    const snapshot = trainer.snapshot;
    expect(snapshot.missCount).toBe(1);
    expect(snapshot.hintsUsed).toBe(1);
    expect(snapshot.totalMisses).toBe(1);
    expect(snapshot.direction).toBe('lower');
    expect(snapshot.hintLevel).toBe(1);
    expect(snapshot.feedback.kind).toBe('miss');
    expect(audio.notes.length).toBe(before + 2);
    expect(snapshot.selectedMidi).toBe(76);
  });

  it('dims to nearby candidates on the second miss', async () => {
    const { trainer } = makeTrainer();
    await trainer.start();

    trainer.tapKey(76);
    await trainer.confirm();
    trainer.tapKey(73);
    await trainer.confirm();

    const snapshot = trainer.snapshot;
    expect(snapshot.missCount).toBe(2);
    expect(snapshot.hintsUsed).toBe(1);
    expect(snapshot.totalMisses).toBe(2);
    expect(snapshot.hintLevel).toBe(2);
    expect(snapshot.direction).toBe('higher');
  });

  it('solves a note, plays the phrase payoff, and advances', async () => {
    const { audio, trainer } = makeTrainer();
    await trainer.start();

    trainer.tapKey(76);
    await trainer.confirm();
    trainer.tapKey(75);
    await trainer.confirm();

    const snapshot = trainer.snapshot;
    expect(snapshot.currentIndex).toBe(2);
    expect(snapshot.firstTryHits).toBe(0);
    expect(snapshot.hintLevel).toBe(0);
    expect(snapshot.missCount).toBe(0);
    expect(snapshot.feedback.kind).toBe('target');
    expect(audio.sequences).toHaveLength(1);
    expect(audio.sequences[0].map((note) => note.midi)).toEqual([76, 75]);
  });

  it('requires an explicit confirm for a repeated pitch', async () => {
    const { trainer } = makeTrainer(odeToJoyOpening);
    await trainer.start();

    expect(trainer.snapshot.currentIndex).toBe(1);
    expect(trainer.snapshot.selectedMidi).toBeNull();

    trainer.tapKey(64);
    expect(trainer.snapshot.selectedMidi).toBe(64);
    expect(trainer.snapshot.currentIndex).toBe(1);

    await trainer.confirm();
    expect(trainer.snapshot.currentIndex).toBe(2);
    expect(trainer.snapshot.firstTryHits).toBe(1);
  });

  it('completes a full first-try run', async () => {
    const { audio, trainer } = makeTrainer();
    await trainer.start();

    for (let index = 1; index < furEliseOpening.melody.length; index += 1) {
      trainer.tapKey(furEliseOpening.melody[index].midi);
      await trainer.confirm();
    }

    const snapshot = trainer.snapshot;
    expect(snapshot.completed).toBe(true);
    expect(snapshot.solvedCount).toBe(furEliseOpening.melody.length);
    expect(snapshot.firstTryHits).toBe(furEliseOpening.melody.length - 1);
    expect(snapshot.hintsUsed).toBe(0);
    expect(snapshot.totalMisses).toBe(0);
    expect(snapshot.feedback.kind).toBe('complete');
    expect(audio.sequences).toHaveLength(furEliseOpening.melody.length - 1);
  });

  it('scrubs solved notes and returns to the target', async () => {
    const { trainer } = makeTrainer();
    await trainer.start();
    trainer.tapKey(75);
    await trainer.confirm();

    trainer.scrub(-1);
    expect(trainer.snapshot.activeIndex).toBe(1);
    expect(trainer.snapshot.feedback).toMatchObject({ kind: 'scrub', index: 1 });

    trainer.scrub(1);
    expect(trainer.snapshot.activeIndex).toBe(2);
    expect(trainer.snapshot.feedback.kind).toBe('target');
  });
});
