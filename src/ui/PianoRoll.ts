import { beatTicks, isBlackKey, measureTicks, midiToSpell } from '../music/theory';
import {
  insertRollNote,
  moveRollNote,
  removeRollNote,
  resizeRollNote,
  type RollMutation,
} from '../music/roll';
import type { MelodyNote, TimeSignature } from '../types/riff';

const RULER_HEIGHT = 22;
const ROW_HEIGHT = 18;
const PX_PER_16TH = 30;
const PX_PER_TICK = PX_PER_16TH / 120;

export interface PianoRollState {
  notes: readonly MelodyNote[];
  keySignature: string;
  timeSignature: TimeSignature;
  lowestMidi: number;
  highestMidi: number;
  snap: number;
  currentPhrase: number;
  selectedIndex: number | null;
  durationTicks: number;
}

export interface PianoRollDeps {
  onMutate: (notes: MelodyNote[], selected: number | null, message: string) => void;
  onPreview: (midi: number, durationTicks: number) => void;
  onSelect: (index: number | null) => void;
}

interface DragState {
  kind: 'move' | 'resize';
  index: number;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  original: MelodyNote;
  moved: boolean;
  element: HTMLElement;
}

function element<K extends keyof HTMLElementTagNameMap>(
  name: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(name);
  if (className) node.className = className;
  return node;
}

function sameNotes(left: readonly MelodyNote[], right: readonly MelodyNote[]): boolean {
  if (left.length !== right.length) return false;
  return left.every((note, index) => {
    const other = right[index];
    return (
      note.midi === other.midi &&
      note.startTicks === other.startTicks &&
      note.durationTicks === other.durationTicks &&
      note.phrase === other.phrase
    );
  });
}

/**
 * Touch-first piano roll. The grid owns hit testing and drag previews; edits are
 * committed through the same pure roll model used by the unit tests.
 */
export class PianoRoll {
  private readonly host: HTMLElement;
  private readonly deps: PianoRollDeps;
  private readonly gutter: HTMLElement;
  private readonly gutterRows: HTMLElement;
  private readonly scroller: HTMLElement;
  private readonly content: HTMLElement;
  private readonly ruler: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly noteLayer: HTMLElement;

  private state: PianoRollState = {
    notes: [],
    keySignature: 'C',
    timeSignature: '4/4',
    lowestMidi: 60,
    highestMidi: 72,
    snap: 120,
    currentPhrase: 1,
    selectedIndex: null,
    durationTicks: 480,
  };
  private totalTicks = 0;
  private drag: DragState | null = null;
  private tapStart: { x: number; y: number; tick: number; midi: number } | null = null;

