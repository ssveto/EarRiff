import type { AudioEngine, Playback } from '../audio/AudioEngine';
import { getPoolEntry } from '../data/pool';
import {
  beamGroups,
  decomposeRests,
  keyAlterations,
  keySignatureGlyphs,
  noteValue,
  tiePairs,
  type BeamGroup,
} from '../music/score';
import { measureTicks, melodyDurationTicks, spellPitch } from '../music/theory';
import type { Riff } from '../types/riff';

const SVG_NS = 'http://www.w3.org/2000/svg';
const LINE_GAP = 10;
const TREBLE_BOTTOM = 30; // E4
const BASS_BOTTOM = 18; // G2
const STAFF_LEFT = 34;
const MUSIC_LEFT = 72;
const RIGHT_PAD = 28;
const TARGET_WIDTH = 980;
const MIN_SYSTEM_WIDTH = 640;
const PX_PER_QUARTER = 54;
const BASE_PX_PER_TICK = PX_PER_QUARTER / 480;
const MAX_PX_PER_TICK = 0.28;
const TITLE_HEIGHT = 78;
const SYSTEM_HEIGHT = 124;

const SCORE_STYLE = `
  .score-title { fill: #1c1814; font-family: ui-rounded, "Segoe UI", system-ui, sans-serif; font-size: 22px; font-weight: 800; letter-spacing: -0.03em; }
  .score-subtitle { fill: #6d5f50; font-family: ui-rounded, "Segoe UI", system-ui, sans-serif; font-size: 11px; font-weight: 600; }
  .staff-line, .staff-ledger, .staff-stem { stroke: #2d2620; stroke-width: 1; }
  .staff-ledger { stroke-width: 1.2; }
  .staff-bar { stroke: #2d2620; stroke-width: 1.2; }
  .staff-beam { stroke: #2d2620; stroke-width: 3; stroke-linecap: round; }
  .staff-clef { fill: #6b4a1e; font-family: "Noto Music", "Segoe UI Symbol", serif; }
  .staff-time { fill: #2d2620; font-weight: 800; }
  .staff-head { fill: #1c1814; }
  .staff-head.is-hollow { fill: #f8f3e8; stroke: #1c1814; stroke-width: 1.2; }
  .staff-accidental { fill: #6b4a1e; font-weight: 800; }
  .staff-rest { fill: #3a322b; font-family: "Noto Music", "Segoe UI Symbol", serif; }
  .staff-tie { fill: none; stroke: #2d2620; stroke-width: 1.1; }
  .staff-note.is-playing .staff-head { fill: #b96e0c; }
  .staff-note.is-playing .staff-stem { stroke: #b96e0c; }
`;

const REST_GLYPHS: Record<string, string> = {
  whole: '\u{1D13B}',
  half: '\u{1D13C}',
  quarter: '\u{1D13D}',
  eighth: '\u{1D13E}',
  '16th': '\u{1D13F}',
};

function el<K extends keyof SVGElementTagNameMap>(
  name: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

function text(value: string, x: number, y: number, attrs: Record<string, string | number> = {}): SVGTextElement {
  const node = el('text', { x, y, ...attrs });
  node.textContent = value;
  return node;
}

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Element #${id} is missing from index.html.`);
  return element as T;
}

export interface SheetDeps {
  audio: AudioEngine;
  getRiffs: () => readonly Riff[];
  onClose: () => void;
}

/**
 * Read-only full-score viewer. It reuses the same diatonic staff mapping as the
 * solved-slice peek, then adds key/time signatures, rests, ties, note values,
 * print styling, and a standalone SVG download.
 */
export class SheetView {
  private readonly deps: SheetDeps;
  private readonly screen: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly title: HTMLElement;
  private readonly caption: HTMLElement;
  private readonly select: HTMLSelectElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly stopBtn: HTMLButtonElement;

  private riff: Riff | null = null;
  private playback: Playback | null = null;

