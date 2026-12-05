import type { AudioEngine } from '../audio/AudioEngine';
import { JamSession, type JamPhase, type JamTick } from '../game/JamSession';
import { midiToSpell, parseTimeSignature } from '../music/theory';
import type { Riff } from '../types/riff';
import { Keyboard } from './Keyboard';

export interface JamDeps {
  audio: AudioEngine;
  getRiffs: () => readonly Riff[];
  onClose: () => void;
}

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Element #${id} is missing from index.html.`);
  return element as T;
}

/** Landscape jam sandbox: count-in, looping left hand, live right hand. */
export class JamView {
  private readonly deps: JamDeps;
  private readonly screen: HTMLElement;
  private readonly select: HTMLSelectElement;
  private readonly tempoInput: HTMLInputElement;
  private readonly tempoValue: HTMLElement;
  private readonly metronomeBtn: HTMLButtonElement;
  private readonly startBtn: HTMLButtonElement;
  private readonly stopBtn: HTMLButtonElement;
  private readonly beatHost: HTMLElement;
  private readonly chordLabel: HTMLElement;
  private readonly status: HTMLElement;
  private readonly keyboard: Keyboard;

  private session: JamSession | null = null;
  private riff: Riff | null = null;
  private running = false;
  private starting = false;
  private metronome = true;

  constructor(deps: JamDeps) {
    this.deps = deps;
    this.screen = byId('jam-screen');
    this.select = byId('jam-riff-select');
    this.tempoInput = byId('jam-tempo');
    this.tempoValue = byId('jam-tempo-value');
    this.metronomeBtn = byId('jam-metronome');
    this.startBtn = byId('jam-start');
    this.stopBtn = byId('jam-stop');
    this.beatHost = byId('jam-beat');
    this.chordLabel = byId('jam-chord');
    this.status = byId('jam-status');
    this.keyboard = new Keyboard(byId('jam-keyboard'), (midi) => this.session?.playKey(midi));

    this.bind();
  }

  show(riffId?: string): void {
    this.buildOptions();
    const riff = this.deps.getRiffs().find((entry) => entry.id === riffId) ?? this.deps.getRiffs()[0];
    if (riff) this.loadRiff(riff);
    this.screen.hidden = false;
    this.status.textContent = 'Press Start for a count-in, then play along.';
    this.status.className = 'jam-status tone-neutral';
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    requestAnimationFrame(() => this.startBtn.focus({ preventScroll: true }));
    this.renderBeat(0);
    this.chordLabel.textContent = '—';
  }

  hide(): void {
    this.stop();
    this.riff = null;
    this.screen.hidden = true;
  }

  private bind(): void {
    byId('jam-close').addEventListener('click', () => this.deps.onClose());
    this.startBtn.addEventListener('click', () => void this.start());
    this.stopBtn.addEventListener('click', () => this.stop());
    this.metronomeBtn.addEventListener('click', () => {
      this.metronome = !this.metronome;
      this.metronomeBtn.setAttribute('aria-pressed', this.metronome ? 'true' : 'false');
      this.metronomeBtn.classList.toggle('on', this.metronome);
      this.metronomeBtn.textContent = this.metronome ? 'Click: On' : 'Click: Off';
      this.session?.setMetronome(this.metronome);
    });

    this.select.addEventListener('change', () => {
      const next = this.deps.getRiffs().find((entry) => entry.id === this.select.value);
      if (!next) return;
      if (this.running && !window.confirm('Stop the loop and switch riffs?')) {
        this.select.value = this.riff?.id ?? '';
        return;
      }
      this.loadRiff(next);
    });

    this.tempoInput.addEventListener('input', () => {
      const bpm = Number(this.tempoInput.value);
      this.tempoValue.textContent = `${bpm} BPM`;
    });

    this.tempoInput.addEventListener('change', () => {
      this.session?.setBpm(Number(this.tempoInput.value));
    });
  }

