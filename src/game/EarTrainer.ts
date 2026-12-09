import type { Playback, SequenceOptions } from '../audio/AudioEngine';
import { clamp, phraseBounds, ticksToSeconds } from '../music/theory';
import type { InstrumentId, MelodyNote, Riff } from '../types/riff';

export type Direction = 'higher' | 'lower';

export type Feedback =
  | { kind: 'idle' }
  | { kind: 'given'; midi: number }
  | { kind: 'target' }
  | { kind: 'candidate' }
  | { kind: 'miss'; direction: Direction; level: 1 | 2 }
  | { kind: 'payoff'; midi: number }
  | { kind: 'replay' }
  | { kind: 'scrub'; index: number }
  | { kind: 'complete' };

export interface TrainerSnapshot {
  riff: Riff;
  /** Index of the note being hunted. Notes below this index are solved. */
  currentIndex: number;
  /** Index being auditioned via Prev/Next/Replay Target. */
  activeIndex: number;
  solvedCount: number;
  totalNotes: number;
  selectedMidi: number | null;
  missCount: number;
  hintLevel: 0 | 1 | 2;
  direction: Direction | null;
  firstTryHits: number;
  hintsUsed: number;
  totalMisses: number;
  /** One entry per solved target (excludes the anchor), in melody order. */
  firstTryByNote: boolean[];
  completed: boolean;
  busy: boolean;
  feedback: Feedback;
}

export interface TrainerAudio {
  setDefaultInstrument(instrument: InstrumentId): void;
  playNote(midi: number, durationSec: number, time?: number, velocity?: number): void;
  playSequence(notes: readonly MelodyNote[], bpm: number, options?: SequenceOptions): Playback;
  stopAll(): void;
}

export interface TrainerCallbacks {
  onChange: (snapshot: TrainerSnapshot) => void;
  onHighlight: (midi: number | null) => void;
}

export interface TrainerOptions {
  /** Pause after phrase payoff before the next target is previewed. */
  gapMs?: number;
  /** Pause between the given anchor note and the first target. */
  startGapMs?: number;
  /** Injectable for tests. Musical timing still lives in AudioEngine. */
  delay?: (ms: number) => Promise<void>;
}

const defaultDelay = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });

/**
 * Ear-first game loop. Note 1 is given as a tonal anchor; the player hunts
 * notes 2..N in order. Repeated pitches still require an explicit Confirm.
 */
export class EarTrainer {
  private readonly riff: Riff;
  private readonly audio: TrainerAudio;
  private readonly callbacks: TrainerCallbacks;
  private readonly gapMs: number;
  private readonly startGapMs: number;
  private readonly delay: (ms: number) => Promise<void>;

  private currentIndex = 1;
  private activeIndex = 1;
  private selectedMidi: number | null = null;
  private missCount = 0;
  private hintLevel: 0 | 1 | 2 = 0;
  private direction: Direction | null = null;
  private firstTryHits = 0;
  private firstTryByNote: boolean[] = [];
  private hintsUsed = 0;
  private totalMisses = 0;
  private completed = false;
  private busy = false;
  private feedback: Feedback = { kind: 'idle' };

  private runId = 0;
  private seqId = 0;
  private currentPlayback: Playback | null = null;
  private disposed = false;

  constructor(riff: Riff, audio: TrainerAudio, callbacks: TrainerCallbacks, options: TrainerOptions = {}) {
    this.riff = riff;
    this.audio = audio;
    this.callbacks = callbacks;
    this.gapMs = options.gapMs ?? 260;
    this.startGapMs = options.startGapMs ?? 780;
    this.delay = options.delay ?? defaultDelay;
    this.currentIndex = Math.min(1, Math.max(0, riff.melody.length - 1));
    this.activeIndex = this.currentIndex;
  }

  get snapshot(): TrainerSnapshot {
    return {
      riff: this.riff,
      currentIndex: this.currentIndex,
      activeIndex: this.activeIndex,
      solvedCount: this.completed
        ? this.riff.melody.length
        : Math.min(this.currentIndex, this.riff.melody.length),
      totalNotes: this.riff.melody.length,
      selectedMidi: this.selectedMidi,
      missCount: this.missCount,
      hintLevel: this.hintLevel,
      direction: this.direction,
      firstTryHits: this.firstTryHits,
      firstTryByNote: [...this.firstTryByNote],
      hintsUsed: this.hintsUsed,
      totalMisses: this.totalMisses,
      completed: this.completed,
      busy: this.busy,
      feedback: this.feedback,
    };
  }

