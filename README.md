# EarRiff

**Learn riffs by ear on a touchscreen piano.**

EarRiff is a mobile-first, offline-capable PWA. It plays a target note, hides the keyboard until you tap, and makes you commit to an answer with **Confirm** — so you learn the contour of a riff by ear instead of reading it off the keys. Once a note is solved, the phrase plays back in tempo, and the completed riff turns into a cheat sheet of note names and left-hand chords you can take to a real piano.

Phases 1, 2, 2.5, and 3.1 are built, plus Phase 4: full-sheet viewer, print/SVG export, tiered library browser, catalogue metadata transfer, and a 34-riff curated pool. Compound meter (6/8, 9/8, 12/8) and a local practice-history layer with weak-interval drills are in. See [PLAN.md](./PLAN.md) for the remaining polish.

## Quick start

```bash
npm install
npm run dev
```

Open the printed `Local` URL, or the `Network` URL on a phone connected to the same Wi-Fi.

```bash
npm run build       # typecheck + production build
npm run preview     # serve the built PWA
npm test            # 114 unit tests
npm run typecheck
```

Requires Node 20.19+ (Node 22+ recommended). The app has no runtime dependencies.

## Test on a phone

1. Run `npm run dev` — Vite binds to your LAN.
2. Open the Network URL on the phone.
3. Rotate to landscape. In portrait on a coarse-pointer device, a rotate overlay appears.
4. Tap a riff card to begin. That first tap also unlocks mobile audio.
5. Play with the touchscreen:
   - Tap keys freely to audition. Nothing is penalised until you press **Confirm**.
   - `Replay Target` plays the current mystery note (or a solved note while scrubbing).
   - `Replay So Far` plays the solved slice in tempo.
   - `‹` / `›` scrub solved notes and the current target.
   - `Labels: Off` keeps note names hidden; turn them on after you have solved a phrase if you want to check yourself.
   - The treble-clef button opens the solved-slice staff peek. It never shows the active mystery pitch.

**Other modes:** the start screen also opens **Ear training**, **Jam mode**, the **step/grid editor**, the **sheet viewer**, **JSON/MIDI import**, and the **catalogue** metadata tool. Ear training names intervals or single notes. Jam mode plays a count-in on the audio clock, loops the left hand, and lets you play the melody live. The editor builds canonical riffs from tap input or a touch piano roll, with duration chips, phrase grouping, preview, and validation. The sheet viewer engraves the whole riff and can print or download an SVG. MIDI import lets you pick the melody track and optionally transpose it by octaves. The catalogue tool exports or imports tiers, tags, collections, and public-domain records without touching the notes. Imported riffs live only on the device.

**Browsing:** filter the pool by collection, tier, or category; search titles/composers/tags; sort by featured/community picks/easiest/A–Z/random; or press **Surprise me**. Tiers, collections, and public-domain records live in `src/data/pool.ts`, separate from the note data.

**Sharing:** the **Share** button compresses the canonical riff into the URL hash. Nothing is uploaded. Opening a share link validates the payload and starts the riff.

**PWA caveat:** service workers require a secure context. `localhost` is fine; `http://192.168.x.x` is not. Gameplay works over plain LAN HTTP, but install/offline testing needs HTTPS or a deployed build. A tunnel such as `cloudflared` or any HTTPS static host works.

**Deployed build:** https://piano.remi.ba serves `dist/` from the VPS at `/srv/earriff/repo`. Updates are `sudo -u earriff /usr/local/bin/earriff-deploy`; see [deploy/README.md](./deploy/README.md).

## What is built

