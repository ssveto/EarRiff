import type { InstrumentId, Riff } from '../types/riff';
import { melodyDurationTicks, parseTimeSignature, ticksToSeconds } from '../music/theory';
import { measureTicks } from '../music/theory';

export interface JamAudio {
  setDefaultInstrument(instrument: InstrumentId): void;
  playNote(midi: number, durationSec: number, time?: number, velocity?: number, instrument?: InstrumentId): void;
  playChord(midis: readonly number[], durationSec: number, time?: number, velocity?: number, instrument?: InstrumentId): void;
  stopAll(): void;
  readonly currentTime: number;
}

export type JamPhase = 'idle' | 'countin' | 'playing';

export interface JamTick {
  phase: JamPhase;
  /** 1-based beat inside the bar. */
  beat: number;
  /** 1-based bar since the loop started. */
  bar: number;
  chord: string | null;
}

export interface JamCallbacks {
  onTick: (tick: JamTick) => void;
  onPhase: (phase: JamPhase) => void;
}

const SCHEDULER_MS = 25;
const LOOKAHEAD_SEC = 0.22;
const START_DELAY_SEC = 0.14;

/**
 * Looping accompaniment. Notes are scheduled on the AudioContext clock. The
 * JavaScript interval only decides how far ahead to schedule, the same
 * lookahead pattern used by sequencers; it never triggers a note directly.
 */
export class JamSession {
  private readonly riff: Riff;
  private readonly audio: JamAudio;
  private readonly callbacks: JamCallbacks;

  private bpm: number;
  private metronome = true;
  private phase: JamPhase = 'idle';
  private loopTicks = 0;
  private beatSec = 0;
  private loopSec = 0;
  private countInBeats = 4;
  private numerator = 4;

  private timer = 0;
  private frame = 0;
  private startAt = 0;
  private loopStart = 0;
  private nextLoopStart = 0;
  private lastBeatKey = '';
  private disposed = false;

  constructor(riff: Riff, audio: JamAudio, callbacks: JamCallbacks) {
    this.riff = riff;
    this.audio = audio;
    this.callbacks = callbacks;
    this.bpm = riff.tempoBpm;
    this.recomputeTiming();
  }

  get isRunning(): boolean {
    return this.phase !== 'idle';
  }

  get tempo(): number {
    return this.bpm;
  }

  setBpm(bpm: number): void {
    const next = Math.round(Math.min(200, Math.max(40, bpm)));
    if (next === this.bpm) return;
    this.bpm = next;
    this.recomputeTiming();
    if (this.isRunning) {
      this.stop();
      this.start();
    }
  }

  setMetronome(on: boolean): void {
    this.metronome = on;
  }

  start(): void {
    if (this.disposed || this.isRunning) return;
    this.audio.setDefaultInstrument(this.riff.instrument);
    this.recomputeTiming();

    const now = this.audio.currentTime;
    this.startAt = now + START_DELAY_SEC;
    this.loopStart = this.startAt + this.countInBeats * this.beatSec;
    this.nextLoopStart = this.loopStart;
    this.lastBeatKey = '';
    this.phase = 'countin';

    if (this.metronome) {
      for (let beat = 0; beat < this.countInBeats; beat += 1) {
        this.click(this.startAt + beat * this.beatSec, beat === 0);
      }
    }

    this.callbacks.onPhase(this.phase);
    this.emitTick(now);
    this.timer = window.setInterval(() => this.schedule(), SCHEDULER_MS);
    this.frame = requestAnimationFrame(() => this.animate());
    this.schedule();
  }

  stop(): void {
    if (this.timer) window.clearInterval(this.timer);
    if (this.frame) cancelAnimationFrame(this.frame);
    this.timer = 0;
    this.frame = 0;
    this.phase = 'idle';
    this.lastBeatKey = '';
    this.audio.stopAll();
    this.callbacks.onPhase(this.phase);
    this.callbacks.onTick({ phase: 'idle', beat: 0, bar: 0, chord: null });
  }

  dispose(): void {
    if (this.disposed) return;
    this.stop();
    this.disposed = true;
  }

  /** Play a live note from the on-screen keyboard. */
  playKey(midi: number): void {
    this.audio.playNote(midi, 0.75, undefined, 0.92, this.riff.instrument);
  }

  /** Preview the accompaniment once without starting the loop. */
  preview(): void {
    if (this.isRunning) return;
    this.audio.setDefaultInstrument(this.riff.instrument);
    const start = this.audio.currentTime + 0.08;
    this.scheduleLoop(start);
  }

