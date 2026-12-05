import { isBlackKey, midiToSpell } from '../music/theory';
import type { Riff } from '../types/riff';

export interface KeyboardState {
  selectedMidi: number | null;
  hintLevel: 0 | 1 | 2;
  hintMidis: readonly number[];
  solvedMidis: readonly number[];
  playbackMidi: number | null;
}

export class Keyboard {
  private readonly host: HTMLElement;
  private readonly onPress: (midi: number) => void;
  private readonly keys = new Map<number, HTMLButtonElement>();
  private riff: Riff | null = null;
  private labelsOn = false;

  private selectedMidi: number | null = null;
  private hintLevel: 0 | 1 | 2 = 0;
  private hintMidis = new Set<number>();
  private solvedMidis = new Set<number>();
  private playbackMidi: number | null = null;

  constructor(host: HTMLElement, onPress: (midi: number) => void) {
    this.host = host;
    this.onPress = onPress;
    this.host.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  render(riff: Riff): void {
    this.riff = riff;
    this.selectedMidi = null;
    this.hintLevel = 0;
    this.hintMidis = new Set();
    this.solvedMidis = new Set();
    this.playbackMidi = null;
    this.host.replaceChildren();
    this.keys.clear();

    const bed = document.createElement('div');
    bed.className = 'key-bed';

    const whiteRow = document.createElement('div');
    whiteRow.className = 'white-row';

    const blackLayer = document.createElement('div');
    blackLayer.className = 'black-layer';

    const whites: number[] = [];
    for (let midi = riff.keyboardRange.lowestMidi; midi <= riff.keyboardRange.highestMidi; midi += 1) {
      if (!isBlackKey(midi)) whites.push(midi);
    }

    const whiteIndex = new Map<number, number>();
    whites.forEach((midi, index) => whiteIndex.set(midi, index));

    for (const midi of whites) {
      whiteRow.appendChild(this.createKey(midi, 'white'));
    }

    const unit = whites.length > 0 ? 100 / whites.length : 100;
    const blackWidth = unit * 0.62;

    for (let midi = riff.keyboardRange.lowestMidi; midi <= riff.keyboardRange.highestMidi; midi += 1) {
      if (!isBlackKey(midi)) continue;
      const previousWhiteIndex = whiteIndex.get(midi - 1);
      const boundary = previousWhiteIndex === undefined ? 0 : previousWhiteIndex + 1;
      const center = Math.min(
        100 - blackWidth / 2 - 0.35,
        Math.max(blackWidth / 2 + 0.35, boundary * unit),
      );

      const key = this.createKey(midi, 'black');
      key.style.width = `${blackWidth}%`;
      key.style.left = `${center}%`;
      blackLayer.appendChild(key);
    }

    bed.append(whiteRow, blackLayer);
    this.host.append(bed);
    this.host.classList.toggle('labels-on', this.labelsOn);
    this.applyState();
  }

  setLabels(on: boolean): void {
    this.labelsOn = on;
    this.host.classList.toggle('labels-on', on);
  }

  update(state: KeyboardState): void {
    this.selectedMidi = state.selectedMidi;
    this.hintLevel = state.hintLevel;
    this.hintMidis = new Set(state.hintMidis);
    this.solvedMidis = new Set(state.solvedMidis);
    this.playbackMidi = state.playbackMidi;
    this.applyState();
  }

  setPlayback(midi: number | null): void {
    if (this.playbackMidi === midi) return;
    const previous = this.playbackMidi;
    this.playbackMidi = midi;
    if (previous !== null) this.keys.get(previous)?.classList.remove('is-playing');
    if (midi !== null) this.keys.get(midi)?.classList.add('is-playing');
  }

  private createKey(midi: number, kind: 'white' | 'black'): HTMLButtonElement {
    const key = document.createElement('button');
    key.type = 'button';
    key.className = `key ${kind}`;
    key.dataset.midi = String(midi);

    const name = this.riff ? midiToSpell(midi, this.riff.keySignature) : String(midi);
    const shortName = kind === 'black' ? name.replace(/\d+$/, '') : name;
    key.setAttribute('aria-label', name);
    key.setAttribute('aria-pressed', 'false');

    const label = document.createElement('span');
    label.className = 'key-label';
    label.textContent = shortName;
    key.appendChild(label);

    key.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      this.onPress(midi);
    });

    key.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.onPress(midi);
      }
    });

    this.keys.set(midi, key);
    return key;
  }

  private applyState(): void {
    for (const [midi, key] of this.keys) {
      const selected = midi === this.selectedMidi;
      const solved = this.solvedMidis.has(midi);
      const hinting = this.hintLevel >= 2;
      const hint = hinting && this.hintMidis.has(midi);
      const dimmed = hinting && !hint && !solved && !selected;
      const playing = midi === this.playbackMidi;

      key.classList.toggle('is-selected', selected);
      key.classList.toggle('is-solved', solved);
      key.classList.toggle('is-hint', hint);
      key.classList.toggle('is-dimmed', dimmed);
      key.classList.toggle('is-playing', playing);
      key.setAttribute('aria-pressed', selected ? 'true' : 'false');
    }
  }
}