  constructor(deps: SheetDeps) {
    this.deps = deps;
    this.screen = byId('sheet-screen');
    this.stage = byId('sheet-stage');
    this.title = byId('sheet-title');
    this.caption = byId('sheet-caption');
    this.select = byId('sheet-riff-select');
    this.playBtn = byId('sheet-play');
    this.stopBtn = byId('sheet-stop');

    byId('sheet-close').addEventListener('click', () => this.deps.onClose());
    byId('sheet-print').addEventListener('click', () => this.print());
    byId('sheet-svg').addEventListener('click', () => this.downloadSvg());
    this.playBtn.addEventListener('click', () => void this.play());
    this.stopBtn.addEventListener('click', () => this.stop());
    this.select.addEventListener('change', () => {
      const riff = this.deps.getRiffs().find((entry) => entry.id === this.select.value);
      if (riff) this.show(riff);
    });

    document.addEventListener('keydown', (event) => {
      if (this.screen.hidden || event.key !== 'Escape') return;
      event.preventDefault();
      this.deps.onClose();
    });
  }

  get isOpen(): boolean {
    return !this.screen.hidden;
  }

  show(riff: Riff): void {
    this.stop();
    this.riff = riff;
    this.buildOptions();
    this.select.value = riff.id;
    this.screen.hidden = false;
    this.render();
    requestAnimationFrame(() => this.playBtn.focus({ preventScroll: true }));
  }

  hide(): void {
    this.stop();
    this.screen.hidden = true;
    this.riff = null;
  }

  private buildOptions(): void {
    const options = this.deps.getRiffs().map((riff) => new Option(riff.title, riff.id));
    this.select.replaceChildren(...options);
  }

  private render(): void {
    const riff = this.riff;
    if (!riff) return;
    this.title.textContent = riff.title;
    this.stage.replaceChildren(this.buildScoreSvg(riff));
    const publicDomain = this.publicDomainLabel(riff);
    this.caption.textContent = `${riff.melody.length} notes · ${riff.composer} · ${riff.keySignature} · ${riff.timeSignature} · ${riff.tempoBpm} BPM · ${publicDomain}`;
    this.playBtn.disabled = false;
    this.stopBtn.disabled = true;
  }

  private publicDomainLabel(riff: Riff): string {
    return getPoolEntry(riff.id) ? 'public-domain melody' : 'local user riff';
  }