  private recomputeTiming(): void {
    const { numerator, denominator } = parseTimeSignature(this.riff.timeSignature);
    this.numerator = numerator;
    this.beatSec = (60 / this.bpm) * (4 / denominator);
    this.countInBeats = numerator;
    const melodyEnd = melodyDurationTicks(this.riff.melody);
    const chordEnd = this.riff.accompaniment.chords.reduce(
      (end, chord) => Math.max(end, chord.startTicks + chord.durationTicks),
      0,
    );
    const measure = measureTicks(this.riff.timeSignature);
    const end = Math.max(melodyEnd, chordEnd, measure);
    this.loopTicks = Math.ceil(end / measure) * measure;
    this.loopSec = ticksToSeconds(this.loopTicks, this.bpm);
  }

  private schedule(): void {
    if (this.disposed || this.phase === 'idle') return;
    const now = this.audio.currentTime;
    if (now >= this.loopStart && this.phase === 'countin') {
      this.phase = 'playing';
      this.callbacks.onPhase(this.phase);
    }
    // A backgrounded tab can leave nextLoopStart far in the past. Skip the
    // missed loops instead of firing a burst of stale notes.
    if (this.nextLoopStart < now - 0.25) {
      this.loopStart = now + LOOKAHEAD_SEC;
      this.nextLoopStart = this.loopStart;
    }
    while (this.nextLoopStart < now + LOOKAHEAD_SEC) {
      this.scheduleLoop(this.nextLoopStart);
      this.nextLoopStart += this.loopSec;
    }
  }

  private scheduleLoop(loopStart: number): void {
    for (const chord of this.riff.accompaniment.chords) {
      const when = loopStart + ticksToSeconds(chord.startTicks, this.bpm);
      const duration = Math.max(0.12, ticksToSeconds(chord.durationTicks, this.bpm));
      const midis = chord.midis.length > 0 ? chord.midis : [];
      if (midis.length === 0) continue;

      if (this.riff.accompaniment.pattern === 'bass') {
        const lowest = Math.min(...midis);
        this.audio.playNote(lowest, duration * 0.92, when, 0.5, this.riff.instrument);
      } else if (this.riff.accompaniment.pattern === 'arpeggio') {
        const step = duration / midis.length;
        midis.forEach((midi, index) => {
          this.audio.playNote(midi, Math.max(0.16, step * 0.92), when + step * index, 0.4, this.riff.instrument);
        });
      } else {
        this.audio.playChord(midis, duration * 0.9, when, 0.42, this.riff.instrument);
      }
    }

    if (this.metronome) {
      for (let beat = 0; beat < this.numerator; beat += 1) {
        this.click(loopStart + beat * this.beatSec, beat === 0);
      }
    }
  }

  private click(when: number, accent: boolean): void {
    this.audio.playNote(accent ? 88 : 81, 0.045, when, accent ? 0.34 : 0.2, 'synth_pluck');
  }

  private animate(): void {
    if (this.disposed || this.phase === 'idle') return;
    this.emitTick(this.audio.currentTime);
    this.frame = requestAnimationFrame(() => this.animate());
  }

  private emitTick(now: number): void {
    if (this.phase === 'countin') {
      const elapsed = Math.max(0, now - this.startAt);
      const beat = Math.min(this.countInBeats, Math.floor(elapsed / this.beatSec) + 1);
      const key = `c${beat}`;
      if (key !== this.lastBeatKey) {
        this.lastBeatKey = key;
        this.callbacks.onTick({ phase: 'countin', beat, bar: 0, chord: null });
      }
      return;
    }
    if (this.phase !== 'playing') return;

    const elapsed = Math.max(0, now - this.loopStart);
    const beatIndex = Math.floor(elapsed / this.beatSec);
    const beat = (beatIndex % this.numerator) + 1;
    const bar = Math.floor(beatIndex / this.numerator) + 1;
    const tickInLoop = (elapsed % this.loopSec) * (this.loopTicks / this.loopSec);
    const chord = [...this.riff.accompaniment.chords]
      .reverse()
      .find((entry) => entry.startTicks <= tickInLoop)?.symbol ?? null;

    const key = `${beat}:${bar}:${chord ?? ''}`;
    if (key !== this.lastBeatKey) {
      this.lastBeatKey = key;
      this.callbacks.onTick({ phase: 'playing', beat, bar, chord });
    }
  }
}
