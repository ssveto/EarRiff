import { clamp, midiToFreq, ticksToSeconds } from '../music/theory';
import type { InstrumentId, MelodyNote } from '../types/riff';

export interface Playback {
  readonly done: Promise<void>;
  stop(): void;
}

export interface SequenceOptions {
  instrument?: InstrumentId;
  velocity?: number;
  onNoteStart?: (index: number) => void;
  onNoteEnd?: (index: number) => void;
}

interface ScheduledNote {
  index: number;
  startSec: number;
  endSec: number;
}

interface SampleEntry {
  midi: number;
  buffer: AudioBuffer;
}

interface SampleManifest {
  samples: Array<{ midi: number; url: string }>;
}

type Source = AudioScheduledSourceNode;

const LOOKAHEAD_SEC = 0.09;
const MIN_DURATION_SEC = 0.05;
const MAX_SAMPLE_BYTES = 2_000_000;

function completedPlayback(): Playback {
  return { done: Promise.resolve(), stop: () => undefined };
}

/**
 * Zero-dependency Web Audio engine.
 *
 * All musical events are scheduled against `AudioContext.currentTime`; the only
 * JavaScript timers here are for resolving the visual playback promise and
 * cleaning up UI callbacks. They never drive note timing.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private dry: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private liveSources = new Set<Source>();
  private samples: SampleEntry[] = [];
  private defaultInstrument: InstrumentId = 'piano_grand';

  setDefaultInstrument(instrument: InstrumentId): void {
    this.defaultInstrument = instrument;
  }

  setVolume(value: number): void {
    if (this.master) this.master.gain.value = clamp(value, 0, 1);
  }

  get isRunning(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Audio clock used by the jam scheduler. Never a UI timer. */
  get currentTime(): number {
    return this.ensureContext().currentTime;
  }

  get hasSamples(): boolean {
    return this.samples.length > 0;
  }

  /** Must be called from a user gesture on mobile browsers. */
  async unlock(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        // Keep going; a later gesture can retry.
      }
    }
    if (ctx.state === 'running') {
      // iOS sometimes needs one silent buffer inside the gesture.
      const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      source.onended = () => source.disconnect();
    }
  }

  playNote(
    midi: number,
    durationSec: number,
    time?: number,
    velocity = 0.82,
    instrument?: InstrumentId,
  ): void {
    let ctx: AudioContext;
    try {
      ctx = this.ensureContext();
    } catch {
      return;
    }
    if (ctx.state === 'suspended') void ctx.resume();

    const when = Math.max(time ?? ctx.currentTime + 0.005, ctx.currentTime + 0.001);
    this.renderVoice(
      ctx,
      clamp(Math.round(midi), 0, 127),
      Math.max(MIN_DURATION_SEC, durationSec),
      when,
      clamp(velocity, 0.02, 1),
      instrument ?? this.defaultInstrument,
    );
  }

  playChord(
    midis: readonly number[],
    durationSec: number,
    time?: number,
    velocity = 0.72,
    instrument?: InstrumentId,
  ): void {
    let ctx: AudioContext;
    try {
      ctx = this.ensureContext();
    } catch {
      return;
    }
    const start = time ?? ctx.currentTime + 0.01;
    midis.forEach((midi, index) => {
      this.playNote(midi, durationSec, start + index * 0.012, velocity, instrument);
    });
  }

  playSequence(notes: readonly MelodyNote[], bpm: number, options: SequenceOptions = {}): Playback {
    let ctx: AudioContext;
    try {
      ctx = this.ensureContext();
    } catch {
      return completedPlayback();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    if (notes.length === 0) return completedPlayback();

    const instrument = options.instrument ?? this.defaultInstrument;
    const velocity = clamp(options.velocity ?? 0.82, 0.02, 1);
    const base = ctx.currentTime + LOOKAHEAD_SEC;
    const firstTick = notes[0].startTicks;
    const lastNote = notes[notes.length - 1];
    const totalSec = ticksToSeconds(lastNote.startTicks - firstTick + lastNote.durationTicks, bpm);
    const scheduled: ScheduledNote[] = [];
    const sources: Source[] = [];

    notes.forEach((note, index) => {
      const offsetSec = ticksToSeconds(note.startTicks - firstTick, bpm);
      const durationSec = Math.max(MIN_DURATION_SEC, ticksToSeconds(note.durationTicks, bpm));
      sources.push(
        ...this.renderVoice(
          ctx,
          clamp(Math.round(note.midi), 0, 127),
          durationSec,
          base + offsetSec,
          velocity,
          instrument,
        ),
      );
      scheduled.push({ index, startSec: offsetSec, endSec: offsetSec + durationSec });
    });

    let resolveDone: () => void = () => undefined;
    const done = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });

    let finished = false;
    let frame = 0;
    let completionTimer = 0;
    let active = new Set<number>();
    const wallBase = performance.now() + Math.max(0, base - ctx.currentTime) * 1000;

    const clearActive = () => {
      for (const index of active) options.onNoteEnd?.(index);
      active = new Set<number>();
    };

    const finish = () => {
      if (finished) return;
      finished = true;
      if (frame) cancelAnimationFrame(frame);
      if (completionTimer) window.clearTimeout(completionTimer);
      clearActive();
      resolveDone();
    };

    const tick = () => {
      if (finished) return;
      const elapsed = (performance.now() - wallBase) / 1000;
      const nowActive = new Set<number>();
      for (const note of scheduled) {
        if (elapsed >= note.startSec && elapsed < note.endSec) nowActive.add(note.index);
      }

      for (const index of nowActive) {
        if (!active.has(index)) options.onNoteStart?.(index);
      }
      for (const index of active) {
        if (!nowActive.has(index)) options.onNoteEnd?.(index);
      }
      active = nowActive;

      if (elapsed < totalSec + 0.15) {
        frame = requestAnimationFrame(tick);
      } else {
        finish();
      }
    };

    frame = requestAnimationFrame(tick);
    // Completion fallback only. Note starts are scheduled by the audio clock above.
    completionTimer = window.setTimeout(finish, (LOOKAHEAD_SEC + totalSec + 0.2) * 1000);

    return {
      done,
      stop: () => {
        if (finished) return;
        for (const source of sources) {
          try {
            source.stop();
          } catch {
            // Already stopped.
          }
        }
        finish();
      },
    };
  }

  stopAll(): void {
    for (const source of [...this.liveSources]) {
      try {
        source.stop();
      } catch {
        // Already stopped.
      }
      this.liveSources.delete(source);
    }
  }

  /**
   * Optional non-blocking sample upgrade. The app never ships samples by default.
   * Manifest shape: { "samples": [{ "midi": 60, "url": "c4.ogg" }] }
   */
  async loadSamplePack(manifestUrl: string): Promise<number> {
    try {
      const ctx = this.ensureContext();
      const manifestResponse = await fetch(manifestUrl, { cache: 'force-cache' });
      if (!manifestResponse.ok) return 0;
      const manifest = (await manifestResponse.json()) as SampleManifest;
      if (!Array.isArray(manifest.samples)) return 0;

      let totalBytes = 0;
      const base = new URL(manifestUrl, window.location.href);
      const entries = await Promise.all(
        manifest.samples.slice(0, 32).map(async (sample): Promise<SampleEntry | null> => {
          if (!Number.isInteger(sample.midi) || sample.midi < 0 || sample.midi > 127) return null;
          try {
            const url = new URL(sample.url, base);
            const response = await fetch(url, { cache: 'force-cache' });
            if (!response.ok) return null;
            const arrayBuffer = await response.arrayBuffer();
            if (totalBytes + arrayBuffer.byteLength > MAX_SAMPLE_BYTES) return null;
            totalBytes += arrayBuffer.byteLength;
            const buffer = await ctx.decodeAudioData(arrayBuffer);
            return { midi: sample.midi, buffer };
          } catch {
            return null;
          }
        }),
      );

      this.samples = entries.filter((entry): entry is SampleEntry => entry !== null);
      return this.samples.length;
    } catch {
      return 0;
    }
  }

  private ensureContext(): AudioContext {
    if (this.ctx) return this.ctx;

    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error('Web Audio is not supported in this browser.');

    const ctx = new Ctor({ latencyHint: 'interactive' });
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.82;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 24;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.24;
    master.connect(compressor);
    compressor.connect(ctx.destination);

    const dry = ctx.createGain();
    dry.gain.value = 0.94;
    dry.connect(master);

    const convolver = ctx.createConvolver();
    convolver.buffer = this.makeImpulse(ctx, 1.45);
    const wet = ctx.createGain();
    wet.gain.value = 0.14;
    const send = ctx.createGain();
    send.gain.value = 1;
    send.connect(convolver);
    convolver.connect(wet);
    wet.connect(master);

    this.master = master;
    this.dry = dry;
    this.reverbSend = send;
    return ctx;
  }

  private makeImpulse(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
      const data = impulse.getChannelData(channel);
      for (let index = 0; index < length; index += 1) {
        const decay = Math.pow(1 - index / length, 3);
        data[index] = (Math.random() * 2 - 1) * decay;
      }
    }
    return impulse;
  }

  private connectVoice(node: AudioNode): void {
    if (!this.dry || !this.reverbSend) throw new Error('Audio graph is not ready.');
    node.connect(this.dry);
    node.connect(this.reverbSend);
  }

  private track(source: Source): void {
    this.liveSources.add(source);
    source.onended = () => {
      this.liveSources.delete(source);
      try {
        source.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  }

  private renderVoice(
    ctx: AudioContext,
    midi: number,
    durationSec: number,
    when: number,
    velocity: number,
    instrument: InstrumentId,
  ): Source[] {
    if (instrument === 'piano_grand' && this.samples.length > 0) {
      return [this.renderSample(ctx, midi, durationSec, when, velocity)];
    }
    if (instrument === 'synth_lead') return this.renderLead(ctx, midi, durationSec, when, velocity);
    if (instrument === 'synth_pluck') return this.renderPluck(ctx, midi, durationSec, when, velocity);
    return this.renderPiano(ctx, midi, durationSec, when, velocity);
  }

  private renderSample(
    ctx: AudioContext,
    midi: number,
    durationSec: number,
    when: number,
    velocity: number,
  ): Source {
    const nearest = this.samples.reduce((best, sample) =>
      Math.abs(sample.midi - midi) < Math.abs(best.midi - midi) ? sample : best,
    );

    const source = ctx.createBufferSource();
    source.buffer = nearest.buffer;
    source.playbackRate.value = Math.pow(2, (midi - nearest.midi) / 12);

    const gain = ctx.createGain();
    const peak = clamp(0.7 * velocity, 0.0001, 1);
    const end = when + durationSec + 0.22;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(peak, when + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    source.connect(gain);
    this.connectVoice(gain);
    source.start(when);
    source.stop(end);
    this.track(source);
    return source;
  }

  private renderPiano(
    ctx: AudioContext,
    midi: number,
    durationSec: number,
    when: number,
    velocity: number,
  ): Source[] {
    const frequency = midiToFreq(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = clamp(frequency * 7, 900, 8000);
    filter.Q.value = 0.4;

    const bus = ctx.createGain();
    bus.gain.value = 1;
    filter.connect(bus);
    this.connectVoice(bus);

    const peak = 0.15 * velocity;
    const decayTo = when + Math.min(0.18, durationSec);
    const end = when + durationSec + Math.min(3.2, Math.max(0.2, durationSec + 0.18));
    const partials = [
      { ratio: 1, gain: 0.72, type: 'triangle' as OscillatorType, detune: 0 },
      { ratio: 2, gain: 0.27, type: 'sine' as OscillatorType, detune: 2 },
      { ratio: 3, gain: 0.11, type: 'sine' as OscillatorType, detune: -3 },
      { ratio: 4.01, gain: 0.045, type: 'sine' as OscillatorType, detune: 3 },
    ];

    const sources: Source[] = [];
    for (const partial of partials) {
      const osc = ctx.createOscillator();
      osc.type = partial.type;
      osc.frequency.value = frequency * partial.ratio;
      osc.detune.value = partial.detune;

      const gain = ctx.createGain();
      const partialPeak = Math.max(0.0001, peak * partial.gain);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(partialPeak, when + 0.005);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, partialPeak * 0.34), decayTo);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gain);
      gain.connect(filter);
      osc.start(when);
      osc.stop(end + 0.02);
      this.track(osc);
      sources.push(osc);
    }
    return sources;
  }

  private renderLead(
    ctx: AudioContext,
    midi: number,
    durationSec: number,
    when: number,
    velocity: number,
  ): Source[] {
    const frequency = midiToFreq(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 6;
    filter.frequency.setValueAtTime(clamp(frequency * 10, 1200, 9000), when);
    filter.frequency.exponentialRampToValueAtTime(
      clamp(frequency * 3, 600, 4000),
      when + Math.min(0.3, durationSec),
    );

    const envelope = ctx.createGain();
    const peak = 0.085 * velocity;
    envelope.gain.setValueAtTime(0.0001, when);
    envelope.gain.exponentialRampToValueAtTime(peak, when + 0.01);
    envelope.gain.setValueAtTime(peak, when + Math.max(0.02, durationSec));
    envelope.gain.exponentialRampToValueAtTime(0.0001, when + durationSec + 0.12);
    filter.connect(envelope);
    this.connectVoice(envelope);

    const mix = ctx.createGain();
    mix.gain.value = 1;
    mix.connect(filter);

    const end = when + durationSec + 0.14;
    const sources: Source[] = [];

    const makeOsc = (type: OscillatorType, ratio: number, detune: number, gainValue: number) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = frequency * ratio;
      osc.detune.value = detune;
      const gain = ctx.createGain();
      gain.gain.value = gainValue;
      osc.connect(gain);
      gain.connect(mix);
      osc.start(when);
      osc.stop(end);
      this.track(osc);
      sources.push(osc);
    };

    makeOsc('sawtooth', 1, -6, 0.5);
    makeOsc('sawtooth', 1, 6, 0.5);
    if (frequency / 2 >= 20) makeOsc('square', 0.5, 0, 0.16);
    return sources;
  }

  private renderPluck(
    ctx: AudioContext,
    midi: number,
    durationSec: number,
    when: number,
    velocity: number,
  ): Source[] {
    const frequency = midiToFreq(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2;
    filter.frequency.setValueAtTime(5000, when);
    filter.frequency.exponentialRampToValueAtTime(360, when + 0.16);

    const envelope = ctx.createGain();
    const peak = 0.13 * velocity;
    const end = when + Math.min(0.7, Math.max(0.12, durationSec + 0.18));
    envelope.gain.setValueAtTime(0.0001, when);
    envelope.gain.exponentialRampToValueAtTime(peak, when + 0.003);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    filter.connect(envelope);
    this.connectVoice(envelope);

    const mix = ctx.createGain();
    mix.gain.value = 1;
    mix.connect(filter);

    const sources: Source[] = [];
    const makeOsc = (type: OscillatorType, gainValue: number) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = frequency;
      const gain = ctx.createGain();
      gain.gain.value = gainValue;
      osc.connect(gain);
      gain.connect(mix);
      osc.start(when);
      osc.stop(end + 0.02);
      this.track(osc);
      sources.push(osc);
    };
    makeOsc('triangle', 0.7);
    makeOsc('sawtooth', 0.3);
    return sources;
  }
}
