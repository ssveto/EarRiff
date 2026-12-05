import { measureTicks, melodyDurationTicks, spellPitch } from '../music/theory';
import { keySignatureGlyphs } from '../music/score';
import type { Riff } from '../types/riff';

const SVG_NS = 'http://www.w3.org/2000/svg';
const TREBLE_BOTTOM = 4 * 7 + 2; // E4
const BASS_BOTTOM = 2 * 7 + 4; // G2
const LEFT_PAD = 66;
const RIGHT_PAD = 56;
const LINE_GAP = 10;

function el<K extends keyof SVGElementTagNameMap>(
  name: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

function text(content: string, x: number, y: number, attrs: Record<string, string | number> = {}): SVGTextElement {
  const node = el('text', { x, y, ...attrs });
  node.textContent = content;
  return node;
}

/**
 * Compact solved-slice staff. It renders only `melody.slice(0, solvedCount)`;
 * the active mystery pitch is never passed in. The placeholder shows a beat
 * slot, not a ledger position.
 */
export class StaffPeek {
  private readonly host: HTMLElement;
  private riff: Riff | null = null;
  private solvedCount = 0;
  private totalNotes = 0;
  private playbackMidi: number | null = null;
  private open = false;

  constructor(host: HTMLElement) {
    this.host = host;
  }

  get isOpen(): boolean {
    return this.open;
  }

  setOpen(open: boolean): void {
    this.open = open;
    this.host.hidden = !open;
    this.host.classList.toggle('is-open', open);
    if (open && this.riff) this.render(this.riff, this.solvedCount, this.totalNotes);
  }

  render(riff: Riff, solvedCount: number, totalNotes: number): void {
    this.riff = riff;
    this.solvedCount = Math.max(0, Math.min(solvedCount, riff.melody.length));
    this.totalNotes = Math.max(totalNotes, riff.melody.length);
    if (!this.open) return;

    const solved = riff.melody.slice(0, this.solvedCount);
    const keyGlyphs = keySignatureGlyphs(riff.keySignature, riff.clef);
    const timeX = 38 + keyGlyphs.length * 8 + 6;
    const leftPad = Math.max(LEFT_PAD, timeX + 18);
    const available = Math.max(320, this.host.clientWidth - 4 || 760);
    const solvedEnd = solved.length > 0 ? melodyDurationTicks(solved) : 0;
    const measure = measureTicks(riff.timeSignature);
    const span = Math.max(measure, solvedEnd + measure);
    const pxPerTick = Math.max(0.075, Math.min(0.19, (available - leftPad - RIGHT_PAD) / span));

    const bottomY = 62;
    const topY = bottomY - 4 * LINE_GAP;
    const height = 100;
    const width = Math.max(available, leftPad + (solvedEnd + measure) * pxPerTick + RIGHT_PAD);

    const svg = el('svg', {
      class: 'staff-svg',
      viewBox: `0 0 ${width} ${height}`,
      width,
      height,
      role: 'img',
      'aria-label': `Staff showing ${this.solvedCount} of ${this.totalNotes} solved notes`,
    });

    for (let line = 0; line < 5; line += 1) {
      const y = topY + line * LINE_GAP;
      svg.append(el('line', { class: 'staff-line', x1: 12, x2: width - 12, y1: y, y2: y }));
    }

    svg.append(text('𝄞', 18, bottomY + 2, { class: 'staff-clef', 'font-size': 40 }));

    const refIndex = riff.clef === 'bass' ? BASS_BOTTOM : TREBLE_BOTTOM;
    const yFor = (index: number): number => bottomY - (index - refIndex) * (LINE_GAP / 2);

    let keyX = 38;
    for (const glyph of keyGlyphs) {
      svg.append(
        text(glyph.kind === 'sharp' ? '♯' : '♭', keyX, yFor(glyph.staffIndex) + 3.5, {
          class: 'staff-key',
          'font-size': 9,
        }),
      );
      keyX += 8;
    }
    svg.append(text(riff.timeSignature, timeX, topY + 8, { class: 'staff-time', 'font-size': 10 }));

    // Barlines cover the whole visible span so the solved slice reads as music.
    const visibleEnd = solvedEnd + measure;
    for (let tick = measure; tick <= visibleEnd; tick += measure) {
      const x = leftPad + tick * pxPerTick;
      svg.append(el('line', { class: 'staff-bar', x1: x, x2: x, y1: topY - 4, y2: bottomY + 4 }));
    }

    const noteSpacing = Math.max(24, 480 * pxPerTick);
    let lastX = leftPad;

    for (const note of solved) {
      const pitch = spellPitch(note.midi, riff.keySignature);
      const index = pitch.octave * 7 + pitch.step;
      const x = leftPad + note.startTicks * pxPerTick;
      lastX = x;
      const y = yFor(index);

      if (index > refIndex + 8) {
        for (let ledger = refIndex + 10; ledger <= index; ledger += 2) {
          const ly = yFor(ledger);
          svg.append(el('line', { class: 'staff-ledger', x1: x - 11, x2: x + 11, y1: ly, y2: ly }));
        }
      } else if (index < refIndex) {
        for (let ledger = refIndex - 2; ledger >= index; ledger -= 2) {
          const ly = yFor(ledger);
          svg.append(el('line', { class: 'staff-ledger', x1: x - 11, x2: x + 11, y1: ly, y2: ly }));
        }
      }

      const group = el('g', { class: 'staff-note', 'data-midi': note.midi });
      if (note.midi === this.playbackMidi) group.classList.add('is-playing');

      if (pitch.accidental !== 0) {
        group.append(
          text(pitch.accidental > 0 ? '♯' : '♭', x - 12, y + 3.5, {
            class: 'staff-accidental',
            'font-size': 11,
          }),
        );
      }

      group.append(
        el('ellipse', {
          class: 'staff-head',
          cx: x,
          cy: y,
          rx: 5.6,
          ry: 4.2,
          transform: `rotate(-18 ${x} ${y})`,
        }),
      );

      // Stems point away from the middle line.
      const stemUp = y >= yFor(refIndex + 4);
      group.append(
        el('line', {
          class: 'staff-stem',
          x1: stemUp ? x + 5.4 : x - 5.4,
          x2: stemUp ? x + 5.4 : x - 5.4,
          y1: y,
          y2: stemUp ? y - 25 : y + 25,
        }),
      );

      svg.append(group);
    }

    // Neutral mystery slot: a beat exists, but no pitch or ledger position.
    const placeholderX = Math.min(
      width - RIGHT_PAD / 2,
      Math.max(lastX + noteSpacing * 0.85, leftPad + solvedEnd * pxPerTick + noteSpacing * 0.5),
    );
    const slot = el('g', { class: 'staff-mystery' });
    slot.append(
      el('rect', {
        x: placeholderX - 12,
        y: topY - 6,
        width: 24,
        height: bottomY - topY + 12,
        rx: 6,
      }),
      text('?', placeholderX, bottomY - 1, { 'text-anchor': 'middle', 'font-size': 15 }),
    );
    svg.append(slot);

    const caption = document.createElement('p');
    caption.className = 'staff-caption';
    caption.innerHTML = `<span class="sr-only">Staff shows ${this.solvedCount} of ${this.totalNotes} notes solved.</span><span aria-hidden="true">Solved ${this.solvedCount}/${this.totalNotes} · ${riff.keySignature} · ${riff.timeSignature}</span>`;

    this.host.replaceChildren(svg, caption);
  }

  setPlayback(midi: number | null): void {
    if (this.playbackMidi === midi) return;
    this.playbackMidi = midi;
    for (const node of this.host.querySelectorAll<SVGGElement>('.staff-note')) {
      const nodeMidi = Number(node.dataset.midi);
      node.classList.toggle('is-playing', midi !== null && nodeMidi === midi);
    }
  }
}
