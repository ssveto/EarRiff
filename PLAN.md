# EarRiff — Product & Implementation Plan

**Status:** Phases 1, 2, 2.5, 3.1, and 4 are shipped. The library has a 34-riff curated pool, six named collections, tier/category/search filters, beamed sheet engraving, catalogue metadata import/export, and manual MIDI track selection with octave transposition. Compound meter, a local practice-history layer with weak-interval drills, and an ear-training quiz for intervals and single notes are in. The remaining content/tooling follow-ups are further pool growth and optional beaming polish. The staff peek must never leak the active mystery note.

## Product guardrails

1. **Ear first.** The target pitch is heard, never highlighted before the guess.
2. **Sandbox, then commit.** Tapping keys is free. Only **Confirm** submits an answer.
3. **One dynamic keyboard window per riff.** Typical span 7–19 semitones; no horizontal scrolling.
4. **Gentle hints.** Miss 1 = wrong note replayed + direction arrow. Miss 2 = dim everything except the target and its nearest diatonic neighbours. No lives, no game over.
5. **Phrase payoff.** Every solved note replays its phrase from the phrase start through the new note, in tempo.
6. **Transfer to a real piano.** The completion summary must list derived note names and left-hand chord symbols.
7. **Local only.** Static PWA, IndexedDB/localStorage, no accounts, no telemetry, no user-data network calls.
8. **Public domain only.** Every shipped riff needs a documented public-domain basis. User imports stay on the device.

## Locked data decisions

- MIDI integers only. Never note-name strings in the schema.
- Integer ticks at **480 PPQ**. No floating-point seconds.
- Measure length derived from `timeSignature`; never hardcoded to 1920.
- Enharmonic spelling derived at render time from `keySignature`.
- v1 time signatures: `4/4`, `3/4`, `2/4`, `3/8`, `6/8`, `9/8`, `12/8`. Compound meters group in dotted-quarter beats; other meters (including 5/4 and 5/8) are rejected rather than forced.
- Note 1 is auto-played and marked as the given anchor. The player starts hunting note 2.
- Consecutive identical pitches still require an explicit Confirm.
- The anchor is excluded from first-try statistics. Hints-used counts a target at most once.
- Audio is scheduled on `AudioContext.currentTime`; JS timers are only UI pacing/completion fallbacks.
- Keys use `pointerdown`, `touch-action: none`, `user-select: none`, and `-webkit-touch-callout: none`.
- Mobile audio unlock happens inside the first user gesture.
- Landscape guard: rotate overlay on coarse-pointer portrait; `screen.orientation.lock('landscape')` is best-effort and may only work in fullscreen/installed PWA mode.

## Phase 1 — Core ear-training MVP (shipped)

- [x] Vite + TypeScript + PWA scaffold, generated icons, offline precache.
- [x] Canonical riff types and runtime `validateRiff(data)`.
- [x] Theory helpers: `midiToFreq`, `midiToSpell`, `ticksToSeconds`, `measureTicks`, phrase bounds, diatonic neighbours.
- [x] `AudioEngine` with `piano_grand`, `synth_lead`, `synth_pluck`, lookahead sequence scheduling, cancellation, and optional sample-pack hook.
- [x] Dynamic DOM keyboard: white/black geometry, selected candidate, solved marker, hint dimming, playback lighting, optional labels.
- [x] Game loop: given anchor, free audition, Confirm, phrase payoff, Miss 1 direction, Miss 2 key filter, Prev/Next, Replay Target, Replay So Far.
- [x] Completion modal with accuracy stats and derived note/chord cheat sheet.
- [x] Für Elise (opening), Ode to Joy (opening), Twinkle Twinkle, and Mary Had a Little Lamb starter riffs.
- [x] IndexedDB/localStorage settings, completion stats, and a local user-riff library.
- [x] Unit tests for theory, validation, game loop, transfer, MIDI import, piano-roll edits, score helpers, and pool metadata.

**Phase 1 acceptance checks:** build passes, tests pass, touch keys feel immediate, no page zoom/scroll, phrase payoff does not overlap the next target preview, completion summary fits a 844×390 landscape viewport.

## Phase 2 — Play-along, import/export, step editor (shipped)

### 2.1 Jam mode

