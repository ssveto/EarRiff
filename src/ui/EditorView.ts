import type { Playback } from '../audio/AudioEngine';
import type { AudioEngine } from '../audio/AudioEngine';
import { uniqueRiffId } from '../data/library';
import { buildAiPrompt } from '../data/aiPrompt';
import { copyText } from '../data/transfer';
import { beatTicks, measureTicks, midiToSpell, ticksToSeconds, tonicTriad } from '../music/theory';
import {
  cloneNotes,
  maxPhrase,
  phraseCount as countPhrase,
  removeRollNote,
  setRollNotePhrase,
} from '../music/roll';
import { validateRiff, SUPPORTED_TIME_SIGNATURES } from '../music/validate';
import type { InstrumentId, MelodyNote, Riff, TimeSignature } from '../types/riff';
import { Keyboard } from './Keyboard';
import { PianoRoll } from './PianoRoll';

export interface EditorDeps {
  audio: AudioEngine;
  getRiffs: () => readonly Riff[];
  isUserRiff?: (riff: Riff) => boolean;
  onSave: (riff: Riff) => Promise<void> | void;
  onClose: () => void;
}

interface DurationChoice {
  label: string;
  ticks: number;
}

const DURATIONS: readonly DurationChoice[] = [
  { label: 'Whole', ticks: 1920 },
  { label: 'Dotted ½', ticks: 1440 },
  { label: 'Half', ticks: 960 },
  { label: 'Dotted ¼', ticks: 720 },
  { label: 'Quarter', ticks: 480 },
  { label: 'Eighth', ticks: 240 },
  { label: '16th', ticks: 120 },
];

const KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm'];

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Element #${id} is missing from index.html.`);
  return element as T;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

/**
 * Step-input editor for the canonical schema. It deliberately produces a
 * simple tonic accompaniment per bar; users who want real harmony can export
 * the JSON, edit it, and import it again.
 */
export class EditorView {
  private readonly deps: EditorDeps;
  private readonly keyboard: Keyboard;
  private readonly pianoRoll: PianoRoll;
  private readonly panel: HTMLElement;
  private readonly durationsHost: HTMLElement;
  private readonly notesHost: HTMLElement;
  private readonly screen: HTMLElement;
  private readonly titleInput: HTMLInputElement;
  private readonly composerInput: HTMLInputElement;
  private readonly keySelect: HTMLSelectElement;
  private readonly timeSelect: HTMLSelectElement;
  private readonly tempoInput: HTMLInputElement;
  private readonly instrumentSelect: HTMLSelectElement;
  private readonly templateSelect: HTMLSelectElement;
  private readonly phraseLabel: HTMLElement;
  private readonly rangeLabel: HTMLElement;
  private readonly status: HTMLElement;
  private readonly modeSteps: HTMLButtonElement;
  private readonly modeRoll: HTMLButtonElement;
  private readonly rollSnap: HTMLSelectElement;
  private readonly rollPhrase: HTMLSelectElement;
  private readonly rollDelete: HTMLButtonElement;
  private readonly rollSelection: HTMLElement;

  private notes: MelodyNote[] = [];
  private cursorTicks = 0;
  private currentPhrase = 1;
  private durationTicks = 480;
  private windowLowest = 60;
  private templateId = '';
  private previewPlayback: Playback | null = null;
  private mode: 'steps' | 'roll' = 'steps';
  private selectedIndex: number | null = null;
  private snapTicks = 120;
  private history: MelodyNote[][] = [];

