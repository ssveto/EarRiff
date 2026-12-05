import type { MelodyNote } from '../types/riff';

/** Pure piano-roll edits so the DOM layer and tests share one model. */

export const ROLL_SNAPS = [120, 240, 480] as const;
export type RollSnap = (typeof ROLL_SNAPS)[number];

export interface RollMutation {
  notes: MelodyNote[];
  selected: number | null;
}

export function cloneNotes(notes: readonly MelodyNote[]): MelodyNote[] {
  return notes.map((note) => ({ ...note }));
}

export function sortNotes(notes: readonly MelodyNote[]): MelodyNote[] {
  return [...notes].sort((left, right) => left.startTicks - right.startTicks || left.midi - right.midi);
}

export function snapTick(tick: number, snap: number): number {
  if (!Number.isFinite(tick) || snap <= 0) return 0;
  return Math.max(0, Math.round(tick / snap) * snap);
}

export function snapUpTick(tick: number, snap: number): number {
  if (!Number.isFinite(tick) || snap <= 0) return 0;
  return Math.max(0, Math.ceil(tick / snap) * snap);
}

export function clampMidi(midi: number, lowest: number, highest: number): number {
  return Math.min(highest, Math.max(lowest, Math.round(midi)));
}

export function phraseCount(notes: readonly MelodyNote[], phrase: number): number {
  return notes.filter((note) => note.phrase === phrase).length;
}

export function maxPhrase(notes: readonly MelodyNote[]): number {
  return notes.reduce((max, note) => Math.max(max, note.phrase), 1);
}

export function noteEnd(note: MelodyNote): number {
  return note.startTicks + note.durationTicks;
}

/**
 * Insert a tapped note into a monophonic line. Tapping an existing start toggles
 * it off; tapping inside a note starts at that note's end. The new note is
 * shortened to the next onset so the line always validates.
 */
export function insertRollNote(
  notes: readonly MelodyNote[],
  params: { midi: number; startTicks: number; durationTicks: number; phrase: number; snap: number },
): RollMutation {
  const sorted = sortNotes(notes);
  const tapped = snapTick(params.startTicks, params.snap);
  const exactIndex = sorted.findIndex((note) => note.startTicks === tapped);

  if (exactIndex >= 0) {
    if (sorted[exactIndex].midi === params.midi) {
      return { notes: sorted.filter((_, index) => index !== exactIndex), selected: null };
    }
    const next = cloneNotes(sorted);
    next[exactIndex] = { ...next[exactIndex], midi: params.midi, phrase: params.phrase };
    return { notes: next, selected: exactIndex };
  }

  const covering = sorted.find(
    (note) => note.startTicks < tapped && tapped < note.startTicks + note.durationTicks,
  );
  const start = covering ? snapUpTick(noteEnd(covering), params.snap) : tapped;
  const nextStart = sorted.find((note) => note.startTicks > start)?.startTicks ?? Infinity;
  let duration = Math.max(params.snap, snapTick(params.durationTicks, params.snap));
  if (Number.isFinite(nextStart)) duration = Math.min(duration, nextStart - start);
  if (duration < params.snap) return { notes: sorted, selected: null };

  const added: MelodyNote = {
    midi: clampMidi(params.midi, 0, 127),
    startTicks: start,
    durationTicks: duration,
    phrase: Math.max(1, Math.round(params.phrase)),
  };
  const next = sortNotes([...sorted, added]);
  return { notes: next, selected: next.indexOf(added) };
}

/** Move a note in time and pitch without crossing its neighbours. */
export function moveRollNote(
  notes: readonly MelodyNote[],
  index: number,
  startTicks: number,
  midi: number,
  snap: number,
  lowest: number,
  highest: number,
): RollMutation {
  const current = notes[index];
  if (!current) return { notes: cloneNotes(notes), selected: null };

  const previous = notes[index - 1];
  const following = notes[index + 1];
  const minStart = previous ? noteEnd(previous) : 0;
  const maxStart = following ? following.startTicks - current.durationTicks : Infinity;
  if (maxStart < minStart) return { notes: cloneNotes(notes), selected: index };

  const start = Math.min(maxStart, Math.max(minStart, snapTick(startTicks, snap)));
  const nextMidi = clampMidi(midi, lowest, highest);
  if (start === current.startTicks && nextMidi === current.midi) {
    return { notes: cloneNotes(notes), selected: index };
  }

  const next = cloneNotes(notes);
  next[index] = { ...current, startTicks: start, midi: nextMidi };
  return { notes: next, selected: index };
}

/** Resize a note from its right edge, stopping at the next onset. */
export function resizeRollNote(
  notes: readonly MelodyNote[],
  index: number,
  durationTicks: number,
  snap: number,
): RollMutation {
  const current = notes[index];
  if (!current) return { notes: cloneNotes(notes), selected: null };

  const following = notes[index + 1];
  const maxDuration = following ? following.startTicks - current.startTicks : Infinity;
  if (maxDuration < snap) return { notes: cloneNotes(notes), selected: index };

  const duration = Math.min(maxDuration, Math.max(snap, snapTick(durationTicks, snap)));
  if (duration === current.durationTicks) return { notes: cloneNotes(notes), selected: index };

  const next = cloneNotes(notes);
  next[index] = { ...current, durationTicks: duration };
  return { notes: next, selected: index };
}

export function removeRollNote(notes: readonly MelodyNote[], index: number): RollMutation {
  const current = notes[index];
  if (!current) return { notes: cloneNotes(notes), selected: null };
  return { notes: notes.filter((_, noteIndex) => noteIndex !== index), selected: null };
}

export function setRollNotePhrase(
  notes: readonly MelodyNote[],
  index: number,
  phrase: number,
): RollMutation {
  const current = notes[index];
  if (!current) return { notes: cloneNotes(notes), selected: null };
  const next = cloneNotes(notes);
  next[index] = { ...current, phrase: Math.max(1, Math.round(phrase)) };
  return { notes: next, selected: index };
}