- [x] Bar-length audio/visual count-in scheduled on the Web Audio clock.
- [x] Loops `accompaniment.chords` in `block`, `arpeggio`, or `bass` patterns.
- [x] Live right-hand play on screen, polyphonic tap-to-play.
- [x] Tempo slider 60–160 BPM and a metronome toggle.
- [x] No recording; jam mode is a sandbox.
- [x] `JamSession` lookahead scheduler: a JS interval only decides how far ahead to schedule; notes are placed on `AudioContext.currentTime`.

Implementation: `src/game/JamSession.ts`, `src/ui/JamView.ts`.

### 2.2 Local export/import

- [x] Export any riff as canonical JSON to a file.
- [x] Import via file picker with `validateRiff`; nothing leaves the device.
- [x] Imported riffs are stored in the local KV store and marked as user content.
- [x] Import accepts raw JSON, fenced JSON, or prose containing one JSON object.
- [x] Duplicate riffs are detected (key-order independent) instead of being saved twice.
- [x] Local-only disclaimer stays visible on the start screen.

### 2.3 URL `#riff=` sharing

- [x] Compress canonical JSON with `deflate-raw` + base64url, with a plain base64url fallback.
- [x] Payload includes a schema version (`v: 1`).
- [x] Validate schema before loading; never evaluate or fetch the payload.
- [x] The hash is cleared after loading and the riff starts immediately.
- [x] `hashchange` is handled, so opening a share link in the same tab also works.

### 2.4 Step-input editor

- [x] Duration picker: whole, half, dotted quarter, quarter, eighth, 16th.
- [x] Tap-key input, phrase grouping, octave shift, undo, clear, preview, stop.
- [x] Live phrase-length warnings and a save-time validation error panel.
- [x] Auto tonic-triad accompaniment per bar, explicitly labelled as a sketch.
- [x] Load any built-in or local riff as a template.
- [x] Copy AI prompt helper with schema and validation rules.
- [x] Same canonical schema as the trainer and importer.

### 2.5 Solved-slice staff peek (shipped)

**Goal:** show only what the player has already figured out, to relieve working-memory overload on longer riffs without turning the app into a sight-reading crutch.

**Non-negotiable constraints**

- [x] Hidden by default behind the treble-clef toggle in the top bar.
- [x] Renders **only** `melody.slice(0, solvedCount)`. The mystery pitch is never passed to the renderer.
- [x] Shows a neutral dashed beat slot for the active mystery note, with no pitch or ledger position.
- [x] Starts hidden on every new run; the toggle collapses it again.
- [x] Never auto-opens on a miss.

**Landscape UX**

- [x] Slide-down drawer between the controls and the keyboard; the keys are only reduced while it is open.
- [x] One tap to collapse; animation respects `prefers-reduced-motion`.
- [x] Horizontally scrollable stave; the latest solved notes stay in view.
- [x] Notehead highlight is driven by the same `onHighlight` stream as the keyboard.
- [x] Derived enharmonics, time signature, bar lines, stems, accidentals, and ledger lines.
- [x] Key signature is shown in the caption; full key-signature engraving remains a Phase 4 polish item.

**Implementation:** custom zero-dependency SVG renderer in `src/ui/StaffPeek.ts`. It uses `spellPitch()` from `theory.ts` to map MIDI to diatonic staff steps.

**Acceptance criteria**

- [x] Active target pitch is never drawn or highlighted on the staff.
- [x] Toggling the peek does not change the active target, selection, hint level, or stats.
- [x] Staff shows exactly the solved prefix, with bar lines and key-aware spellings.
- [x] The newest solved note is visible without manual scrolling.
- [x] Replay So Far and phrase payoff highlight noteheads in sync.
- [x] Works at 360–430 px landscape height without permanently reducing key height.
- [x] No new required dependency; the entire app remains dependency-free at runtime.
- [x] A screen-reader text alternative reports solved/total notes.

## Phase 3 — Piano-roll editor, MIDI import, AI prompt helper (shipped with follow-ups)

### 3.1 Mini piano-roll grid editor (shipped)

- [x] 16th-note grid with 480 PPQ underlying ticks.
- [x] Tap a cell to add a note; tap the same cell to remove it.
- [x] Drag a note in time and pitch; drag its right edge to resize.
- [x] Snap to 16th, eighth, or quarter notes.
- [x] Phrase selector, phrase-coloured notes, delete-selected, undo.
- [x] Live piano preview on add, move, resize, and delete.
- [x] Validation still runs on save; the grid shares the canonical schema.
- [x] Mobile landscape layout with scrolling confined to the roll.
- [x] Keyboard access: arrow keys move/pitch, Enter previews, Delete removes.
- [ ] Optional triplet subdivision.
- [ ] Drag across multiple notes to select and edit a phrase range at once.

