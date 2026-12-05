import { describe, expect, it } from 'vitest';
import {
  cloneNotes,
  insertRollNote,
  maxPhrase,
  moveRollNote,
  removeRollNote,
  resizeRollNote,
  setRollNotePhrase,
  snapTick,
  snapUpTick,
  sortNotes,
} from '../src/music/roll';
import type { MelodyNote } from '../src/types/riff';

function notes(...entries: Array<[number, number, number, number]>): MelodyNote[] {
  return entries.map(([midi, startTicks, durationTicks, phrase]) => ({
    midi,
    startTicks,
    durationTicks,
    phrase,
  }));
}

describe('piano-roll helpers', () => {
  it('snaps both the nearest and next grid lines', () => {
    expect(snapTick(130, 120)).toBe(120);
    expect(snapTick(190, 120)).toBe(240);
    expect(snapUpTick(121, 120)).toBe(240);
    expect(snapTick(-20, 120)).toBe(0);
  });

  it('inserts a note and selects it', () => {
    const result = insertRollNote([], {
      midi: 60,
      startTicks: 250,
      durationTicks: 480,
      phrase: 1,
      snap: 120,
    });
    expect(result.notes).toEqual([{ midi: 60, startTicks: 240, durationTicks: 480, phrase: 1 }]);
    expect(result.selected).toBe(0);
  });

  it('toggles an identical note off and replaces a different pitch in place', () => {
    const base = notes([60, 0, 480, 1]);
    expect(
      insertRollNote(base, { midi: 60, startTicks: 0, durationTicks: 480, phrase: 1, snap: 120 }),
    ).toEqual({ notes: [], selected: null });

    const replaced = insertRollNote(base, {
      midi: 64,
      startTicks: 0,
      durationTicks: 480,
      phrase: 2,
      snap: 120,
    });
    expect(replaced.notes[0]).toMatchObject({ midi: 64, phrase: 2, durationTicks: 480 });
  });

  it('starts a new note after the note it was tapped inside', () => {
    const base = notes([60, 0, 960, 1]);
    const result = insertRollNote(base, {
      midi: 64,
      startTicks: 480,
      durationTicks: 480,
      phrase: 1,
      snap: 120,
    });
    expect(result.notes.map((note) => note.startTicks)).toEqual([0, 960]);
  });

  it('shortens a new note so it cannot overlap the next onset', () => {
    const base = notes([60, 0, 480, 1], [64, 960, 480, 1]);
    const result = insertRollNote(base, {
      midi: 62,
      startTicks: 480,
      durationTicks: 960,
      phrase: 1,
      snap: 120,
    });
    expect(result.notes[1]).toMatchObject({ startTicks: 480, durationTicks: 480 });
  });

  it('moves a note between its neighbours without crossing them', () => {
    const base = notes([60, 0, 480, 1], [62, 480, 480, 1], [64, 960, 480, 1]);
    const moved = moveRollNote(base, 1, 2000, 67, 120, 60, 72);
    expect(moved.notes[1]).toMatchObject({ startTicks: 480, midi: 67 });

    const pushedDown = moveRollNote(base, 1, 480, 40, 120, 60, 72);
    expect(pushedDown.notes[1].midi).toBe(60);
  });

  it('resizes a note only up to the next onset', () => {
    const base = notes([60, 0, 480, 1], [64, 960, 480, 1]);
    const resized = resizeRollNote(base, 0, 4000, 120);
    expect(resized.notes[0].durationTicks).toBe(960);
    const shortened = resizeRollNote(base, 0, 100, 120);
    expect(shortened.notes[0].durationTicks).toBe(120);
  });

  it('removes notes and changes phrase assignment', () => {
    const base = notes([60, 0, 480, 1], [62, 480, 480, 1]);
    expect(removeRollNote(base, 0).notes).toHaveLength(1);
    const phrase = setRollNotePhrase(base, 1, 3);
    expect(phrase.notes[1].phrase).toBe(3);
    expect(maxPhrase(phrase.notes)).toBe(3);
  });

  it('clones and sorts without mutating the source', () => {
    const base = notes([64, 960, 480, 2], [60, 0, 480, 1]);
    const sorted = sortNotes(base);
    expect(sorted.map((note) => note.startTicks)).toEqual([0, 960]);
    expect(base.map((note) => note.startTicks)).toEqual([960, 0]);

    const copy = cloneNotes(base);
    copy[0].midi = 72;
    expect(base[0].midi).toBe(64);
  });
});