  async start(): Promise<void> {
    if (this.disposed) return;

    this.runId += 1;
    const run = this.runId;
    this.seqId += 1;
    this.stopPlayback();
    this.audio.stopAll();
    this.audio.setDefaultInstrument(this.riff.instrument);

    this.currentIndex = Math.min(1, Math.max(0, this.riff.melody.length - 1));
    this.activeIndex = this.currentIndex;
    this.selectedMidi = null;
    this.missCount = 0;
    this.hintLevel = 0;
    this.direction = null;
    this.firstTryHits = 0;
    this.firstTryByNote = [];
    this.hintsUsed = 0;
    this.totalMisses = 0;
    this.completed = this.riff.melody.length < 2;
    this.busy = !this.completed;
    this.feedback = this.completed
      ? { kind: 'complete' }
      : { kind: 'given', midi: this.riff.melody[0].midi };
    this.emit();

    if (this.completed) return;

    const anchor = this.riff.melody[0];
    const anchorSeconds = clamp(
      ticksToSeconds(anchor.durationTicks, this.riff.tempoBpm),
      0.45,
      1.1,
    );
    this.audio.playNote(anchor.midi, anchorSeconds, undefined, 0.9);

    await this.delay(this.startGapMs);
    if (this.disposed || run !== this.runId) return;

    this.busy = false;
    this.feedback = { kind: 'target' };
    this.emit();
    this.previewCurrentTarget();
  }

  async restart(): Promise<void> {
    await this.start();
  }

  /** Free sandbox audition. Tapping never penalises and never auto-confirms. */
  tapKey(midi: number): void {
    if (this.disposed) return;

    const note = clamp(Math.round(midi), 0, 127);
    this.activeIndex = this.currentIndex;
    this.selectedMidi = note;
    this.audio.playNote(note, 0.52, undefined, 0.92);

    if (!this.busy && !this.completed) {
      this.feedback = { kind: 'candidate' };
    }
    this.emit();
  }

  async confirm(): Promise<void> {
    if (this.disposed || this.busy || this.completed || this.selectedMidi === null) return;

    const target = this.riff.melody[this.currentIndex];
    if (!target) return;

    if (this.selectedMidi === target.midi) {
      await this.solveCurrent();
      return;
    }

    this.miss(target);
  }

  replayTarget(): void {
    if (this.disposed || this.busy || this.completed) return;

    this.playIndex(this.activeIndex);
    if (this.activeIndex !== this.currentIndex) {
      this.feedback = { kind: 'scrub', index: this.activeIndex };
    } else if (this.selectedMidi !== null) {
      this.feedback = { kind: 'candidate' };
    } else {
      this.feedback = { kind: 'target' };
    }
    this.emit();
  }

  async replaySoFar(): Promise<void> {
    if (this.disposed || this.busy || this.completed || this.currentIndex < 1) return;

    const run = this.runId;
    const seq = (this.seqId += 1);
    const notes = this.riff.melody.slice(0, this.currentIndex);

    this.busy = true;
    this.feedback = { kind: 'replay' };
    this.emit();

    const playback = this.audio.playSequence(notes, this.riff.tempoBpm, {
      instrument: this.riff.instrument,
      onNoteStart: (index) => this.callbacks.onHighlight(notes[index]?.midi ?? null),
      onNoteEnd: () => this.callbacks.onHighlight(null),
    });
    this.currentPlayback = playback;

    await playback.done;
    if (this.disposed || run !== this.runId || seq !== this.seqId) return;

    this.currentPlayback = null;
    this.callbacks.onHighlight(null);
    this.busy = false;

    if (this.activeIndex < this.currentIndex) {
      this.feedback = { kind: 'scrub', index: this.activeIndex };
    } else if (this.selectedMidi !== null) {
      this.feedback = { kind: 'candidate' };
    } else {
      this.feedback = { kind: 'target' };
    }
    this.emit();
  }