- **Thirty-four public-domain starter riffs:** Für Elise, Ode to Joy, Twinkle Twinkle, Mary Had a Little Lamb, London Bridge, Row Row Row Your Boat, Frère Jacques, Beethoven’s Fifth, Minuet in G, Canon in D, Amazing Grace, Korobeiniki, Old MacDonald, Hot Cross Buns, Baa Baa Black Sheep, The Itsy Bitsy Spider, Silent Night, Joy to the World, Deck the Halls, Away in a Manger, Brahms’ Lullaby, All Through the Night, Hush Little Baby, The Blue Danube, Gymnopédie No. 1, Träumerei, Happy Birthday, Au Clair de la Lune, Jingle Bells, Yankee Doodle, Bridal Chorus, Greensleeves, Morning Mood, and Habanera.
- **Tiered library browser:** collection, category, and tier filters; search; community-picks/featured/easiest/A–Z/random sorting; and **Surprise me**.
- **Curated collections:** First Contacts, First Christmas, Classical Cornerstones, Lullabies for Late Nights, Hymns & Folk, and 90-Second Wins.
- **Ear-first game loop:** note 1 is a given anchor; notes 2..N are hunted in order.
- **Free sandbox + explicit confirm:** tapping auditions; only **Confirm** submits.
- **Dynamic keyboard window:** each riff defines its own MIDI range. Keys are wide, with no horizontal scrolling.
- **Two-miss hints:** first miss plays the wrong note and shows **HIGHER ↑ / LOWER ↓**; second miss dims everything except the target and its nearest diatonic neighbours.
- **Phrase payoff + replay:** solving a note replays the current phrase from its start through the solved note. Replay So Far and Prev/Next are always available.
- **Solved-slice staff peek:** a zero-dependency SVG stave shows only the notes already solved, with a neutral mystery slot, derived enharmonics, barlines, stems, accidentals, and ledger lines.
- **Jam mode:** audio-clock count-in, looping accompaniment in block/arpeggio/bass patterns, tempo slider, metronome, and live right-hand play.
- **Step editor and piano roll:** duration picker, tap-key input, phrase grouping, octave shift, undo/clear, preview, live validation, AI-prompt copy, plus a 16th-note touch grid with move/resize, snap, phrase colours, and keyboard editing.
- **Full-sheet viewer:** derived enharmonics, key/time signatures, rests, ties, beamed note groups, note values, ledger lines, system wrapping, playback highlight, print stylesheet, and standalone SVG download.
- **Compound meter:** 6/8, 9/8, and 12/8 are first-class in validation, measure length, REST handling, beaming (dotted-quarter beats), the editor, the piano roll, and MIDI import.
- **Practice history and interval drills:** a local streak, run/note/first-try totals, and three buttons that build a short riff around your weakest intervals. All of it stays in IndexedDB; nothing is uploaded.
- **Ear-training quiz:** two modes on one screen. *Intervals* plays a root and a second note and you name the distance (ascending or descending, selectable 1–12 set). *Notes* plays one pitch in octave 3–4 and you name it (naturals or all twelve, sharps for black keys). 1–9 keyboard shortcuts; every answer feeds the practice stats.
- **Local library:** JSON export/import, MIDI import, duplicate detection, delete, IndexedDB with a localStorage fallback.
- **Catalogue metadata transfer:** export or import the separate tier/category/tag/collection/public-domain layer as JSON. Imported metadata is a local overlay; it never changes riff notes and can be reset to the shipped catalogue.
- **URL sharing:** compressed canonical JSON in `#riff=`, schema-validated and never fetched or evaluated.
- **Transfer summary:** on completion, shows first-try hits, guess accuracy, hints, derived note names, left-hand chord symbols, and export/share actions.
- **Synthetic Web Audio instruments:** warm piano, lead, and pluck presets. No sample downloads block gameplay.
- **Optional sample hook:** `AudioEngine.loadSamplePack(manifestUrl)` can asynchronously upgrade the piano if you later ship a tiny sample set.
- **PWA:** manifest, generated icons, service worker, offline precache, landscape orientation.
- **Local persistence:** labels preference, last riff, completion stats, and user riffs use IndexedDB with a localStorage fallback.

Repeated pitches still require a **Confirm**. The anchor is deliberately excluded from first-try statistics.

## Architecture

```
src/
  audio/AudioEngine.ts     Web Audio voices, lookahead sequence scheduling, cancellation
  data/aiPrompt.ts         Strict prompt for generating canonical riffs
  data/catalogue.ts        Catalogue metadata export/import and validation
  data/library.ts          Built-in + user riff merging, duplicate detection
  data/midi.ts             Client-side Standard MIDI File import
  data/pool.ts             Tiers, categories, tags, featured flags, public-domain records
  data/riffs.ts            Built-in public-domain riff data
  data/transfer.ts         JSON export/import, compressed #riff= sharing
  game/EarTrainer.ts       Pure-ish ear-training state machine (no DOM)
  game/JamSession.ts       Audio-clock jam loop and count-in
  game/progress.ts         Local practice history, streaks, weak intervals, drill riffs
  game/intervalQuiz.ts     Interval-question generation and answer checking
  game/noteQuiz.ts         Single-note question generation and answer checking
  music/roll.ts            Pure piano-roll insert/move/resize/remove helpers
  music/score.ts           Note values, rests, ties, key-signature engraving helpers
  music/theory.ts          MIDI/frequency, spelling, staff steps, ticks, measures, hints
  music/validate.ts        Runtime JSON schema validation
  storage/store.ts         IndexedDB with localStorage fallback
  types/riff.ts            Canonical data types
  ui/App.ts                App controller, start screen, browser, HUD, summary, library actions
  ui/EditorView.ts         Step-input and piano-roll editor controller
  ui/EarTrainingView.ts    Interval and note-naming training screen
  ui/JamView.ts            Jam-mode screen
  ui/Keyboard.ts           Dynamic DOM keyboard and key visual states
  ui/PianoRoll.ts          Touch piano-roll grid and drag interaction
  ui/SheetView.ts          Full-score viewer, print, and SVG download
  ui/StaffPeek.ts          Solved-slice SVG staff
  main.ts                  Boot + service worker registration
tests/                     Theory, validation, game loop, transfer, catalogue, MIDI, roll, score, pool, progress, and ear-training tests
deploy/                    Nginx vhost, VPS update script, and deployment notes
```