  constructor(host: HTMLElement, deps: PianoRollDeps) {
    this.host = host;
    this.deps = deps;

    this.gutter = element('div', 'roll-gutter');
    const gutterSpacer = element('div', 'roll-gutter-spacer');
    this.gutterRows = element('div', 'roll-gutter-rows');
    this.gutter.append(gutterSpacer, this.gutterRows);

    this.scroller = element('div', 'roll-scroll');
    this.content = element('div', 'roll-content');
    this.ruler = element('div', 'roll-ruler');
    this.grid = element('div', 'roll-grid');
    this.noteLayer = element('div', 'roll-notes');
    this.content.append(this.ruler, this.grid, this.noteLayer);
    this.scroller.append(this.content);
    this.host.replaceChildren(this.gutter, this.scroller);

    this.scroller.addEventListener('scroll', () => {
      this.gutterRows.style.transform = `translateY(${-this.scroller.scrollTop}px)`;
    });

    this.grid.addEventListener('pointerdown', (event) => this.handleGridDown(event));
    this.grid.addEventListener('pointerup', (event) => this.handleGridUp(event));
    this.grid.addEventListener('pointercancel', () => {
      this.tapStart = null;
    });

    this.noteLayer.addEventListener('pointerdown', (event) => this.handleNoteDown(event));
    this.noteLayer.addEventListener('dblclick', (event) => this.handleDoubleClick(event));
    this.noteLayer.addEventListener('keydown', (event) => this.handleNoteKeydown(event));

    window.addEventListener('pointermove', this.handlePointerMove, { passive: false });
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  render(state: PianoRollState): void {
    this.state = { ...state, notes: [...state.notes] };
    const scrollLeft = this.scroller.scrollLeft;
    const scrollTop = this.scroller.scrollTop;
    const measure = measureTicks(this.state.timeSignature);
    const end = this.state.notes.reduce(
      (last, note) => Math.max(last, note.startTicks + note.durationTicks),
      0,
    );
    const bars = Math.max(4, Math.ceil(end / measure) + 1);
    this.totalTicks = bars * measure;

    const width = Math.ceil(this.totalTicks * PX_PER_TICK);
    const rows = this.state.highestMidi - this.state.lowestMidi + 1;
    const height = rows * ROW_HEIGHT;
    const contentHeight = RULER_HEIGHT + height;
    this.content.style.width = `${width}px`;
    this.content.style.height = `${contentHeight}px`;
    this.grid.style.top = `${RULER_HEIGHT}px`;
    this.grid.style.height = `${height}px`;
    this.grid.style.backgroundSize = [
      `${measure * PX_PER_TICK}px 100%`,
      `${beatTicks(this.state.timeSignature) * PX_PER_TICK}px 100%`,
      `${120 * PX_PER_TICK}px 100%`,
      `100% ${ROW_HEIGHT}px`,
    ].join(', ');
    this.noteLayer.style.top = `${RULER_HEIGHT}px`;
    this.noteLayer.style.height = `${height}px`;
    this.gutterRows.style.height = `${height}px`;

    this.renderRuler(measure);
    this.renderGutter();
    this.renderNotes();

    this.scroller.scrollLeft = scrollLeft;
    this.scroller.scrollTop = scrollTop;
    this.gutterRows.style.transform = `translateY(${-this.scroller.scrollTop}px)`;
  }

  private renderRuler(measure: number): void {
    this.ruler.replaceChildren();
    const barCount = Math.ceil(this.totalTicks / measure);
    const beat = beatTicks(this.state.timeSignature);
    for (let bar = 0; bar < barCount; bar += 1) {
      const barX = bar * measure * PX_PER_TICK;
      const label = element('span', 'roll-bar-label');
      label.style.left = `${barX + 4}px`;
      label.textContent = String(bar + 1);
      this.ruler.append(label);
      const beats = Math.round(measure / beat);
      for (let index = 1; index < beats; index += 1) {
        const beatMark = element('i', 'roll-beat-mark');
        beatMark.style.left = `${barX + index * beat * PX_PER_TICK}px`;
        this.ruler.append(beatMark);
      }
    }
  }

  private renderGutter(): void {
    this.gutterRows.replaceChildren();
    for (let midi = this.state.highestMidi; midi >= this.state.lowestMidi; midi -= 1) {
      const row = element('div', `roll-pitch${isBlackKey(midi) ? ' is-black' : ''}`);
      row.textContent = midiToSpell(midi, this.state.keySignature);
      this.gutterRows.append(row);
    }
  }

  private renderNotes(): void {
    this.noteLayer.replaceChildren();
    this.state.notes.forEach((note, index) => {
      const block = element('div', 'roll-note');
      block.dataset.index = String(index);
      block.tabIndex = 0;
      block.setAttribute('role', 'button');
      block.setAttribute(
        'aria-label',
        `${midiToSpell(note.midi, this.state.keySignature)}, duration ${note.durationTicks} ticks, phrase ${note.phrase}`,
      );
      this.positionNote(block, note);
      block.classList.add(`phrase-${((note.phrase - 1) % 6) + 1}`);
      if (index === this.state.selectedIndex) block.classList.add('is-selected');
      const handle = element('span', 'roll-handle');
      handle.dataset.handle = 'resize';
      handle.setAttribute('aria-hidden', 'true');
      block.append(handle);
      this.noteLayer.append(block);
    });
  }

  private positionNote(block: HTMLElement, note: MelodyNote): void {
    block.style.left = `${note.startTicks * PX_PER_TICK}px`;
    block.style.top = `${(this.state.highestMidi - note.midi) * ROW_HEIGHT + 1}px`;
    block.style.width = `${Math.max(10, note.durationTicks * PX_PER_TICK - 1)}px`;
    block.style.height = `${ROW_HEIGHT - 2}px`;
  }

  private handleGridDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    const point = this.pointFromEvent(event);
    if (!point) return;
    this.tapStart = { x: event.clientX, y: event.clientY, tick: point.tick, midi: point.midi };
  }

  private handleGridUp(event: PointerEvent): void {
    const start = this.tapStart;
    this.tapStart = null;
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) return;
    const point = this.pointFromEvent(event);
    if (!point) return;