  private buildScoreSvg(riff: Riff): SVGSVGElement {
    const measure = measureTicks(riff.timeSignature);
    const totalTicks = melodyDurationTicks(riff.melody);
    const totalMeasures = Math.max(1, Math.ceil(totalTicks / measure));
    const glyphs = keySignatureGlyphs(riff.keySignature, riff.clef);
    const musicLeft = MUSIC_LEFT + glyphs.length * 9 + 26;
    const usable = TARGET_WIDTH - musicLeft - RIGHT_PAD;
    const maxMeasures = Math.max(1, Math.floor(usable / (measure * BASE_PX_PER_TICK)));
    const systems = Math.max(1, Math.ceil(totalMeasures / maxMeasures));
    const measuresPerSystem = Math.max(1, Math.ceil(totalMeasures / systems));
    const systemTicks = measuresPerSystem * measure;
    const pxPerTick = Math.min(
      MAX_PX_PER_TICK,
      Math.max(BASE_PX_PER_TICK, usable / Math.max(1, systemTicks)),
    );
    const width = Math.max(MIN_SYSTEM_WIDTH, musicLeft + systemTicks * pxPerTick + RIGHT_PAD);
    const height = TITLE_HEIGHT + systems * SYSTEM_HEIGHT + 28;

    const svg = el('svg', {
      class: 'staff-svg score-svg',
      viewBox: `0 0 ${width} ${height}`,
      width,
      height,
      role: 'img',
      'aria-label': `Sheet music for ${riff.title}, ${riff.melody.length} notes in ${riff.keySignature}`,
      xmlns: SVG_NS,
    });
    const style = el('style');
    style.textContent = SCORE_STYLE;
    svg.append(style);

    svg.append(
      text(riff.title, 40, 30, { class: 'score-title' }),
      text(
        `${riff.composer} · ${riff.keySignature} · ${riff.timeSignature} · ${riff.tempoBpm} BPM`,
        40,
        50,
        { class: 'score-subtitle' },
      ),
    );

    const alterations = keyAlterations(riff.keySignature);
    const refIndex = riff.clef === 'bass' ? BASS_BOTTOM : TREBLE_BOTTOM;
    const positions = new Map<number, { x: number; y: number; system: number }>();
    const beams = beamGroups(riff.melody, riff.timeSignature);
    const beamedIndexes = new Set(beams.flatMap((group) => group.indexes));

    for (let system = 0; system < systems; system += 1) {
      const topY = TITLE_HEIGHT + system * SYSTEM_HEIGHT;
      const bottomY = topY + 4 * LINE_GAP;
      const midpoint = topY + 2 * LINE_GAP;
      const systemBars = Math.min(measuresPerSystem, totalMeasures - system * measuresPerSystem);
      const yFor = (index: number): number => bottomY - (index - refIndex) * (LINE_GAP / 2);

      for (let line = 0; line < 5; line += 1) {
        const y = topY + line * LINE_GAP;
        svg.append(el('line', { class: 'staff-line', x1: STAFF_LEFT, x2: width - RIGHT_PAD, y1: y, y2: y }));
      }

      svg.append(
        text(riff.clef === 'bass' ? '𝄢' : '𝄞', STAFF_LEFT + 8, bottomY + 2, {
          class: 'staff-clef',
          'font-size': 40,
        }),
      );

      let keyX = MUSIC_LEFT - 2;
      for (const glyph of glyphs) {
        svg.append(
          text(glyph.kind === 'sharp' ? '♯' : '♭', keyX, yFor(glyph.staffIndex) + 4, {
            class: 'staff-accidental',
            'font-size': 13,
          }),
        );
        keyX += 9;
      }

      if (system === 0) {
        svg.append(
          text(riff.timeSignature.split('/')[0], keyX + 12, midpoint - 3, {
            class: 'staff-time',
            'font-size': 15,
            'text-anchor': 'middle',
          }),
          text(riff.timeSignature.split('/')[1], keyX + 12, midpoint + 13, {
            class: 'staff-time',
            'font-size': 15,
            'text-anchor': 'middle',
          }),
        );
      }

      for (let bar = 1; bar <= systemBars; bar += 1) {
        const x = musicLeft + bar * measure * pxPerTick;
        svg.append(el('line', { class: 'staff-bar', x1: x, x2: x, y1: topY - 4, y2: bottomY + 4 }));
        if (bar === systemBars && system === systems - 1) {
          svg.append(
            el('line', { class: 'staff-bar', x1: x + 3, x2: x + 3, y1: topY - 4, y2: bottomY + 4 }),
          );
        }
      }

      riff.melody.forEach((note, index) => {
        if (Math.floor(note.startTicks / systemTicks) !== system) return;
        const pitch = spellPitch(note.midi, riff.keySignature);
        const staffIndex = pitch.octave * 7 + pitch.step;
        const x = musicLeft + (note.startTicks % systemTicks) * pxPerTick;
        const y = yFor(staffIndex);
        const value = noteValue(note.durationTicks);
        positions.set(index, { x, y, system });

        if (staffIndex > refIndex + 8) {
          for (let ledger = refIndex + 10; ledger <= staffIndex; ledger += 2) {
            const ly = yFor(ledger);
            svg.append(el('line', { class: 'staff-ledger', x1: x - 11, x2: x + 11, y1: ly, y2: ly }));
          }
        } else if (staffIndex < refIndex) {
          for (let ledger = refIndex - 2; ledger >= staffIndex; ledger -= 2) {
            const ly = yFor(ledger);
            svg.append(el('line', { class: 'staff-ledger', x1: x - 11, x2: x + 11, y1: ly, y2: ly }));
          }
        }

        const group = el('g', { class: 'staff-note', 'data-index': index, 'data-midi': note.midi });
        this.drawAccidental(group, pitch, alterations, x, y);

        group.append(
          el('ellipse', {
            class: `staff-head${value.hollow ? ' is-hollow' : ''}`,
            cx: x,
            cy: y,
            rx: 5.6,
            ry: 4.2,
            transform: `rotate(-18 ${x} ${y})`,
          }),
        );

        if (value.baseTicks !== 1920 && !beamedIndexes.has(index)) {
          const stemUp = y >= yFor(refIndex + 4);
          const stemX = stemUp ? x + 5.4 : x - 5.4;
          const stemEnd = stemUp ? y - 25 : y + 25;
          group.append(
            el('line', { class: 'staff-stem', x1: stemX, x2: stemX, y1: y, y2: stemEnd }),
          );
          for (let flag = 0; flag < value.flags; flag += 1) {
            const flagY = stemUp ? stemEnd + flag * 6 : stemEnd - flag * 6;
            group.append(
              el('path', {
                class: 'staff-stem',
                d: stemUp
                  ? `M ${stemX} ${flagY} q 11 5 7 17`
                  : `M ${stemX} ${flagY} q -11 -5 -7 -17`,
                fill: 'none',
              }),
            );
          }
          if (value.dotted) {
            group.append(el('circle', { cx: x + 9, cy: y - 3, r: 1.6, fill: '#1c1814' }));
          }
        }

        svg.append(group);
      });

      this.drawRests(svg, riff, yFor, refIndex, system, systemTicks, totalTicks, musicLeft, pxPerTick);
      this.drawBeams(svg, riff, beams, positions, yFor, refIndex, system, systemTicks);
    }

    this.drawTies(svg, riff, positions);
    return svg;
  }