  scrub(delta: -1 | 1): void {
    if (this.disposed || this.busy || this.completed) return;

    const next = clamp(this.activeIndex + delta, 0, this.currentIndex);
    if (next === this.activeIndex) return;

    this.activeIndex = next;
    this.selectedMidi = null;
    this.playIndex(next);

    if (next < this.currentIndex) {
      this.feedback = { kind: 'scrub', index: next };
    } else if (this.direction) {
      this.feedback = {
        kind: 'miss',
        direction: this.direction,
        level: this.hintLevel === 2 ? 2 : 1,
      };
    } else {
      this.feedback = { kind: 'target' };
    }
    this.emit();
  }

  stop(): void {
    if (this.disposed) return;
    this.runId += 1;
    this.seqId += 1;
    this.stopPlayback();
    this.audio.stopAll();
    this.busy = false;
    this.emit();
  }

  dispose(): void {
    if (this.disposed) return;
    this.stop();
    this.disposed = true;
  }

  private miss(target: MelodyNote): void {
    const wrong = this.selectedMidi;
    if (wrong === null) return;

    this.missCount += 1;
    this.totalMisses += 1;
    if (this.missCount === 1) this.hintsUsed += 1;
    this.hintLevel = this.missCount >= 2 ? 2 : 1;
    this.direction = wrong < target.midi ? 'higher' : 'lower';

    // Replay the confirmed wrong note so the clash is audible.
    this.audio.playNote(wrong, 0.5, undefined, 0.92);
    this.feedback = {
      kind: 'miss',
      direction: this.direction,
      level: this.hintLevel === 2 ? 2 : 1,
    };
    this.emit();
  }

  private async solveCurrent(): Promise<void> {
    const target = this.riff.melody[this.currentIndex];
    if (!target) return;

    const run = this.runId;
    const seq = (this.seqId += 1);
    if (this.missCount === 0) {
      this.firstTryHits += 1;
      this.firstTryByNote.push(true);
    } else {
      this.firstTryByNote.push(false);
    }

    this.busy = true;
    this.direction = null;
    this.hintLevel = 0;
    this.feedback = { kind: 'payoff', midi: target.midi };
    this.emit();

    const bounds = phraseBounds(this.riff.melody, this.currentIndex);
    const phraseNotes = this.riff.melody.slice(bounds.start, this.currentIndex + 1);
    const playback = this.audio.playSequence(phraseNotes, this.riff.tempoBpm, {
      instrument: this.riff.instrument,
      onNoteStart: (index) => this.callbacks.onHighlight(phraseNotes[index]?.midi ?? null),
      onNoteEnd: () => this.callbacks.onHighlight(null),
    });
    this.currentPlayback = playback;

    await playback.done;
    if (this.disposed || run !== this.runId || seq !== this.seqId) return;

    this.currentPlayback = null;
    this.callbacks.onHighlight(null);

    if (this.currentIndex >= this.riff.melody.length - 1) {
      this.completed = true;
      this.busy = false;
      this.feedback = { kind: 'complete' };
      this.emit();
      return;
    }

    this.currentIndex += 1;
    this.activeIndex = this.currentIndex;
    this.selectedMidi = null;
    this.missCount = 0;
    this.hintLevel = 0;
    this.direction = null;
    this.feedback = { kind: 'target' };
    this.emit();

    await this.delay(this.gapMs);
    if (this.disposed || run !== this.runId) return;

    this.busy = false;
    this.emit();
    if (this.selectedMidi === null) this.previewCurrentTarget();
  }

  private previewCurrentTarget(): void {
    this.playIndex(this.activeIndex);
  }

  private playIndex(index: number): void {
    const note = this.riff.melody[index];
    if (!note) return;
    const seconds = clamp(ticksToSeconds(note.durationTicks, this.riff.tempoBpm), 0.4, 1.2);
    this.audio.playNote(note.midi, seconds, undefined, 0.86);
  }

  private stopPlayback(): void {
    this.currentPlayback?.stop();
    this.currentPlayback = null;
    this.callbacks.onHighlight(null);
  }

  private emit(): void {
    if (this.disposed) return;
    this.callbacks.onChange(this.snapshot);
  }
}