Implementation: `src/ui/PianoRoll.ts`, with pure edit helpers in `src/music/roll.ts`.

The step-input editor remains available as the simpler mode.

### 3.2 Client-side `.mid` import (shipped, first pass)

- [x] Parse Standard MIDI Files in the browser; no upload.
- [x] Pick the most promising monophonic track automatically and collapse chords to the top line.
- [x] Quantize to 480 PPQ and 16th-note grid, split into legal 4–9 note phrases.
- [x] Read tempo, supported time signatures, and key signature from meta events.
- [x] Reject compound meter, melodies wider than 19 semitones, and files with too few notes.
- [x] Open the imported result in the editor so the user can verify key/tempo/phrases before saving.
- [x] Manual melody-track selection with track names, note counts, ranges, and a recommended default.
- [x] Optional octave transposition into a comfortable keyboard range.
- [ ] Manual accompaniment-track selection. Accompaniment is still an auto tonic sketch.

Implementation: `src/data/midi.ts`.

### 3.3 "Copy AI Prompt" helper (shipped)

- [x] Strict prompt with schema, validation rules, MIDI/tick conventions, and a valid example.
- [x] Import accepts `.json`, fenced JSON, or prose containing a JSON object.
- [x] Extract and validate before loading.
- [x] Clipboard-only action; no network call.

## Phase 4 — Sheet viewer and pool scale-up (shipped)

- [x] Read-only sheet music viewer for the full riff: derived enharmonics, key/time signatures, rests, ties, beamed note groups, note values, ledger lines, and system wrapping.
- [x] Reuses the custom SVG staff mapping from the solved-slice peek; no runtime dependency.
- [x] Per-note playback highlight in the sheet viewer.
- [x] Print a practice sheet with a dedicated print stylesheet.
- [x] Download the score as a standalone SVG with embedded engraving styles.
- [x] Riff library browser with tiers, categories, collections, search, featured-first, community-picks, easiest-first, A–Z, and random ordering.
- [x] “Surprise me” starts a random riff from the current filter.
- [x] Separate pool metadata (`src/data/pool.ts`) with tier, categories, tags, difficulty, featured, popularity, and public-domain records.
- [x] Named curated collections: First Contacts, First Christmas, Classical Cornerstones, Lullabies for Late Nights, Hymns & Folk, and 90-Second Wins.
- [x] Expanded the starter pool in two passes: 4 → 20 → 26 riffs across Tiers 0–4.
- [x] “First Christmas” collection and seven additional nursery/carol riffs.
- [x] Full key-signature engraving in both the sheet viewer and the solved-slice peek.
- [x] Import/export of catalogue metadata as a separate file, with validation and a local overlay.
- [x] “Lullabies for Late Nights” collection and six classical/lullaby additions.
- [ ] Further pool growth and optional mixed 8th/16th partial beams.

Implementation: `src/ui/SheetView.ts`, engraving helpers in `src/music/score.ts`, metadata in `src/data/pool.ts`.

## Phase 5 — Compound meter and practice history (shipped)

### 5.1 Compound meter

- [x] `6/8`, `9/8`, and `12/8` in the canonical `TimeSignature` union and validator.
- [x] `isCompoundMeter` / `beatTicks` / `beatsPerMeasure` helpers; measure length stays derived.
- [x] Beam groups follow dotted-quarter beats, including six 16ths inside one beat.
- [x] A complete compound measure is engraved as a whole-measure rest instead of a half plus a quarter.
- [x] MIDI import accepts compound signatures and still rejects 5/4, 5/8, and other unsupported meters.
- [x] Editor duration row gains a dotted half; the piano roll ruler and beat grid use the conducted beat.
- [x] Greensleeves and Morning Mood ship in 6/8.

### 5.2 Practice history and weak-interval drills