  private drawAccidental(
    group: SVGGElement,
    pitch: ReturnType<typeof spellPitch>,
    alterations: Map<number, -1 | 1>,
    x: number,
    y: number,
  ): void {
    const expected = alterations.get(pitch.step) ?? 0;
    if (pitch.accidental === expected) return;
    const glyph = pitch.accidental > 0 ? '♯' : pitch.accidental < 0 ? '♭' : '♮';
    group.append(
      text(glyph, x - 12, y + 3.5, {
        class: 'staff-accidental',
        'font-size': 11,
      }),
    );
  }

  private drawBeams(
    svg: SVGSVGElement,
    riff: Riff,
    groups: readonly BeamGroup[],
    positions: Map<number, { x: number; y: number; system: number }>,
    yFor: (index: number) => number,
    refIndex: number,
    system: number,
    systemTicks: number,
  ): void {
    const midpoint = yFor(refIndex + 4);
    for (const group of groups) {
      const indexes = group.indexes.filter(
        (index) => Math.floor(riff.melody[index].startTicks / systemTicks) === system,
      );
      const points = indexes
        .map((index) => positions.get(index))
        .filter((point): point is { x: number; y: number; system: number } => Boolean(point));
      if (points.length < 2) continue;

      const averageY = points.reduce((sum, point) => sum + point.y, 0) / points.length;
      const stemUp = averageY >= midpoint;
      const beamY = stemUp
        ? Math.min(...points.map((point) => point.y)) - 24
        : Math.max(...points.map((point) => point.y)) + 24;

      for (const point of points) {
        const stemX = stemUp ? point.x + 5.4 : point.x - 5.4;
        svg.append(el('line', { class: 'staff-stem', x1: stemX, x2: stemX, y1: point.y, y2: beamY }));
      }

      const first = points[0];
      const last = points[points.length - 1];
      const x1 = stemUp ? first.x + 5.4 : first.x - 5.4;
      const x2 = stemUp ? last.x + 5.4 : last.x - 5.4;
      svg.append(el('line', { class: 'staff-beam', x1, x2, y1: beamY, y2: beamY }));
      if (group.flags === 2) {
        const offset = stemUp ? 6 : -6;
        svg.append(
          el('line', { class: 'staff-beam', x1, x2, y1: beamY + offset, y2: beamY + offset }),
        );
      }
    }
  }