  private loadRiff(riff: Riff): void {
    this.stop();
    this.riff = riff;
    this.select.value = riff.id;
    this.tempoInput.value = String(riff.tempoBpm);
    this.tempoValue.textContent = `${riff.tempoBpm} BPM`;
    this.keyboard.render(riff);
    this.keyboard.setLabels(true);
    this.deps.audio.setDefaultInstrument(riff.instrument);
    this.chordLabel.textContent = riff.accompaniment.chords[0]?.symbol ?? '—';
    this.renderBeat(0);

    const { numerator } = parseTimeSignature(riff.timeSignature);
    this.beatHost.style.setProperty('--beats', String(numerator));
    this.status.textContent = `${riff.title} · ${riff.keySignature} · ${riff.timeSignature}`;
    this.status.className = 'jam-status tone-neutral';
  }

  private buildOptions(): void {
    const current = this.select.value;
    this.select.replaceChildren(
      ...this.deps.getRiffs().map(
        (riff) => new Option(`${riff.title} — ${midiToSpell(riff.keyboardRange.lowestMidi, riff.keySignature)}`, riff.id),
      ),
    );
    if (current) this.select.value = current;
  }

  private async start(): Promise<void> {
    if (!this.riff || this.running || this.starting) return;
    this.starting = true;
    try {
      try {
        await this.deps.audio.unlock();
      } catch {
        // The loop still starts; silent audio is possible on locked browsers.
      }
      if (!this.riff) return;
      const { numerator } = parseTimeSignature(this.riff.timeSignature);
      this.beatHost.style.setProperty('--beats', String(numerator));
      this.session = new JamSession(this.riff, this.deps.audio, {
        onTick: (tick) => this.handleTick(tick),
        onPhase: (phase) => this.handlePhase(phase),
      });
      this.session.setBpm(Number(this.tempoInput.value));
      this.session.setMetronome(this.metronome);
      this.running = true;
      this.startBtn.disabled = true;
      this.stopBtn.disabled = false;
      this.session.start();
    } finally {
      this.starting = false;
    }
  }

  private stop(): void {
    this.running = false;
    this.startBtn.disabled = false;
    this.stopBtn.disabled = true;
    this.session?.dispose();
    this.session = null;
    this.renderBeat(0);
    if (this.riff) this.chordLabel.textContent = this.riff.accompaniment.chords[0]?.symbol ?? '—';
  }

  private handlePhase(phase: JamPhase): void {
    if (phase === 'countin') this.status.textContent = 'Count-in…';
    if (phase === 'playing') this.status.textContent = 'Looping · play the melody or improvise.';
    if (phase === 'idle') {
      this.running = false;
      this.startBtn.disabled = false;
      this.stopBtn.disabled = true;
    }
    this.status.className = `jam-status tone-${phase === 'playing' ? 'success' : 'info'}`;
  }

  private handleTick(tick: JamTick): void {
    this.renderBeat(tick.phase === 'idle' ? 0 : tick.beat);
    if (tick.phase === 'countin') {
      this.status.textContent = `Count-in ${tick.beat}`;
    } else if (tick.phase === 'playing') {
      this.status.textContent = `Bar ${tick.bar} · beat ${tick.beat}${this.metronome ? '' : ' · click off'}`;
      this.chordLabel.textContent = tick.chord ?? '—';
    }
  }

  private renderBeat(active: number): void {
    const beats = Math.max(
      1,
      Number(this.beatHost.dataset.beats ?? (this.beatHost.style.getPropertyValue('--beats') || 4)),
    );
    if (this.beatHost.childElementCount !== beats) {
      this.beatHost.replaceChildren(
        ...Array.from({ length: beats }, () => {
          const dot = document.createElement('span');
          dot.className = 'jam-beat-dot';
          return dot;
        }),
      );
    }
    [...this.beatHost.children].forEach((dot, index) => {
      dot.classList.toggle('is-on', index === active - 1);
    });
  }
}