- [x] Local history: runs, target notes, first-try notes, per-day totals, per-interval totals.
- [x] Streak counts consecutive practised days and tolerates today being unplayed.
- [x] Start-screen panel shows streak, riffs finished, notes solved, and first-try rate.
- [x] Weak intervals are ranked after two attempts; a "starter" set is shown before there is data.
- [x] Drill buttons build a short synthetic riff that alternates one interval, using the normal ear-first loop.
- [x] Drill results feed interval stats but never create a riff completion stat.
- [x] History is sanitised on load, pruned to 180 days, and stored only in IndexedDB/localStorage.

Implementation: `src/game/progress.ts`, with per-note first-try tracking in `src/game/EarTrainer.ts`.

### 5.3 Ear-training quiz

**Intervals**

- [x] Hear a root and a target, then choose the distance from a grid of interval names.
- [x] Ascending and descending modes, with the root kept inside E♭3–C6.
- [x] Selectable 1–12 interval set; the default is M2, M3, P4, P5, P8.
- [x] Correct/incorrect marking, session score, replay, and explicit next question.

**Notes**

- [x] Hear one pitch in octave 3–4 and name it; the octave is revealed only in feedback.
- [x] Naturals-only or all twelve pitch classes; black keys are named with sharps.
- [x] Never repeats the previous pitch class while another option exists.

**Shared**

- [x] 1–9 keyboard shortcuts on desktop.
- [x] Every answer feeds the per-interval or per-pitch stats and counts toward the daily streak, without changing riff run/note totals.
- [x] Question generation and answer checking are pure and unit-tested.

Implementation: `src/game/intervalQuiz.ts`, `src/game/noteQuiz.ts`, `src/ui/EarTrainingView.ts`.

## Riff pool & campaign plan

The pool now has **34 shipped riffs**, not the earlier four-riff vertical slice. It is still a curated collection, not an undifferentiated dump.

### Campaign tiers

**Pre-Tier 0 — first contacts (confidence builders):** Hot Cross Buns, Mary Had a Little Lamb, Twinkle Twinkle Little Star, London Bridge, Row Row Row Your Boat, Old MacDonald, Baa Baa Black Sheep, Itsy Bitsy Spider.

**Tier 1 — Tutorial (7):**
Beethoven 5 opening → Ode to Joy → Happy Birthday → Frère Jacques → Bridal Chorus → Au Clair de la Lune → Brahms Lullaby.

**Tier 2 — Minor / Dramatic (7):**
Dvořák Largo → Amazing Grace → Bella Ciao → Danny Boy → Swan Lake → Greensleeves *(compound-meter warning)* → In the Hall of the Mountain King.

**Tier 3 — Accidentals / Leaps (8):**
Für Elise → Minuet in G → Eine kleine Nachtmusik → Mozart Symphony No. 40 → Canon in D → Morning Mood *(compound)* → Sousa "Stars and Stripes Forever" → Chopin Prelude No. 7.

**Tier 4 — Syncopation / Energy (7):**
Korobeiniki → Trepak → Dance of the Reed Flutes → Habanera → Dance of the Sugar Plum Fairy → The Entertainer → Can-Can.

**Tier 5 — Boss (6):**
Rondo alla Turca → Toccata in D minor *(free-time warning)* → William Tell Overture → Hungarian Dance No. 5 → Flight of the Bumblebee → Danse Macabre.

Every tier entry still needs: a chosen excerpt, a 7–19-semitone window (or a flagged exception), phrase chunks of 4–9 notes, accompaniment/chord symbols, and a public-domain record.

### Pool categories (organise by genre/mood, not difficulty)

1. Classical (sub-tag: Baroque, Classical, Romantic, Impressionist)
2. Folk & Traditional (by region: Irish, Russian, American, French, Italian, etc.)
3. Hymns & Spirituals
4. Christmas & Holiday
5. National Anthems & Patriotic
6. Early Jazz & Ragtime (pre-1928 only)
7. Opera & Operetta Excerpts
8. Ballet Excerpts
9. Dance Forms (waltz, mazurka, polka, tango — "learn the groove")
10. Children's Songs & Nursery Rhymes
11. Lullabies & Slow Melodies
12. Etudes & Finger Exercises

A riff can belong to multiple categories; the campaign tier is separate metadata.

### Pool features