  constructor(deps: EditorDeps) {
    this.deps = deps;
    this.screen = byId('editor-screen');
    this.panel = this.screen.querySelector<HTMLElement>('.editor-panel') ?? this.screen;
    this.durationsHost = byId('editor-durations');
    this.notesHost = byId('editor-notes');
    this.titleInput = byId('editor-title');
    this.composerInput = byId('editor-composer');
    this.keySelect = byId('editor-key');
    this.timeSelect = byId('editor-time');
    this.tempoInput = byId('editor-tempo');
    this.instrumentSelect = byId('editor-instrument');
    this.templateSelect = byId('editor-template');
    this.phraseLabel = byId('editor-phrase');
    this.rangeLabel = byId('editor-range');
    this.status = byId('editor-status');
    this.modeSteps = byId('editor-mode-steps');
    this.modeRoll = byId('editor-mode-roll');
    this.rollSnap = byId('roll-snap');
    this.rollPhrase = byId('roll-phrase');
    this.rollDelete = byId('roll-delete');
    this.rollSelection = byId('roll-selection');

    this.keyboard = new Keyboard(byId('editor-keyboard'), (midi) => this.addNote(midi));
    this.pianoRoll = new PianoRoll(byId('editor-roll'), {
      onMutate: (notes, selected, message) => this.applyRollMutation(notes, selected, message),
      onPreview: (midi, durationTicks) => {
        const seconds = Math.min(1.4, Math.max(0.15, ticksToSeconds(durationTicks, this.tempo())));
        this.deps.audio.playNote(midi, seconds, undefined, 0.9, this.instrument());
      },
      onSelect: (index) => this.selectRollNote(index),
    });
    this.buildStaticOptions();
    this.bind();
  }

  show(template: Riff | null): void {
    this.stopPreview();
    this.templateId = template?.id ?? '';
    this.loadIntoForm(template);
    this.screen.hidden = false;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    requestAnimationFrame(() => this.titleInput.focus({ preventScroll: true }));
  }

  hide(): void {
    this.stopPreview();
    this.screen.hidden = true;
  }

  notify(message: string): void {
    this.setStatus(message, 'success');
  }

  private el<T extends HTMLElement>(id: string): T {
    return byId<T>(id);
  }