    const result = this.insertAt(point.tick, point.midi);
    if (sameNotes(result.notes, this.state.notes)) return;
    this.deps.onMutate(result.notes, result.selected, 'Note added. Drag to move or resize.');
    const added = result.selected !== null ? result.notes[result.selected] : null;
    if (added) this.deps.onPreview(added.midi, added.durationTicks);
  }

  private insertAt(tick: number, midi: number): RollMutation {
    return insertRollNote(this.state.notes, {
      midi,
      startTicks: tick,
      durationTicks: this.state.durationTicks,
      phrase: this.state.currentPhrase,
      snap: this.state.snap,
    });
  }

  private handleNoteDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    const block = target.closest<HTMLElement>('.roll-note');
    if (!block) return;
    const index = Number(block.dataset.index);
    const note = this.state.notes[index];
    if (!note) return;

    event.preventDefault();
    const isResize = Boolean(target.closest('[data-handle="resize"]'));
    this.select(index);
    this.drag = {
      kind: isResize ? 'resize' : 'move',
      index,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      original: { ...note },
      moved: false,
      element: block,
    };
    try {
      block.setPointerCapture?.(event.pointerId);
    } catch {
      // Synthetic test pointers have no active pointer to capture.
    }
    this.host.classList.add('is-dragging');
  }

  private handlePointerMove = (event: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.startClientX;
    const dy = event.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    event.preventDefault();

    if (drag.kind === 'move') {
      const result = moveRollNote(
        this.state.notes,
        drag.index,
        drag.original.startTicks + dx / PX_PER_TICK,
        drag.original.midi - Math.round(dy / ROW_HEIGHT),
        this.state.snap,
        this.state.lowestMidi,
        this.state.highestMidi,
      );
      const next = result.notes[drag.index];
      if (next) this.positionNote(drag.element, next);
    } else {
      const result = resizeRollNote(
        this.state.notes,
        drag.index,
        drag.original.durationTicks + dx / PX_PER_TICK,
        this.state.snap,
      );
      const next = result.notes[drag.index];
      if (next) this.positionNote(drag.element, next);
    }
  };

  private handlePointerUp = (event: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    this.drag = null;
    this.host.classList.remove('is-dragging');
    if (!drag.moved) return;

    const dx = event.clientX - drag.startClientX;
    const dy = event.clientY - drag.startClientY;
    const result =
      drag.kind === 'move'
        ? moveRollNote(
            this.state.notes,
            drag.index,
            drag.original.startTicks + dx / PX_PER_TICK,
            drag.original.midi - Math.round(dy / ROW_HEIGHT),
            this.state.snap,
            this.state.lowestMidi,
            this.state.highestMidi,
          )
        : resizeRollNote(
            this.state.notes,
            drag.index,
            drag.original.durationTicks + dx / PX_PER_TICK,
            this.state.snap,
          );
    const next = result.notes[result.selected ?? drag.index];
    if (sameNotes(result.notes, this.state.notes)) return;
    this.deps.onMutate(
      result.notes,
      result.selected,
      drag.kind === 'move' ? 'Note moved.' : 'Duration changed.',
    );
    if (next) this.deps.onPreview(next.midi, next.durationTicks);
  };

  private handleDoubleClick(event: MouseEvent): void {
    const block = (event.target as HTMLElement).closest<HTMLElement>('.roll-note');
    if (!block) return;
    const index = Number(block.dataset.index);
    const result = removeRollNote(this.state.notes, index);
    this.deps.onMutate(result.notes, result.selected, 'Note removed.');
  }

  private handleNoteKeydown(event: KeyboardEvent): void {
    const block = (event.target as HTMLElement).closest<HTMLElement>('.roll-note');
    if (!block) return;
    const index = Number(block.dataset.index);
    const note = this.state.notes[index];
    if (!note) return;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      const result = removeRollNote(this.state.notes, index);
      this.deps.onMutate(result.notes, result.selected, 'Note removed.');
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.deps.onPreview(note.midi, note.durationTicks);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const direction = event.key === 'ArrowLeft' ? -1 : 1;
      const result = moveRollNote(
        this.state.notes,
        index,
        note.startTicks + direction * this.state.snap,
        note.midi,
        this.state.snap,
        this.state.lowestMidi,
        this.state.highestMidi,
      );
      if (!sameNotes(result.notes, this.state.notes)) {
        this.deps.onMutate(result.notes, result.selected, 'Note moved.');
      }
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? -1 : 1;
      const result = moveRollNote(
        this.state.notes,
        index,
        note.startTicks,
        note.midi + direction,
        this.state.snap,
        this.state.lowestMidi,
        this.state.highestMidi,
      );
      if (!sameNotes(result.notes, this.state.notes)) {
        this.deps.onMutate(result.notes, result.selected, 'Pitch changed.');
      }
    }
  }

  private select(index: number | null): void {
    for (const node of this.noteLayer.querySelectorAll<HTMLElement>('.roll-note')) {
      node.classList.toggle('is-selected', Number(node.dataset.index) === index);
    }
    this.deps.onSelect(index);
  }

  private pointFromEvent(event: PointerEvent): { tick: number; midi: number } | null {
    const rect = this.grid.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null;
    const row = Math.floor(y / ROW_HEIGHT);
    const midi = this.state.highestMidi - row;
    if (midi < this.state.lowestMidi || midi > this.state.highestMidi) return null;
    return { tick: Math.max(0, x / PX_PER_TICK), midi };
  }
}