All sequenced playback is scheduled against `AudioContext.currentTime`. `setTimeout`/`setInterval` only handle UI pacing, playback completion fallbacks, and the jam scheduler's lookahead window — they never place a musical note.

## Canonical data rules

- Pitches are **MIDI integers** (`60` = C4). No `"G#4"` strings in the schema.
- Time is **integer ticks at 480 PPQ** (`480` quarter, `240` eighth, `360` dotted eighth, `120` sixteenth). No floating-point seconds.
- Measure length is derived from the time signature. Supported v1 signatures: `4/4`, `3/4`, `2/4`, `3/8`, `6/8`, `9/8`, `12/8`. 6/8, 9/8, and 12/8 group in dotted-quarter beats.
- Enharmonic spelling (`F♯` vs `G♭`) is derived at render time from `keySignature`.
- `validateRiff(data)` enforces:
  - MIDI 0–127, non-negative integer ticks, positive durations.
  - Monophonic, non-overlapping melody notes.
  - Keyboard span 7–19 semitones and full melody coverage.
  - Phrase numbers starting at 1, contiguous, with 4–9 notes each.
  - Valid key signature, supported time signature/instrument/pattern.
- `keyboardRange` is the visible window, not necessarily the melody's exact min/max.

The twenty-six starter riffs are in `src/data/riffs.ts`; their tier/category/public-domain metadata is in `src/data/pool.ts`. Add new riffs to both and they appear in the browser, riff switcher, and sheet viewer automatically. Imported and editor-created riffs are stored locally under `earriff.userRiffs.v1` and merged after the built-ins; built-in ids always win a collision.

## Audio notes

The default `piano_grand` is a zero-asset, multi-partial synthesized tone so the game is playable immediately. It is not a sampled piano.

If you later want samples, create a manifest like:

```json
{
  "samples": [
    { "midi": 60, "url": "c4.ogg" },
    { "midi": 72, "url": "c5.ogg" }
  ]
}
```

and call `await audio.loadSamplePack('/samples/piano.json')` in the background. Keep the total under 2 MB; loading is non-blocking and falls back silently.

## Content & licensing

Only public-domain melodies should ship in this repo. The built-in riffs are Beethoven, Petzold/Bach, Pachelbel, and traditional melodies, all public domain. Each shipped riff has a public-domain basis and jurisdiction note in `src/data/pool.ts`. Do not add copyrighted arrangements, modern carols, or protected transcriptions.

EarRiff is an educational/personal practice tool. User-imported riffs and editor drafts remain local to the user's device. There are no accounts, no telemetry, and no network calls for user data. Offline precache requests only the app's own static assets.

The MIDI importer reads files entirely in the browser. When a file has multiple tracks, you pick the melody line; it collapses chords to the top note, quantizes to 16ths at 480 PPQ, and can transpose by whole octaves into a comfortable range. It rejects unsupported meters or melodies wider than 19 semitones. Always check that an imported file is public domain before sharing or exporting the result.

See `docs/RIFF_CATALOGUE.md` for the planned pool, tier ramps, genre categories, and copyright traps.

## Deployment

The app is fully static. Build it:

```bash
npm run build
```

Serve `dist/`. For a GitHub Pages project site under `/EarRiff/`:

```bash
BASE=/EarRiff/ npm run build
```

`BASE` is read by `vite.config.ts`; PWA assets, the service worker, and the manifest are generated relative to it.

## Keyboard shortcuts (desktop)

- `←` / `→` — scrub notes
- `Space` — replay target
- `Enter` — confirm
- `R` — replay so far

## Roadmap

- **Phase 3 follow-up:** manual accompaniment-track selection. Melody-track selection and octave transposition are shipped.
- **Phase 4 follow-up:** a larger pool with more named collections and optional mixed-beam engraving polish.
- **Next content:** grow each tier with short, recognizable excerpts and keep the public-domain record with every entry.

Details are in [PLAN.md](./PLAN.md).