  private buildStaticOptions(): void {
    this.keySelect.replaceChildren(
      ...KEYS.map((key) => new Option(key, key)),
    );
    this.timeSelect.replaceChildren(
      ...SUPPORTED_TIME_SIGNATURES.map((time) => new Option(time, time)),
    );
    this.instrumentSelect.replaceChildren(
      new Option('Warm piano', 'piano_grand'),
      new Option('Synth lead', 'synth_lead'),
      new Option('Synth pluck', 'synth_pluck'),
    );
    this.durationsHost.replaceChildren(
      ...DURATIONS.map((duration) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'duration-chip';
        button.dataset.ticks = String(duration.ticks);
        button.textContent = duration.label;
        button.setAttribute('aria-pressed', duration.ticks === this.durationTicks ? 'true' : 'false');
        return button;
      }),
    );
  }

  private bind(): void {
    this.el('editor-close').addEventListener('click', () => this.deps.onClose());
    this.modeSteps.addEventListener('click', () => this.setMode('steps'));
    this.modeRoll.addEventListener('click', () => this.setMode('roll'));
    this.rollSnap.addEventListener('change', () => {
      this.snapTicks = Number(this.rollSnap.value) || 120;
      this.renderNotes();
      this.setStatus(`Grid snaps to ${this.snapLabel(this.snapTicks)}.`, 'neutral');
    });
    this.rollPhrase.addEventListener('change', () => this.applyRollPhrase(Number(this.rollPhrase.value)));
    this.rollDelete.addEventListener('click', () => this.deleteSelectedRollNote());
    this.durationsHost.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-ticks]');
      if (!button) return;
      this.durationTicks = Number(button.dataset.ticks);
      for (const chip of this.durationsHost.querySelectorAll<HTMLButtonElement>('[data-ticks]')) {
        chip.setAttribute('aria-pressed', chip === button ? 'true' : 'false');
      }
      this.renderRoll();
    });

    this.el('editor-new-phrase').addEventListener('click', () => {
      if (this.notes.length === 0) return;
      this.currentPhrase += 1;
      this.selectedIndex = null;
      this.renderNotes();
    });
    this.el('editor-undo').addEventListener('click', () => this.undo());
    this.el('editor-clear').addEventListener('click', () => {
      if (this.notes.length > 0 && !window.confirm('Clear every note in this draft?')) return;
      this.pushHistory();
      this.notes = [];
      this.cursorTicks = 0;
      this.currentPhrase = 1;
      this.selectedIndex = null;
      this.renderNotes();
    });
    this.el('editor-octave-down').addEventListener('click', () => this.shiftWindow(-12));
    this.el('editor-octave-up').addEventListener('click', () => this.shiftWindow(12));
    this.el('editor-save').addEventListener('click', () => void this.save());
    this.el('editor-preview').addEventListener('click', () => void this.preview());
    this.el('editor-stop').addEventListener('click', () => this.stopPreview());
    this.el('editor-copy-prompt').addEventListener('click', () => void this.copyPrompt());

    this.notesHost.addEventListener('click', (event) => {
      const chip = (event.target as HTMLElement).closest<HTMLElement>('[data-note-index]');
      if (!chip) return;
      const note = this.notes[Number(chip.dataset.noteIndex)];
      if (note) this.deps.audio.playNote(note.midi, 0.5, undefined, 0.9, this.instrument());
    });

    this.keySelect.addEventListener('change', () => {
      this.renderKeyboard();
      this.renderNotes();
    });
    this.timeSelect.addEventListener('change', () => this.renderNotes());

    this.templateSelect.addEventListener('change', () => {
      const id = this.templateSelect.value;
      if (id === this.templateId) return;
      if (this.notes.length > 0 && !window.confirm('Replace the current draft with this riff?')) {
        this.templateSelect.value = this.templateId;
        return;
      }
      const riff = this.deps.getRiffs().find((entry) => entry.id === id) ?? null;
      this.templateId = id;
      this.loadIntoForm(riff);
    });
  }

  private loadIntoForm(template: Riff | null): void {
    this.notes = template ? template.melody.map((note) => ({ ...note })) : [];
    this.cursorTicks = this.notes.reduce(
      (end, note) => Math.max(end, note.startTicks + note.durationTicks),
      0,
    );
    this.currentPhrase = this.notes.length > 0 ? this.notes[this.notes.length - 1].phrase : 1;
    this.windowLowest = template?.keyboardRange.lowestMidi ?? 60;
    this.durationTicks = 480;
    this.selectedIndex = null;
    this.history = [];
    this.snapTicks = 120;
    this.rollSnap.value = '120';

    this.titleInput.value = template?.title ?? '';
    this.composerInput.value = template?.composer ?? '';
    this.keySelect.value = template?.keySignature ?? 'C';
    this.timeSelect.value = template?.timeSignature ?? '4/4';
    this.tempoInput.value = String(template?.tempoBpm ?? 100);
    this.instrumentSelect.value = template?.instrument ?? 'piano_grand';

    this.buildTemplateOptions();
    this.templateSelect.value = this.templateId;
    for (const chip of this.durationsHost.querySelectorAll<HTMLButtonElement>('[data-ticks]')) {
      chip.setAttribute('aria-pressed', Number(chip.dataset.ticks) === this.durationTicks ? 'true' : 'false');
    }
    this.setMode('steps', false);
    this.renderKeyboard();
    this.renderNotes();
    this.setStatus('Tap keys to add notes. Phrases must hold 4–9 notes.', 'neutral');
  }

  private buildTemplateOptions(): void {
    const options: HTMLOptionElement[] = [new Option('Blank draft', '')];
    for (const riff of this.deps.getRiffs()) {
      const suffix = this.deps.isUserRiff?.(riff) ? ' (yours)' : '';
      options.push(new Option(`${riff.title}${suffix}`, riff.id));
    }
    this.templateSelect.replaceChildren(...options);
  }

  private shiftWindow(delta: number): void {
    this.windowLowest = Math.min(108, Math.max(12, this.windowLowest + delta));
    this.renderKeyboard();
    this.renderNotes();
  }

  private renderKeyboard(): void {
    this.keyboard.render(this.draftRiff());
    this.keyboard.setLabels(true);
    this.rangeLabel.textContent = `${midiToSpell(this.windowLowest, this.keySelect.value)} – ${midiToSpell(this.windowLowest + 12, this.keySelect.value)}`;
  }

  private addNote(midi: number): void {
    this.pushHistory();
    const note: MelodyNote = {
      midi,
      startTicks: this.cursorTicks,
      durationTicks: this.durationTicks,
      phrase: this.currentPhrase,
    };
    this.notes.push(note);
    this.cursorTicks += this.durationTicks;
    this.selectedIndex = null;
    this.deps.audio.playNote(midi, 0.5, undefined, 0.92, this.instrument());
    this.renderNotes();

    if (countPhrase(this.notes, this.currentPhrase) >= 9) {
      this.currentPhrase += 1;
      this.renderNotes();
    }
  }

  private pushHistory(): void {
    this.history.push(cloneNotes(this.notes));
    if (this.history.length > 80) this.history.shift();
  }

  private undo(): void {
    const previous = this.history.pop();
    if (!previous) return;
    this.notes = previous;
    this.selectedIndex = null;
    this.cursorTicks = this.notes.reduce(
      (end, note) => Math.max(end, note.startTicks + note.durationTicks),
      0,
    );
    this.currentPhrase = Math.max(1, maxPhrase(this.notes));
    this.renderNotes();
    this.setStatus('Undid the last edit.', 'neutral');
  }

  private setMode(mode: 'steps' | 'roll', announce = true): void {
    this.mode = mode;
    this.panel.classList.toggle('is-roll', mode === 'roll');
    this.modeSteps.setAttribute('aria-pressed', mode === 'steps' ? 'true' : 'false');
    this.modeRoll.setAttribute('aria-pressed', mode === 'roll' ? 'true' : 'false');
    if (mode === 'roll') {
      this.selectedIndex = null;
      this.renderNotes();
      if (announce) {
        this.setStatus('Grid mode. Tap a cell to add or remove a note; drag to move; drag the right edge to resize.', 'neutral');
      }
    } else if (announce) {
      this.setStatus('Step mode. Tap keys to append notes at the cursor.', 'neutral');
    }
  }

  private snapLabel(ticks: number): string {
    if (ticks >= 480) return 'a quarter note';
    if (ticks >= 240) return 'an eighth note';
    return 'a 16th note';
  }

  private applyRollMutation(notes: MelodyNote[], selected: number | null, message: string): void {
    this.pushHistory();
    this.notes = notes;
    this.selectedIndex = selected;
    this.cursorTicks = this.notes.reduce(
      (end, note) => Math.max(end, note.startTicks + note.durationTicks),
      0,
    );
    this.currentPhrase = Math.min(this.currentPhrase, Math.max(1, maxPhrase(this.notes)));
    this.renderNotes();
    if (!this.status.className.includes('tone-warn')) this.setStatus(message, 'neutral');
  }

  private selectRollNote(index: number | null): void {
    this.selectedIndex = index;
    this.updateRollControls();
  }

  private applyRollPhrase(phrase: number): void {
    const nextPhrase = Math.max(1, Math.round(phrase));
    if (this.selectedIndex !== null) {
      const result = setRollNotePhrase(this.notes, this.selectedIndex, nextPhrase);
      this.applyRollMutation(result.notes, result.selected, `Note moved to phrase ${nextPhrase}.`);
      return;
    }
    this.currentPhrase = nextPhrase;
    this.renderNotes();
  }

  private deleteSelectedRollNote(): void {
    if (this.selectedIndex === null) return;
    const result = removeRollNote(this.notes, this.selectedIndex);
    this.applyRollMutation(result.notes, result.selected, 'Note removed.');
  }

  private renderRoll(): void {
    if (this.mode !== 'roll') {
      this.updateRollControls();
      return;
    }
    const midis = this.notes.map((note) => note.midi);
    const lowest = Math.min(this.windowLowest, ...midis);
    const highest = Math.max(this.windowLowest + 12, ...midis);
    this.pianoRoll.render({
      notes: this.notes,
      keySignature: this.keySelect.value,
      timeSignature: this.timeSelect.value as TimeSignature,
      lowestMidi: Math.max(0, lowest),
      highestMidi: Math.min(127, highest),
      snap: this.snapTicks,
      currentPhrase: this.currentPhrase,
      selectedIndex: this.selectedIndex,
      durationTicks: this.durationTicks,
    });
    this.updateRollControls();
  }

  private updateRollControls(): void {
    const selected = this.selectedIndex !== null ? this.notes[this.selectedIndex] : null;
    this.rollDelete.disabled = !selected;
    this.rollSelection.textContent = selected
      ? `${midiToSpell(selected.midi, this.keySelect.value)} · ${selected.durationTicks} ticks · Phrase ${selected.phrase}`
      : 'Tap a cell to add. Drag a note to move; drag its right edge to resize.';

    const nextPhrase = Math.max(this.currentPhrase, maxPhrase(this.notes) + 1, 1);
    const options = Array.from({ length: nextPhrase }, (_, index) => new Option(`Phrase ${index + 1}`, String(index + 1)));
    this.rollPhrase.replaceChildren(...options);
    this.rollPhrase.value = String(this.currentPhrase);
  }

  private renderNotes(): void {
    const key = this.keySelect.value;
    this.phraseLabel.textContent = `Phrase ${this.currentPhrase}`;

    if (this.notes.length === 0) {
      this.notesHost.innerHTML = '<span class="editor-empty">No notes yet. Tap a key below.</span>';
      this.renderRoll();
      this.setStatus('Tap keys to add notes. Phrases must hold 4–9 notes.', 'neutral');
      return;
    }

    const chips: string[] = [];
    let previousPhrase = 0;
    this.notes.forEach((note, index) => {
      if (note.phrase !== previousPhrase) {
        if (previousPhrase !== 0) chips.push('<span class="editor-phrase-divider" aria-hidden="true"></span>');
        chips.push(`<span class="editor-phrase-tag">P${note.phrase}</span>`);
        previousPhrase = note.phrase;
      }
      const last = index === this.notes.length - 1 ? ' is-last' : '';
      chips.push(
        `<button type="button" class="editor-note${last}" data-note-index="${index}" title="Preview note">${escapeHtml(
          midiToSpell(note.midi, key),
        )}</button>`,
      );
    });
    chips.push('<span class="editor-cursor" aria-hidden="true"></span>');
    this.notesHost.innerHTML = chips.join('');

    const counts = new Map<number, number>();
    for (const note of this.notes) counts.set(note.phrase, (counts.get(note.phrase) ?? 0) + 1);
    const problems: string[] = [];
    for (const [phrase, count] of counts) {
      if (count < 4 || count > 9) problems.push(`Phrase ${phrase} has ${count}; needs 4–9.`);
    }
    this.renderRoll();
    if (problems.length > 0) {
      this.setStatus(problems.join(' '), 'warn');
    } else {
      const beat = beatTicks(this.timeSelect.value);
      this.setStatus(`${this.notes.length} notes. Next note starts at beat ${(this.cursorTicks / beat + 1).toFixed(0)}.`, 'neutral');
    }
  }

  private draftRiff(): Riff {
    const lowest = Math.max(0, Math.min(120, this.windowLowest));
    return {
      id: 'editor-draft',
      title: this.titleInput.value.trim() || 'Untitled riff',
      composer: this.composerInput.value.trim() || 'Original',
      clef: 'treble',
      keySignature: this.keySelect.value,
      timeSignature: this.timeSelect.value as TimeSignature,
      tempoBpm: this.tempo(),
      keyboardRange: { lowestMidi: lowest, highestMidi: Math.min(127, lowest + 12) },
      instrument: this.instrument(),
      melody: this.notes.map((note) => ({ ...note })),
      accompaniment: { chords: this.accompanimentFor(this.notes), pattern: 'block' },
    };
  }

  private accompanimentFor(notes: readonly MelodyNote[]): Riff['accompaniment']['chords'] {
    if (notes.length === 0) return [];
    const triad = tonicTriad(this.keySelect.value, 3);
    if (!triad) return [];
    const measure = measureTicks(this.timeSelect.value);
    const end = notes.reduce((last, note) => Math.max(last, note.startTicks + note.durationTicks), 0);
    const chords: Riff['accompaniment']['chords'] = [];
    for (let start = 0; start < end; start += measure) {
      chords.push({
        startTicks: start,
        durationTicks: measure,
        symbol: triad.symbol,
        midis: [...triad.midis],
      });
    }
    return chords;
  }

  private savedRange(): { lowestMidi: number; highestMidi: number } {
    if (this.notes.length === 0) return { lowestMidi: 60, highestMidi: 72 };
    let low = Math.min(...this.notes.map((note) => note.midi));
    let high = Math.max(...this.notes.map((note) => note.midi));
    while (high - low < 7) {
      if (high < 127) high += 1;
      else if (low > 0) low -= 1;
      else break;
    }
    return { lowestMidi: low, highestMidi: high };
  }

  private buildRiff(): Riff {
    const title = this.titleInput.value.trim() || 'Untitled riff';
    const taken = this.deps.getRiffs().map((riff) => riff.id);
    return {
      id: uniqueRiffId(title, taken),
      title,
      composer: this.composerInput.value.trim() || 'Original',
      clef: 'treble',
      keySignature: this.keySelect.value,
      timeSignature: this.timeSelect.value as TimeSignature,
      tempoBpm: this.tempo(),
      keyboardRange: this.savedRange(),
      instrument: this.instrument(),
      melody: this.notes.map((note) => ({ ...note })),
      accompaniment: { chords: this.accompanimentFor(this.notes), pattern: 'block' },
    };
  }

  private async save(): Promise<void> {
    const riff = this.buildRiff();
    const result = validateRiff(riff);
    if (!result.ok) {
      this.setStatus(result.errors.slice(0, 4).join(' '), 'error');
      return;
    }
    this.stopPreview();
    try {
      await this.deps.onSave(riff);
      this.setStatus(`Saved “${riff.title}” to this device.`, 'success');
    } catch (error) {
      this.setStatus(error instanceof Error ? error.message : 'Could not save the riff.', 'error');
    }
  }

  private async preview(): Promise<void> {
    if (this.notes.length === 0) {
      this.setStatus('Add a few notes before previewing.', 'warn');
      return;
    }
    this.stopPreview();
    const draft = this.draftRiff();
    const playback = this.deps.audio.playSequence(draft.melody, draft.tempoBpm, {
      instrument: draft.instrument,
      onNoteStart: (index) => this.keyboard.setPlayback(draft.melody[index]?.midi ?? null),
      onNoteEnd: () => this.keyboard.setPlayback(null),
    });
    this.previewPlayback = playback;
    this.setStatus('Previewing…', 'neutral');
    await playback.done;
    if (this.previewPlayback === playback) this.previewPlayback = null;
    this.keyboard.setPlayback(null);
  }

  private stopPreview(): void {
    this.previewPlayback?.stop();
    this.previewPlayback = null;
    this.keyboard.setPlayback(null);
  }

  private async copyPrompt(): Promise<void> {
    const copied = await copyText(buildAiPrompt(this.buildRiff()));
    this.setStatus(
      copied
        ? 'AI prompt copied. Paste it into any assistant, then import the JSON it returns.'
        : 'Clipboard unavailable. Copy the prompt from the exported JSON instead.',
      copied ? 'success' : 'warn',
    );
  }

  private tempo(): number {
    const value = Number(this.tempoInput.value);
    return Number.isFinite(value) ? Math.min(300, Math.max(20, Math.round(value))) : 100;
  }

  private instrument(): InstrumentId {
    return this.instrumentSelect.value as InstrumentId;
  }

  private setStatus(message: string, tone: 'neutral' | 'warn' | 'error' | 'success'): void {
    this.status.textContent = message;
    this.status.className = `editor-status tone-${tone}`;
  }
}