  private drawRests(
    svg: SVGSVGElement,
    riff: Riff,
    yFor: (index: number) => number,
    refIndex: number,
    system: number,
    systemTicks: number,
    totalTicks: number,
    musicLeft: number,
    pxPerTick: number,
  ): void {
    const notes = riff.melody;
    const systemStart = system * systemTicks;
    const systemEnd = systemStart + systemTicks;

    const gaps: Array<{ start: number; duration: number }> = [];
    let cursor = 0;
    for (const note of notes) {
      if (note.startTicks > cursor) gaps.push({ start: cursor, duration: note.startTicks - cursor });
      cursor = Math.max(cursor, note.startTicks + note.durationTicks);
    }
    if (cursor < totalTicks) gaps.push({ start: cursor, duration: totalTicks - cursor });

    for (const gap of gaps) {
      for (const rest of decomposeRests(gap.start, gap.duration, riff.timeSignature)) {
        if (rest.startTicks < systemStart || rest.startTicks >= systemEnd) continue;
        const x = musicLeft + (rest.startTicks - systemStart) * pxPerTick;
        const y =
          rest.symbol === 'whole'
            ? yFor(refIndex + 6) + 4
            : rest.symbol === 'half'
              ? yFor(refIndex + 4) - 5
              : yFor(refIndex + 4) + 2;
        svg.append(
          text(REST_GLYPHS[rest.symbol], x + 4, y, {
            class: 'staff-rest',
            'font-size': 17,
          }),
        );
      }
    }
  }

  private drawTies(
    svg: SVGSVGElement,
    riff: Riff,
    positions: Map<number, { x: number; y: number; system: number }>,
  ): void {
    for (const pair of tiePairs(riff.melody)) {
      const from = positions.get(pair.from);
      const to = positions.get(pair.to);
      if (!from || !to || from.system !== to.system || to.x - from.x > 160) continue;
      const midX = (from.x + to.x) / 2;
      svg.append(
        el('path', {
          class: 'staff-tie',
          d: `M ${from.x + 6} ${from.y + 7} Q ${midX} ${from.y + 15} ${to.x - 6} ${to.y + 7}`,
        }),
      );
    }
  }

  private async play(): Promise<void> {
    const riff = this.riff;
    if (!riff || this.playback) return;
    this.stop();
    const playback = this.deps.audio.playSequence(riff.melody, riff.tempoBpm, {
      instrument: riff.instrument,
      onNoteStart: (index) => this.highlight(index),
      onNoteEnd: () => this.highlight(null),
    });
    this.playback = playback;
    this.playBtn.disabled = true;
    this.stopBtn.disabled = false;
    await playback.done;
    if (this.playback === playback) this.playback = null;
    this.highlight(null);
    this.playBtn.disabled = false;
    this.stopBtn.disabled = true;
  }

  private stop(): void {
    this.playback?.stop();
    this.playback = null;
    this.highlight(null);
    this.playBtn.disabled = false;
    this.stopBtn.disabled = true;
  }

  private highlight(index: number | null): void {
    for (const node of this.stage.querySelectorAll<SVGGElement>('.staff-note')) {
      node.classList.toggle('is-playing', index !== null && Number(node.dataset.index) === index);
    }
  }

  private print(): void {
    if (!this.riff) return;
    document.body.classList.add('is-printing-sheet');
    const cleanup = () => document.body.classList.remove('is-printing-sheet');
    window.addEventListener('afterprint', cleanup, { once: true });
    window.setTimeout(cleanup, 3000);
    window.print();
  }

  private downloadSvg(): void {
    const svg = this.stage.querySelector('svg');
    const riff = this.riff;
    if (!svg || !riff) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', SVG_NS);
    const source = new XMLSerializer().serializeToString(clone);
    const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${source}`], {
      type: 'image/svg+xml',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${riff.id || 'earriff-score'}.svg`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