- **Riff of the Week:** a `featured: true` flag in the manifest, rotated by a scheduled commit or tiny cron. No daily-challenge backend.
- **Random Riff:** one tap, random unsolved riff from the pool. Good for a 90-second session.
- **Community Picks:** sort by a `popularity` field in the manifest, refreshed periodically by the maintainer. Anonymous/local play counts can inform curation but are never uploaded automatically.
- **Export to file:** every pool riff can be downloaded as canonical `.json` so the user can keep, edit, or manually share it. This is the only sharing mechanism in the pool.
- **Curated collections:** "First Christmas: 10 Carols for Beginners", "Chopin's Greatest Melodies", "Ragtime Basics: 8 Joplin Rags", "Opera's Greatest Hits", "Lullabies for Late Nights", "Dance Grooves: Waltz, Polka, Tango".

### Pool metadata

Keep the core `Riff` schema unchanged. The separate `PoolEntry` wrapper lives in `src/data/pool.ts`:

```json
{
  "id": "ode-to-joy-opening",
  "tier": 1,
  "categories": ["classical", "hymns-spirituals"],
  "tags": ["stepwise", "major", "beginner"],
  "difficulty": 1,
  "oneOctaveFriendly": true,
  "requiresCompoundMeter": false,
  "requiresWiderRange": false,
  "featured": false,
  "popularity": 0,
  "publicDomain": {
    "status": "verified",
    "basis": "Composer died 1827; melody published before 1928.",
    "jurisdiction": "US / life+70",
    "source": "IMSLP or other primary score link"
  }
}
```

`featured` and `popularity` must never affect the canonical music data.

### Content and copyright guardrails

- Ship only public-domain melodies or original riffs. Verify the **composition**, not just a recording.
- Keep a per-riff public-domain record: composer death date, publication date, source score, jurisdiction notes.
- Be conservative with:
  - **Stravinsky** (d. 1971), **Prokofiev** (d. 1953), **Shostakovich** (d. 1975), **Copland** (d. 1990) — not PD in life+70.
  - **Ravel** (d. 1937) and **Puccini** (d. 1924) — PD in many life+70 jurisdictions but verify US status and specific works.
  - **Richard Strauss** (d. 1949) — check per work and jurisdiction.
  - **Rags published after 1927** — not PD in the US. Prefer Joplin.
  - **Modern carols** such as "Mary, Did You Know?" or "All I Want for Christmas Is You" — still protected.
  - **Happy Birthday** — public domain in the US after the 2016 ruling, but record the jurisdiction basis. If in doubt, use the "Good Morning to All" melody.
- Do not use copyrighted arrangements or modern transcriptions as the source.
- User-imported riffs remain local and are never bundled into the shipped pool.

### Schema constraints that affect repertoire choice

- **Compound meter:** Greensleeves, Irish Washerwoman, Morning Mood, and In the Hall of the Mountain King are flagged for 6/8. Add compound-meter support (validator, measure length, beaming) before shipping them; do not silently force them into 3/4.
- **Range:** many famous melodies exceed the 19-semitone window. Choose an excerpt, transpose, or implement a scrolling/wider-range mode. Flag exceptions instead of hiding them.
- **Free time / rubato:** Toccata in D minor needs an explicit simplification or tempo map. Do not pretend a fixed BPM is authentic.
- **Phrase chunks:** every phrase must be 4–9 notes. Long through-composed melodies need musically honest phrase boundaries.
- **Accompaniment:** chord symbols and MIDI voicings must agree; the transfer summary depends on them.

### Curation workflow

1. Pick an excerpt that is recognizable in 8–16 notes.
2. Transcribe into the canonical schema; validate.
3. Playtest the one-octave/ear-first hunt and the phrase payoffs.
4. Add a public-domain record and source.
5. Add categories, tier, tags, and `oneOctaveFriendly`.
6. Playtest on a phone in landscape; check touch feel and summary layout.
7. Only then add it to a curated collection.

The full genre-by-genre reservoir, with suitability notes and copyright traps, lives in [docs/RIFF_CATALOGUE.md](./docs/RIFF_CATALOGUE.md).

## Backlog / possible later work

- Volume/mute control and per-instrument preview.
- Tempo slider and phrase loop practice.
- Practice history charts and per-riff timelines.
- Haptics on confirm/miss (where supported).
- MIDI keyboard input (Web MIDI).
- Multi-touch chord input.
- Syncopation and swing modes.
- Custom keyboard windows and left-handed layout.
- Install-prompt UX and update toast.
- Screen-reader polish and reduced-motion audit.
- Weak-interval drills with selectable direction sets.
