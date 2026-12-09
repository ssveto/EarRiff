import { AudioEngine, type Playback } from '../audio/AudioEngine';
import { findRiff, mergeRiffs, sameRiff, uniqueRiffId } from '../data/library';
import { parseMidiFile, inspectMidiFile, type MidiInspection } from '../data/midi';
import {
  CATEGORY_LABELS,
  POOL_CATEGORIES,
  TIER_LABELS,
  clearCatalogueOverlay,
  collectionsForRiff,
  getCatalogueOverlay,
  getEffectiveCollections,
  getEffectivePoolEntries,
  getPoolEntry,
  type PoolCategory,
  type PoolTier,
} from '../data/pool';
import {
  applyCatalogueFile,
  catalogueCounts,
  downloadCatalogue,
  parseCatalogueText,
} from '../data/catalogue';
import { RIFFS } from '../data/riffs';
import {
  buildShareUrl,
  copyText,
  decodeSharePayload,
  downloadRiff,
  parseRiffText,
  readSharePayloadFromHash,
} from '../data/transfer';
import { EarTrainer, type TrainerSnapshot } from '../game/EarTrainer';
import {
  buildIntervalDrill,
  drillInterval,
  emptyHistory,
  intervalLabel,
  practiceStreak,
  recordPitchAnswer,
  recordQuizAnswer,
  recordRun,
  sanitizeHistory,
  starterIntervals,
  weakIntervals,
  type PracticeHistory,
} from '../game/progress';
import { diatonicNeighborSet, groupByPhrase, midiToSpell } from '../music/theory';
import { validateRiff } from '../music/validate';
import {
  loadHistoryValue,
  loadSettings,
  loadStats,
  loadUserRiffs,
  saveHistoryValue,
  saveSettings,
  saveStats,
  saveUserRiffs,
  type RiffStats,
  type Settings,
  type StatsMap,
} from '../storage/store';
import type { Riff } from '../types/riff';
import { EditorView } from './EditorView';
import { EarTrainingView } from './EarTrainingView';
import { JamView } from './JamView';
import { Keyboard } from './Keyboard';
import { SheetView } from './SheetView';
import { StaffPeek } from './StaffPeek';

type StatusTone = 'neutral' | 'info' | 'success' | 'error';

interface AppElements {
  app: HTMLElement;
  riffSelect: HTMLSelectElement;
  labelsToggle: HTMLButtonElement;
  restartBtn: HTMLButtonElement;
  progress: HTMLElement;
  phrase: HTMLElement;
  stars: HTMLElement;
  status: HTMLElement;
  replayTarget: HTMLButtonElement;
  replaySoFar: HTMLButtonElement;
  prevBtn: HTMLButtonElement;
  nextBtn: HTMLButtonElement;
  confirmBtn: HTMLButtonElement;
  keyboard: HTMLElement;
  staffPeek: HTMLElement;
  staffToggle: HTMLButtonElement;
  startScreen: HTMLElement;
  startCards: HTMLElement;
  startStatus: HTMLElement;
  progressPanel: HTMLElement;
  toolJam: HTMLButtonElement;
  toolEar: HTMLButtonElement;
  toolEditor: HTMLButtonElement;
  toolSheet: HTMLButtonElement;
  toolImport: HTMLButtonElement;
  toolMidi: HTMLButtonElement;
  toolExport: HTMLButtonElement;
  toolShare: HTMLButtonElement;
  toolDelete: HTMLButtonElement;
  importFile: HTMLInputElement;
  importMidiFile: HTMLInputElement;
  librarySelect: HTMLSelectElement;
  librarySearch: HTMLInputElement;
  libraryCollection: HTMLSelectElement;
  libraryTier: HTMLSelectElement;
  libraryCategory: HTMLSelectElement;
  librarySort: HTMLSelectElement;
  librarySurprise: HTMLButtonElement;
  libraryCount: HTMLElement;
  summary: HTMLElement;
  summaryContent: HTMLElement;
  rotateGuard: HTMLElement;
  rotateContinue: HTMLButtonElement;
  editorScreen: HTMLElement;
  jamScreen: HTMLElement;
  midiScreen: HTMLElement;
  midiFile: HTMLElement;
  midiTrackSelect: HTMLSelectElement;
  midiTranspose: HTMLInputElement;
  midiTrackDetail: HTMLElement;
  midiStatus: HTMLElement;
  midiImport: HTMLButtonElement;
  midiClose: HTMLButtonElement;
  toolCatalogue: HTMLButtonElement;
  importCatalogueFile: HTMLInputElement;
  catalogueScreen: HTMLElement;
  catalogueSummary: HTMLElement;
  catalogueStatus: HTMLElement;
  catalogueExport: HTMLButtonElement;
  catalogueImport: HTMLButtonElement;
  catalogueReset: HTMLButtonElement;
  catalogueClose: HTMLButtonElement;
}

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
      case "'":
        return '&#39;';
      default:
        return character;
    }
  });
}

export class App {
  private readonly el: AppElements;
  private readonly audio = new AudioEngine();
  private readonly keyboard: Keyboard;
  private readonly staff: StaffPeek;
  private readonly editor: EditorView;
  private readonly jam: JamView;
  private readonly earTraining: EarTrainingView;
  private readonly sheet: SheetView;

  private session: EarTrainer | null = null;
  private current: TrainerSnapshot | null = null;

  private settings: Settings = { labels: false, lastRiffId: null };
  private stats: StatsMap = {};
  private history: PracticeHistory = emptyHistory();
  private sessionKind: 'riff' | 'drill' = 'riff';
  private userRiffs: Riff[] = [];
  private riffs: Riff[] = [...RIFFS];
  private labels = false;
  private staffOpen = false;
  private playbackMidi: number | null = null;
  private completionHandled = false;
  private starting = false;
  private storageReady: Promise<void> = Promise.resolve();
  private summaryPlayback: Playback | null = null;
  private rotateDismissed = false;
  private searchQuery = '';
  private collectionFilter = 'all';
  private tierFilter = 'all';
  private categoryFilter = 'all';
  private sortMode = 'featured';
  private pendingMidi: { buffer: ArrayBuffer; fileName: string; inspection: MidiInspection } | null = null;

  constructor() {
    this.el = {
      app: byId<HTMLElement>('app'),
      riffSelect: byId<HTMLSelectElement>('riff-select'),
      labelsToggle: byId<HTMLButtonElement>('labels-toggle'),
      restartBtn: byId<HTMLButtonElement>('restart-btn'),
      progress: byId<HTMLElement>('progress'),
      phrase: byId<HTMLElement>('phrase'),
      stars: byId<HTMLElement>('stars'),
      status: byId<HTMLElement>('status'),
      replayTarget: byId<HTMLButtonElement>('replay-target'),
      replaySoFar: byId<HTMLButtonElement>('replay-so-far'),
      prevBtn: byId<HTMLButtonElement>('prev-btn'),
      nextBtn: byId<HTMLButtonElement>('next-btn'),
      confirmBtn: byId<HTMLButtonElement>('confirm-btn'),
      keyboard: byId<HTMLElement>('keyboard'),
      staffPeek: byId<HTMLElement>('staff-peek'),
      staffToggle: byId<HTMLButtonElement>('staff-toggle'),
      startScreen: byId<HTMLElement>('start-screen'),
      startCards: byId<HTMLElement>('start-cards'),
      startStatus: byId<HTMLElement>('start-status'),
      progressPanel: byId<HTMLElement>('progress-panel'),
      toolJam: byId<HTMLButtonElement>('tool-jam'),
      toolEar: byId<HTMLButtonElement>('tool-ear'),
      toolEditor: byId<HTMLButtonElement>('tool-editor'),
      toolSheet: byId<HTMLButtonElement>('tool-sheet'),
      toolImport: byId<HTMLButtonElement>('tool-import'),
      toolMidi: byId<HTMLButtonElement>('tool-midi'),
      toolExport: byId<HTMLButtonElement>('tool-export'),
      toolShare: byId<HTMLButtonElement>('tool-share'),
      toolDelete: byId<HTMLButtonElement>('tool-delete'),
      importFile: byId<HTMLInputElement>('import-file'),
      importMidiFile: byId<HTMLInputElement>('import-midi-file'),
      librarySelect: byId<HTMLSelectElement>('library-select'),
      librarySearch: byId<HTMLInputElement>('library-search'),
      libraryCollection: byId<HTMLSelectElement>('library-collection'),
      libraryTier: byId<HTMLSelectElement>('library-tier'),
      libraryCategory: byId<HTMLSelectElement>('library-category'),
      librarySort: byId<HTMLSelectElement>('library-sort'),
      librarySurprise: byId<HTMLButtonElement>('library-surprise'),
      libraryCount: byId<HTMLElement>('library-count'),
      summary: byId<HTMLElement>('summary'),
      summaryContent: byId<HTMLElement>('summary-content'),
      rotateGuard: byId<HTMLElement>('rotate-guard'),
      rotateContinue: byId<HTMLButtonElement>('rotate-continue'),
      editorScreen: byId<HTMLElement>('editor-screen'),
      jamScreen: byId<HTMLElement>('jam-screen'),
      midiScreen: byId<HTMLElement>('midi-screen'),
      midiFile: byId<HTMLElement>('midi-file'),
      midiTrackSelect: byId<HTMLSelectElement>('midi-track-select'),
      midiTranspose: byId<HTMLInputElement>('midi-transpose'),
      midiTrackDetail: byId<HTMLElement>('midi-track-detail'),
      midiStatus: byId<HTMLElement>('midi-status'),
      midiImport: byId<HTMLButtonElement>('midi-import'),
      midiClose: byId<HTMLButtonElement>('midi-close'),
      toolCatalogue: byId<HTMLButtonElement>('tool-catalogue'),
      importCatalogueFile: byId<HTMLInputElement>('import-catalogue-file'),
      catalogueScreen: byId<HTMLElement>('catalogue-screen'),
      catalogueSummary: byId<HTMLElement>('catalogue-summary'),
      catalogueStatus: byId<HTMLElement>('catalogue-status'),
      catalogueExport: byId<HTMLButtonElement>('catalogue-export'),
      catalogueImport: byId<HTMLButtonElement>('catalogue-import'),
      catalogueReset: byId<HTMLButtonElement>('catalogue-reset'),
      catalogueClose: byId<HTMLButtonElement>('catalogue-close'),
    };

    this.keyboard = new Keyboard(this.el.keyboard, (midi) => this.session?.tapKey(midi));
    this.staff = new StaffPeek(this.el.staffPeek);
    this.editor = new EditorView({
      audio: this.audio,
      getRiffs: () => this.riffs,
      isUserRiff: (riff) => this.userRiffs.some((entry) => entry.id === riff.id),
      onSave: (riff) => this.saveUserRiff(riff),
      onClose: () => {
        this.editor.hide();
        this.showStartScreen();
      },
    });
    this.jam = new JamView({
      audio: this.audio,
      getRiffs: () => this.riffs,
      onClose: () => {
        this.jam.hide();
        this.showStartScreen();
      },
    });
    this.earTraining = new EarTrainingView({
      audio: this.audio,
      onIntervalAnswer: (semitones, correct) => {
        this.history = recordQuizAnswer(this.history, semitones, correct);
        void saveHistoryValue(this.history);
        this.renderProgressPanel();
      },
      onNoteAnswer: (pitchClass, correct) => {
        this.history = recordPitchAnswer(this.history, pitchClass, correct);
        void saveHistoryValue(this.history);
        this.renderProgressPanel();
      },
      onClose: () => {
        this.earTraining.hide();
        this.showStartScreen();
      },
    });
    this.sheet = new SheetView({
      audio: this.audio,
      getRiffs: () => this.riffs,
      onClose: () => this.sheet.hide(),
    });
  }

  async init(): Promise<void> {
    this.keyboard.setLabels(this.labels);
    this.updateLabelsButton();
    this.updateStaffButton();
    this.buildRiffSelect();
    this.buildLibrarySelect();
    this.buildBrowseOptions();
    this.renderStartCards();
    this.bindEvents();
    this.setupRotationGuard();

    this.el.summary.hidden = true;
    this.el.startScreen.hidden = false;
    this.setAppInert(true);

    document.addEventListener(
      'pointerdown',
      () => {
        void this.audio.unlock();
      },
      { once: true, passive: true },
    );

    // Render the static riff cards immediately, then hydrate local state.
    this.storageReady = this.hydrateStorage();
    await this.storageReady;
    await this.consumeShareHash();
  }

  private async hydrateStorage(): Promise<void> {
    const [settings, stats, stored, history] = await Promise.all([
      loadSettings(),
      loadStats(),
      loadUserRiffs<unknown>(),
      loadHistoryValue(),
    ]);
    this.settings = settings;
    this.stats = stats;
    this.history = sanitizeHistory(history);

    const validUsers: Riff[] = [];
    for (const entry of stored) {
      const result = validateRiff(entry);
      if (result.ok && result.riff) validUsers.push(result.riff);
    }
    this.userRiffs = validUsers;
    this.riffs = mergeRiffs(this.userRiffs);

    this.labels = settings.labels;
    this.keyboard.setLabels(this.labels);
    this.updateLabelsButton();
    this.refreshLibrary();
    this.renderProgressPanel();

    this.el.riffSelect.value =
      settings.lastRiffId && findRiff(this.riffs, settings.lastRiffId)
        ? settings.lastRiffId
        : (this.riffs[0]?.id ?? '');
    this.el.librarySelect.value = this.el.riffSelect.value;
  }

  private bindEvents(): void {
    this.el.startCards.addEventListener('click', (event) => {
      const card = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-riff]');
      const id = card?.dataset.riff;
      if (id) void this.startRiff(id);
    });

    this.el.progressPanel.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-drill]');
      const interval = Number(button?.dataset.drill);
      if (Number.isInteger(interval) && interval !== 0) void this.startDrill(interval);
    });

    this.el.riffSelect.addEventListener('change', () => {
      const id = this.el.riffSelect.value;
      if (!id) return;

      const current = this.current;
      if (current && !current.completed && current.solvedCount > 1) {
        const confirmed = window.confirm('Switch riffs and discard this run?');
        if (!confirmed) {
          this.el.riffSelect.value = current.riff.id;
          return;
        }
      }
      void this.startRiff(id);
    });

    this.el.labelsToggle.addEventListener('click', () => {
      this.labels = !this.labels;
      this.keyboard.setLabels(this.labels);
      this.updateLabelsButton();
      this.settings = { ...this.settings, labels: this.labels };
      void saveSettings(this.settings);
    });

    this.el.staffToggle.addEventListener('click', () => {
      this.staffOpen = !this.staffOpen;
      this.staff.setOpen(this.staffOpen);
      this.updateStaffButton();
      if (this.staffOpen) this.renderStaff();
    });

    this.el.toolJam.addEventListener('click', () => {
      this.audio.stopAll();
      this.jam.show(this.settings.lastRiffId ?? this.riffs[0]?.id);
    });

    this.el.toolEar.addEventListener('click', () => {
      this.audio.stopAll();
      this.earTraining.show();
    });

    this.el.toolEditor.addEventListener('click', () => {
      this.editor.show(null);
    });

    this.el.toolSheet.addEventListener('click', () => {
      const riff =
        findRiff(this.riffs, this.el.librarySelect.value) ??
        this.current?.riff ??
        this.riffs[0];
      if (!riff) {
        this.setStartStatus('Add a riff before opening the sheet viewer.', 'error');
        return;
      }
      this.audio.stopAll();
      this.sheet.show(riff);
    });

    this.el.librarySearch.addEventListener('input', () => {
      this.searchQuery = this.el.librarySearch.value;
      this.renderStartCards();
    });
    this.el.libraryCollection.addEventListener('change', () => {
      this.collectionFilter = this.el.libraryCollection.value;
      this.renderStartCards();
    });
    this.el.libraryTier.addEventListener('change', () => {
      this.tierFilter = this.el.libraryTier.value;
      this.renderStartCards();
    });
    this.el.libraryCategory.addEventListener('change', () => {
      this.categoryFilter = this.el.libraryCategory.value;
      this.renderStartCards();
    });
    this.el.librarySort.addEventListener('change', () => {
      this.sortMode = this.el.librarySort.value;
      this.renderStartCards();
    });
    this.el.librarySurprise.addEventListener('click', () => {
      const visible = this.visibleRiffs();
      if (visible.length === 0) {
        this.setStartStatus('No riffs match the current filters.', 'error');
        return;
      }
      const riff = visible[Math.floor(Math.random() * visible.length)];
      this.setStartStatus(`Surprise: “${riff.title}”.`, 'neutral');
      void this.startRiff(riff.id);
    });

    this.el.toolImport.addEventListener('click', () => this.el.importFile.click());
    this.el.importFile.addEventListener('change', () => {
      const file = this.el.importFile.files?.[0];
      this.el.importFile.value = '';
      if (file) void this.importFile(file);
    });

    this.el.toolMidi.addEventListener('click', () => this.el.importMidiFile.click());
    this.el.importMidiFile.addEventListener('change', () => {
      const file = this.el.importMidiFile.files?.[0];
      this.el.importMidiFile.value = '';
      if (file) void this.importMidi(file);
    });
    this.el.midiClose.addEventListener('click', () => this.closeMidiDialog());
    this.el.midiTrackSelect.addEventListener('change', () => this.updateMidiTrackDetail());
    this.el.midiImport.addEventListener('click', () => this.importSelectedMidiTrack());

    this.el.toolCatalogue.addEventListener('click', () => this.showCatalogueDialog());
    this.el.catalogueClose.addEventListener('click', () => this.closeCatalogueDialog());
    this.el.catalogueExport.addEventListener('click', () => {
      downloadCatalogue();
      this.setCatalogueStatus('Catalogue exported. Imported files apply only to this device.', 'success');
    });
    this.el.catalogueImport.addEventListener('click', () => this.el.importCatalogueFile.click());
    this.el.importCatalogueFile.addEventListener('change', () => {
      const file = this.el.importCatalogueFile.files?.[0];
      this.el.importCatalogueFile.value = '';
      if (file) void this.importCatalogue(file);
    });
    this.el.catalogueReset.addEventListener('click', () => {
      clearCatalogueOverlay();
      this.applyCatalogueChange('Catalogue reset to the shipped metadata.');
    });

    this.el.toolExport.addEventListener('click', () => {
      const riff = findRiff(this.riffs, this.el.librarySelect.value);
      if (riff) this.downloadWithFeedback(riff, this.el.toolExport);
    });

    this.el.toolShare.addEventListener('click', () => {
      const riff = findRiff(this.riffs, this.el.librarySelect.value);
      if (riff) void this.shareWithFeedback(riff, this.el.toolShare);
    });

    this.el.toolDelete.addEventListener('click', () => {
      const riff = findRiff(this.riffs, this.el.librarySelect.value);
      if (riff) void this.deleteUserRiff(riff);
    });

    this.el.librarySelect.addEventListener('change', () => this.updateLibraryButtons());

    this.el.restartBtn.addEventListener('click', () => {
      void this.session?.restart();
    });

    this.el.prevBtn.addEventListener('click', () => this.session?.scrub(-1));
    this.el.nextBtn.addEventListener('click', () => this.session?.scrub(1));
    this.el.replayTarget.addEventListener('click', () => this.session?.replayTarget());
    this.el.replaySoFar.addEventListener('click', () => {
      void this.session?.replaySoFar();
    });
    this.el.confirmBtn.addEventListener('click', () => {
      void this.session?.confirm();
    });

    this.el.summaryContent.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-action]');
      if (button) void this.handleSummaryAction(button);
    });

    document.addEventListener('keydown', (event) => {
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (!this.el.midiScreen.hidden && event.key === 'Escape') {
        event.preventDefault();
        this.closeMidiDialog();
        return;
      }
      if (!this.el.catalogueScreen.hidden && event.key === 'Escape') {
        event.preventDefault();
        this.closeCatalogueDialog();
        return;
      }
      if (!this.el.startScreen.hidden || !this.el.summary.hidden) return;
      if (!this.el.editorScreen.hidden || !this.el.jamScreen.hidden) return;
      if (this.sheet.isOpen) return;

      const target = event.target;
      if (target instanceof HTMLElement && target.closest('button, select, input, textarea, a')) return;

      const session = this.session;
      if (!session) return;

      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault();
          session.scrub(-1);
          break;
        case 'ArrowRight':
          event.preventDefault();
          session.scrub(1);
          break;
        case ' ':
          event.preventDefault();
          session.replayTarget();
          break;
        case 'Enter':
          event.preventDefault();
          void session.confirm();
          break;
        case 'r':
        case 'R':
          event.preventDefault();
          void session.replaySoFar();
          break;
        default:
          break;
      }
    });

    window.addEventListener('pagehide', () => {
      this.audio.stopAll();
    });

    window.addEventListener('hashchange', () => {
      void this.consumeShareHash();
    });
  }

  private async startRiff(id: string): Promise<void> {
    const riff = findRiff(this.riffs, id);
    if (!riff) return;
    await this.startRiffSession(riff, 'riff');
  }

  private async startDrill(semitones: number): Promise<void> {
    const riff = buildIntervalDrill(semitones);
    if (!riff) return;
    await this.startRiffSession(riff, 'drill');
  }

  private async startRiffSession(riff: Riff, kind: 'riff' | 'drill'): Promise<void> {
    if (this.starting) return;

    const validation = validateRiff(riff);
    if (!validation.ok) {
      console.error('Invalid riff', riff.id, validation.errors);
      return;
    }

    this.starting = true;
    try {
      await this.storageReady;
      this.summaryPlayback?.stop();
      this.summaryPlayback = null;
      this.sheet.hide();
      this.earTraining.hide();
      this.session?.dispose();
      this.session = null;
      this.current = null;
      this.sessionKind = kind;
      this.completionHandled = false;
      this.playbackMidi = null;

      this.staffOpen = false;
      this.staff.setOpen(false);
      this.updateStaffButton();

      this.keyboard.render(riff);
      this.keyboard.setLabels(this.labels);
      this.keyboard.setPlayback(null);
      this.audio.setDefaultInstrument(riff.instrument);
      this.staff.render(riff, 1, riff.melody.length);

      if (kind === 'riff') {
        this.settings = { ...this.settings, lastRiffId: riff.id };
        void saveSettings(this.settings);
        this.el.riffSelect.value = riff.id;
        this.el.librarySelect.value = riff.id;
        this.updateLibraryButtons();
      }

      this.el.startScreen.hidden = true;
      this.el.summary.hidden = true;
      this.setAppInert(false);
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();

      try {
        await this.audio.unlock();
      } catch {
        // The game remains usable without sound; playNote fails silently.
      }
      void this.tryLockLandscape();

      const session = new EarTrainer(riff, this.audio, {
        onChange: (snapshot) => this.handleSessionChange(snapshot),
        onHighlight: (midi) => this.handleHighlight(midi),
      });
      this.session = session;
      this.el.status.className = 'status tone-info';
      this.el.status.textContent = 'Getting ready…';
      await session.start();
    } finally {
      this.starting = false;
    }
  }

  private handleSessionChange(snapshot: TrainerSnapshot): void {
    this.current = snapshot;
    this.renderGame(snapshot);

    if (this.staffOpen) {
      this.staff.render(
        snapshot.riff,
        snapshot.completed ? snapshot.totalNotes : snapshot.solvedCount,
        snapshot.totalNotes,
      );
    }

    if (snapshot.completed && !this.completionHandled) {
      this.completionHandled = true;
      this.recordCompletion(snapshot);
      this.showSummary(snapshot);
    }
  }

  private handleHighlight(midi: number | null): void {
    this.playbackMidi = midi;
    this.keyboard.setPlayback(midi);
    this.staff.setPlayback(midi);
  }

  private renderGame(snapshot: TrainerSnapshot): void {
    const target = snapshot.riff.melody[snapshot.currentIndex];
    const targetCount = Math.max(1, snapshot.totalNotes - 1);
    const solvedMidis = snapshot.riff.melody
      .slice(0, snapshot.completed ? snapshot.totalNotes : snapshot.currentIndex)
      .map((note) => note.midi);

    this.el.progress.textContent = snapshot.completed
      ? 'Riff complete'
      : `Note ${Math.min(snapshot.currentIndex + 1, snapshot.totalNotes)} of ${snapshot.totalNotes}`;
    this.el.phrase.textContent = snapshot.completed
      ? 'All phrases'
      : target
        ? `Phrase ${target.phrase}`
        : 'Phrase 1';
    this.el.stars.textContent = `★ ${snapshot.firstTryHits}`;
    this.el.stars.title = `${snapshot.firstTryHits} of ${targetCount} first-try hits`;

    const status = this.describe(snapshot);
    this.el.status.textContent = status.text;
    this.el.status.className = `status tone-${status.tone}`;

    const hintMidis =
      snapshot.hintLevel >= 2 && target
        ? diatonicNeighborSet(target.midi, snapshot.riff.keySignature)
        : [];

    this.keyboard.update({
      selectedMidi: snapshot.selectedMidi,
      hintLevel: snapshot.hintLevel,
      hintMidis,
      solvedMidis,
      playbackMidi: this.playbackMidi,
    });

    const confirmDisabled =
      snapshot.busy || snapshot.completed || snapshot.selectedMidi === null;
    this.el.confirmBtn.disabled = confirmDisabled;
    this.el.confirmBtn.classList.toggle('ready', !confirmDisabled);

    this.el.prevBtn.disabled = snapshot.busy || snapshot.completed || snapshot.activeIndex <= 0;
    this.el.nextBtn.disabled =
      snapshot.busy || snapshot.completed || snapshot.activeIndex >= snapshot.currentIndex;
    this.el.replayTarget.disabled = snapshot.busy || snapshot.completed;
    this.el.replaySoFar.disabled = snapshot.busy || snapshot.completed;
    this.el.replayTarget.textContent =
      snapshot.activeIndex === snapshot.currentIndex
        ? 'Replay Target'
        : `Replay Note ${snapshot.activeIndex + 1}`;

    this.el.restartBtn.disabled = snapshot.completed;
    this.el.progress.setAttribute(
      'aria-label',
      snapshot.completed ? 'Riff complete' : `Note ${snapshot.currentIndex + 1} of ${snapshot.totalNotes}`,
    );
  }

  private describe(snapshot: TrainerSnapshot): { text: string; tone: StatusTone } {
    const key = snapshot.riff.keySignature;
    const targetCount = Math.max(1, snapshot.totalNotes - 1);
    const direction =
      snapshot.direction === 'higher'
        ? 'HIGHER ↑'
        : snapshot.direction === 'lower'
          ? 'LOWER ↓'
          : '';

    switch (snapshot.feedback.kind) {
      case 'given':
        return {
          text: `Note 1 is given: ${midiToSpell(snapshot.feedback.midi, key)}. Listen, then find note 2.`,
          tone: 'success',
        };
      case 'target':
        return {
          text: `Find note ${Math.min(snapshot.currentIndex + 1, snapshot.totalNotes)} of ${snapshot.totalNotes} — listen, then tap your guess.`,
          tone: 'info',
        };
      case 'candidate':
        return {
          text: direction
            ? `Candidate selected. The note is ${direction}.`
            : 'Candidate selected. Confirm when ready.',
          tone: 'neutral',
        };
      case 'miss':
        return {
          text: `Not it — the note is ${direction}. ${
            snapshot.hintLevel >= 2 ? 'Nearby keys are lit.' : 'Try another key.'
          }`,
          tone: 'error',
        };
      case 'payoff':
        return {
          text: `Correct — ${midiToSpell(snapshot.feedback.midi, key)}. Phrase payoff…`,
          tone: 'success',
        };
      case 'replay':
        return { text: 'Replaying your solved notes…', tone: 'info' };
      case 'scrub': {
        const note = snapshot.riff.melody[snapshot.feedback.index];
        return {
          text: note
            ? `Note ${snapshot.feedback.index + 1}: ${midiToSpell(note.midi, key)} (solved).`
            : 'Solved note.',
          tone: 'neutral',
        };
      }
      case 'complete':
        return {
          text: `Riff complete! ${snapshot.firstTryHits}/${targetCount} first-try hits.`,
          tone: 'success',
        };
      default:
        return { text: 'Listen, tap a key, then Confirm.', tone: 'neutral' };
    }
  }

  private recordCompletion(snapshot: TrainerSnapshot): void {
    this.history = recordRun(this.history, {
      completedAt: new Date(),
      firstTryByNote: snapshot.firstTryByNote,
      melody: snapshot.riff.melody,
      completed: snapshot.completed,
    });
    void saveHistoryValue(this.history);
    this.renderProgressPanel();

    if (this.sessionKind === 'drill') return;

    const targetCount = Math.max(0, snapshot.totalNotes - 1);
    const previous = this.stats[snapshot.riff.id];
    const next: RiffStats = {
      completions: (previous?.completions ?? 0) + 1,
      bestFirstTry: Math.max(previous?.bestFirstTry ?? 0, snapshot.firstTryHits),
      bestTargets: targetCount,
      lastCompletedAt: new Date().toISOString(),
    };
    this.stats = { ...this.stats, [snapshot.riff.id]: next };
    void saveStats(this.stats);
    this.renderStartCards();
  }

  private renderProgressPanel(): void {
    const history = this.history;
    const streak = practiceStreak(history);
    const accuracy = history.notes > 0 ? Math.round((history.firstTry / history.notes) * 100) : 0;
    const intervalTotals = Object.values(history.intervals).reduce(
      (totals, stat) => ({
        attempts: totals.attempts + stat.attempts,
        firstTry: totals.firstTry + stat.firstTry,
      }),
      { attempts: 0, firstTry: 0 },
    );
    const pitchTotals = Object.values(history.pitches).reduce(
      (totals, stat) => ({
        attempts: totals.attempts + stat.attempts,
        firstTry: totals.firstTry + stat.firstTry,
      }),
      { attempts: 0, firstTry: 0 },
    );
    const earAttempts = intervalTotals.attempts + pitchTotals.attempts;
    const earAccuracy =
      earAttempts > 0
        ? Math.round(
            ((intervalTotals.firstTry + pitchTotals.firstTry) / earAttempts) * 100,
          )
        : 0;
    const weak = weakIntervals(history);
    const drills = weak.length > 0
      ? weak
      : starterIntervals().map((semitones) => ({
          semitones,
          label: intervalLabel(semitones),
          attempts: 0,
          firstTry: 0,
          accuracy: 0,
        }));

    const stats = `
      <div class="progress-stat">
        <span class="progress-value">${streak}</span>
        <span class="progress-label">day streak</span>
      </div>
      <div class="progress-stat">
        <span class="progress-value">${history.runs}</span>
        <span class="progress-label">riffs finished</span>
      </div>
      <div class="progress-stat">
        <span class="progress-value">${history.notes}</span>
        <span class="progress-label">notes solved</span>
      </div>
      <div class="progress-stat">
        <span class="progress-value">${accuracy}%</span>
        <span class="progress-label">first try</span>
      </div>
      <div class="progress-stat">
        <span class="progress-value">${earAccuracy}%</span>
        <span class="progress-label">ear training</span>
      </div>
    `;

    const buttons = drills
      .map((drill) => {
        const detail = drill.attempts > 0 ? `${drill.accuracy}% · ${drill.attempts} tries` : 'starter';
        return `
          <button class="drill-btn" type="button" data-drill="${drill.semitones}" title="Practise ${escapeHtml(drill.label)} intervals">
            <span class="drill-interval">${escapeHtml(drill.label)}</span>
            <span class="drill-detail">${escapeHtml(detail)}</span>
          </button>
        `;
      })
      .join('');

    const hint = weak.length > 0
      ? 'Your weakest intervals. Two notes alternate so you hear the distance, not the tune.'
      : 'Play two riffs and drills unlock from the intervals you miss most.';

    this.el.progressPanel.innerHTML = `
      <div class="progress-head">
        <h2>Practice</h2>
        <p>${escapeHtml(hint)}</p>
      </div>
      <div class="progress-stats">${stats}</div>
      <div class="progress-drills">
        <span class="progress-drills-label">${weak.length > 0 ? 'Weak intervals' : 'Start with'}</span>
        <div class="drill-row">${buttons}</div>
      </div>
    `;
  }

  private showSummary(snapshot: TrainerSnapshot): void {
    const key = snapshot.riff.keySignature;
    const targetCount = Math.max(1, snapshot.totalNotes - 1);
    const guesses = targetCount + snapshot.totalMisses;
    const accuracy = Math.round((targetCount / Math.max(1, guesses)) * 100);
    const firstTryRate = Math.round((snapshot.firstTryHits / targetCount) * 100);
    const best = this.stats[snapshot.riff.id];

    const phrases = groupByPhrase(snapshot.riff.melody).map((group) => {
      const chips = group.notes
        .map((note, index) => {
          const last = index === group.notes.length - 1 ? ' is-last' : '';
          return `<span class="note-chip${last}">${escapeHtml(midiToSpell(note.midi, key))}</span>`;
        })
        .join('');
      return `
        <div class="phrase-line">
          <span class="cheat-label">Phrase ${group.phrase}</span>
          <div class="note-chips">${chips}</div>
        </div>
      `;
    });

    const uniqueChords = new Map(
      snapshot.riff.accompaniment.chords.map((chord) => [chord.symbol, chord]),
    );
    const chordChips = [...uniqueChords.values()]
      .map((chord) => {
        const notes = chord.midis.map((midi) => midiToSpell(midi, key)).join(' ');
        return `
          <span class="chord-chip">
            <span class="chord-symbol">${escapeHtml(chord.symbol)}</span>
            <span class="chord-notes">${escapeHtml(notes)}</span>
          </span>
        `;
      })
      .join('');

    const cleanRun = snapshot.firstTryHits === targetCount && snapshot.hintsUsed === 0;
    const isDrill = this.sessionKind === 'drill';
    const bestText = isDrill
      ? 'This run was added to your interval stats.'
      : best
        ? `Best first-try: ${Math.min(best.bestFirstTry, best.bestTargets)}/${best.bestTargets} · ${best.completions} completion${best.completions === 1 ? '' : 's'}`
        : 'First completion saved locally.';
    const isUserRiff = this.userRiffs.some((riff) => riff.id === snapshot.riff.id);

    const extraActions = isDrill
      ? ''
      : `
          <button class="action-btn" type="button" data-action="jam">Jam along</button>
          <button class="action-btn" type="button" data-action="export">Export JSON</button>
          <button class="action-btn" type="button" data-action="share">Share link</button>
          ${isUserRiff ? '<button class="action-btn danger" type="button" data-action="delete">Remove from library</button>' : ''}
        `;

    this.el.summaryContent.innerHTML = `
      <div class="summary-head">
        <div class="summary-kicker">${isDrill ? 'Interval drill' : cleanRun ? 'Clean run' : 'Riff complete'}</div>
        <h2 id="summary-title">${escapeHtml(snapshot.riff.title)}</h2>
        <p>${escapeHtml(snapshot.riff.composer)} · ${escapeHtml(snapshot.riff.keySignature)} · ${escapeHtml(snapshot.riff.timeSignature)} · ${snapshot.riff.tempoBpm} BPM</p>
      </div>

      <div class="summary-stats">
        <div class="stat">
          <span class="stat-value">${snapshot.firstTryHits}/${targetCount}</span>
          <span class="stat-label">First-try hits</span>
        </div>
        <div class="stat">
          <span class="stat-value">${accuracy}%</span>
          <span class="stat-label">Guess accuracy</span>
        </div>
        <div class="stat">
          <span class="stat-value">${snapshot.hintsUsed}</span>
          <span class="stat-label">Hints used</span>
        </div>
        <div class="stat">
          <span class="stat-value">${snapshot.totalMisses}</span>
          <span class="stat-label">Wrong guesses</span>
        </div>
      </div>

      <div class="summary-columns">
        <section class="cheat">
          <h3>Take it to a real piano</h3>
          <p class="cheat-hint">${firstTryRate}% first try · ${bestText}</p>
          <div class="phrase-lines">${phrases.join('')}</div>
          <div class="chord-line">
            <span class="cheat-label">Left hand</span>
            <div class="chord-chips">${chordChips || '<span class="chord-notes">No accompaniment in this riff.</span>'}</div>
          </div>
        </section>

        <section class="summary-actions">
          <button class="action-btn primary" type="button" data-action="again">Play again</button>
          <button class="action-btn" type="button" data-action="hear">Hear full melody</button>
          <button class="action-btn" type="button" data-action="sheet">View sheet</button>
          ${extraActions}
          <button class="action-btn" type="button" data-action="choose">Choose another riff</button>
          <p class="fine-print">Progress is stored only on this device. No accounts, no tracking.</p>
        </section>
      </div>
    `;

    this.el.summary.hidden = false;
    this.setAppInert(true);
    this.keyboard.setPlayback(null);
    requestAnimationFrame(() => {
      this.el.summaryContent.querySelector<HTMLButtonElement>('[data-action="again"]')?.focus();
    });
  }

  private async handleSummaryAction(button: HTMLButtonElement): Promise<void> {
    const action = button.dataset.action;
    const current = this.current;
    if (!current) return;

    if (action === 'again') {
      if (this.sessionKind === 'drill') {
        const interval = drillInterval(current.riff);
        if (interval !== null) await this.startDrill(interval);
      } else {
        await this.startRiff(current.riff.id);
      }
    } else if (action === 'choose') {
      this.showStartScreen();
    } else if (action === 'hear') {
      await this.playFullMelody(button);
    } else if (action === 'jam') {
      this.el.summary.hidden = true;
      this.setAppInert(false);
      this.jam.show(current.riff.id);
    } else if (action === 'sheet') {
      this.summaryPlayback?.stop();
      this.summaryPlayback = null;
      this.sheet.show(current.riff);
    } else if (action === 'export') {
      this.downloadWithFeedback(current.riff, button);
    } else if (action === 'share') {
      await this.shareWithFeedback(current.riff, button);
    } else if (action === 'delete') {
      await this.deleteUserRiff(current.riff);
    }
  }

  private async playFullMelody(button: HTMLButtonElement): Promise<void> {
    const current = this.current;
    if (!current || this.summaryPlayback) return;

    const originalLabel = button.textContent ?? 'Hear full melody';
    button.disabled = true;
    button.textContent = 'Playing…';

    const playback = this.audio.playSequence(current.riff.melody, current.riff.tempoBpm, {
      instrument: current.riff.instrument,
      onNoteStart: (index) =>
        this.keyboard.setPlayback(current.riff.melody[index]?.midi ?? null),
      onNoteEnd: () => this.keyboard.setPlayback(null),
    });
    this.summaryPlayback = playback;
    await playback.done;

    if (this.summaryPlayback === playback) this.summaryPlayback = null;
    this.keyboard.setPlayback(null);
    button.disabled = false;
    button.textContent = originalLabel;
  }

  private showStartScreen(): void {
    this.summaryPlayback?.stop();
    this.summaryPlayback = null;
    this.session?.dispose();
    this.session = null;
    this.current = null;
    this.playbackMidi = null;
    this.keyboard.setPlayback(null);
    this.staff.setPlayback(null);

    this.editor.hide();
    this.jam.hide();
    this.sheet.hide();
    this.earTraining.hide();
    this.el.midiScreen.hidden = true;
    this.pendingMidi = null;
    this.el.catalogueScreen.hidden = true;
    this.el.summary.hidden = true;
    this.el.startScreen.hidden = false;
    this.setAppInert(true);
    this.refreshLibrary();
    this.renderProgressPanel();
    this.updateLibraryButtons();
    if (this.settings.lastRiffId && findRiff(this.riffs, this.settings.lastRiffId)) {
      this.el.librarySelect.value = this.settings.lastRiffId;
    }
    requestAnimationFrame(() => {
      this.el.startCards.querySelector<HTMLButtonElement>('.riff-card')?.focus();
    });
  }

  private buildBrowseOptions(): void {
    this.el.libraryCollection.replaceChildren(
      new Option('All collections', 'all'),
      ...getEffectiveCollections().map((collection) => new Option(collection.title, collection.id)),
    );
    const tiers: HTMLOptionElement[] = [new Option('All tiers', 'all')];
    for (const tier of [0, 1, 2, 3, 4, 5] as PoolTier[]) {
      tiers.push(new Option(`Tier ${tier} · ${TIER_LABELS[tier]}`, String(tier)));
    }
    tiers.push(new Option('Local riffs', 'local'));
    this.el.libraryTier.replaceChildren(...tiers);
    this.el.libraryCategory.replaceChildren(
      new Option('All categories', 'all'),
      ...POOL_CATEGORIES.map((category) => new Option(category.label, category.id)),
    );
  }

  private resetBrowseFilters(): void {
    this.searchQuery = '';
    this.collectionFilter = 'all';
    this.tierFilter = 'all';
    this.categoryFilter = 'all';
    this.el.librarySearch.value = '';
    this.el.libraryCollection.value = 'all';
    this.el.libraryTier.value = 'all';
    this.el.libraryCategory.value = 'all';
  }

  private visibleRiffs(): Riff[] {
    const query = this.searchQuery.trim().toLowerCase();
    const collections = getEffectiveCollections();
    const visible = this.riffs.filter((riff) => {
      if (!validateRiff(riff).ok) return false;
      const entry = getPoolEntry(riff.id);
      const isLocal = !entry;
      if (this.collectionFilter !== 'all') {
        const collection = collections.find((item) => item.id === this.collectionFilter);
        if (!collection || !collection.riffIds.includes(riff.id)) return false;
      }
      if (this.tierFilter === 'local' && !isLocal) return false;
      if (this.tierFilter !== 'all' && this.tierFilter !== 'local') {
        if (!entry || entry.tier !== Number(this.tierFilter)) return false;
      }
      if (this.categoryFilter !== 'all') {
        if (isLocal) {
          if (this.categoryFilter !== 'local') return false;
        } else if (!entry?.categories.includes(this.categoryFilter as PoolCategory)) {
          return false;
        }
      }
      if (query) {
        const haystack = [
          riff.title,
          riff.composer,
          entry ? `tier ${entry.tier}` : 'local',
          ...(entry?.tags ?? []),
          ...(entry?.categories.map((category) => CATEGORY_LABELS[category]) ?? []),
          ...collectionsForRiff(riff.id).map((collection) => collection.title),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
    return this.sortRiffs(visible);
  }

  private sortRiffs(riffs: readonly Riff[]): Riff[] {
    const copy = [...riffs];
    if (this.sortMode === 'az') return copy.sort((left, right) => left.title.localeCompare(right.title));
    if (this.sortMode === 'random') {
      for (let index = copy.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(Math.random() * (index + 1));
        [copy[index], copy[swap]] = [copy[swap], copy[index]];
      }
      return copy;
    }
    if (this.sortMode === 'easiest') {
      return copy.sort((left, right) => {
        const leftEntry = getPoolEntry(left.id);
        const rightEntry = getPoolEntry(right.id);
        return (
          (leftEntry?.difficulty ?? 99) - (rightEntry?.difficulty ?? 99) ||
          (leftEntry?.tier ?? 99) - (rightEntry?.tier ?? 99) ||
          left.title.localeCompare(right.title)
        );
      });
    }
    if (this.sortMode === 'popularity') {
      return copy.sort((left, right) => {
        const leftEntry = getPoolEntry(left.id);
        const rightEntry = getPoolEntry(right.id);
        return (
          (rightEntry?.popularity ?? 0) - (leftEntry?.popularity ?? 0) ||
          Number(!leftEntry?.featured) - Number(!rightEntry?.featured) ||
          left.title.localeCompare(right.title)
        );
      });
    }
    return copy.sort((left, right) => {
      const leftEntry = getPoolEntry(left.id);
      const rightEntry = getPoolEntry(right.id);
      return (
        Number(!leftEntry?.featured) - Number(!rightEntry?.featured) ||
        (leftEntry?.tier ?? 99) - (rightEntry?.tier ?? 99) ||
        (leftEntry?.difficulty ?? 99) - (rightEntry?.difficulty ?? 99) ||
        left.title.localeCompare(right.title)
      );
    });
  }

  private renderStartCards(): void {
    const visible = this.visibleRiffs();
    this.el.libraryCount.textContent = `${visible.length} of ${this.riffs.length} riff${this.riffs.length === 1 ? '' : 's'}`;
    this.el.startCards.replaceChildren();

    if (visible.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'library-empty';
      empty.textContent = 'No riffs match these filters. Try clearing the search or choosing another tier.';
      this.el.startCards.append(empty);
      return;
    }

    for (const riff of visible) {
      const stats = this.stats[riff.id];
      const keyCount = riff.keyboardRange.highestMidi - riff.keyboardRange.lowestMidi + 1;
      const isUser = this.userRiffs.some((entry) => entry.id === riff.id);
      const entry = getPoolEntry(riff.id);
      const tierText = entry ? `Tier ${entry.tier} · ${CATEGORY_LABELS[entry.categories[0]]}` : 'Local riff';
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'riff-card';
      card.dataset.riff = riff.id;
      if (riff.id === this.settings.lastRiffId) card.classList.add('is-last');
      if (isUser) card.classList.add('is-user');
      if (entry?.featured) card.classList.add('is-featured');
      card.innerHTML = `
        <span class="riff-kicker">${escapeHtml(tierText)}${entry?.featured ? ' · ★ Featured' : ''}</span>
        <span class="riff-title">${escapeHtml(riff.title)}</span>
        <span class="riff-composer">${escapeHtml(riff.composer)}</span>
        <span class="riff-meta">${escapeHtml(riff.keySignature)} · ${escapeHtml(riff.timeSignature)} · ${riff.tempoBpm} BPM · ${riff.melody.length} notes · ${keyCount} keys wide</span>
        <span class="riff-best${stats ? '' : ' muted'}">${
          stats
            ? `★ Best first-try: ${Math.min(stats.bestFirstTry, stats.bestTargets)}/${stats.bestTargets}`
            : isUser
              ? 'Your local riff'
              : 'Not played yet'
        }</span>
        <span class="riff-start">Start →</span>
      `;
      this.el.startCards.append(card);
    }
  }

  private buildRiffSelect(): void {
    this.el.riffSelect.replaceChildren();
    for (const riff of this.riffs) {
      const option = document.createElement('option');
      option.value = riff.id;
      option.textContent = this.userRiffs.some((entry) => entry.id === riff.id)
        ? `${riff.title} (yours)`
        : riff.title;
      this.el.riffSelect.append(option);
    }
  }

  private buildLibrarySelect(): void {
    const current = this.el.librarySelect.value;
    this.el.librarySelect.replaceChildren();
    for (const riff of this.riffs) {
      const option = document.createElement('option');
      option.value = riff.id;
      option.textContent = this.userRiffs.some((entry) => entry.id === riff.id)
        ? `${riff.title} (yours)`
        : riff.title;
      this.el.librarySelect.append(option);
    }
    if (current && findRiff(this.riffs, current)) this.el.librarySelect.value = current;
    this.updateLibraryButtons();
  }

  private updateLibraryButtons(): void {
    const riff = findRiff(this.riffs, this.el.librarySelect.value);
    const isUser = riff ? this.userRiffs.some((entry) => entry.id === riff.id) : false;
    this.el.toolDelete.hidden = !isUser;
    this.el.toolExport.disabled = !riff;
    this.el.toolShare.disabled = !riff;
  }

  private refreshLibrary(): void {
    this.riffs = mergeRiffs(this.userRiffs);
    this.buildRiffSelect();
    this.buildLibrarySelect();
    this.renderStartCards();
  }

  private updateLabelsButton(): void {
    this.el.labelsToggle.textContent = this.labels ? 'Labels: On' : 'Labels: Off';
    this.el.labelsToggle.setAttribute('aria-pressed', this.labels ? 'true' : 'false');
  }

  private updateStaffButton(): void {
    this.el.staffToggle.setAttribute('aria-pressed', this.staffOpen ? 'true' : 'false');
    this.el.staffToggle.classList.toggle('on', this.staffOpen);
  }

  private renderStaff(): void {
    if (!this.staffOpen) return;
    const current = this.current;
    if (!current) return;
    this.staff.render(
      current.riff,
      current.completed ? current.totalNotes : current.solvedCount,
      current.totalNotes,
    );
  }

  private async saveUserRiff(riff: Riff): Promise<void> {
    await this.storageReady;
    this.userRiffs = [...this.userRiffs, riff];
    await saveUserRiffs(this.userRiffs);
    this.resetBrowseFilters();
    this.refreshLibrary();
    this.settings = { ...this.settings, lastRiffId: riff.id };
    void saveSettings(this.settings);
    this.el.riffSelect.value = riff.id;
    this.el.librarySelect.value = riff.id;
    this.updateLibraryButtons();
    this.setStartStatus(`Saved “${riff.title}” on this device.`, 'success');
    this.editor.hide();
    this.showStartScreen();
  }

  private async addImportedRiff(riff: Riff): Promise<Riff> {
    await this.storageReady;
    const existing = this.riffs.find((entry) => sameRiff(entry, riff));
    if (existing) return existing;

    const id = uniqueRiffId(riff.id || riff.title, this.riffs.map((entry) => entry.id));
    const next: Riff = { ...riff, id };
    this.userRiffs = [...this.userRiffs, next];
    await saveUserRiffs(this.userRiffs);
    this.resetBrowseFilters();
    this.refreshLibrary();
    this.el.riffSelect.value = next.id;
    this.el.librarySelect.value = next.id;
    this.updateLibraryButtons();
    return next;
  }

  private async importFile(file: File): Promise<void> {
    try {
      const text = await file.text();
      const result = parseRiffText(text);
      if (!result.ok || !result.riff) {
        this.setStartStatus(`Import failed: ${result.errors[0] ?? 'invalid riff.'}`, 'error');
        return;
      }
      const candidate = result.riff;
      const duplicate = this.riffs.some((entry) => sameRiff(entry, candidate));
      const imported = await this.addImportedRiff(candidate);
      this.setStartStatus(
        duplicate
          ? `“${imported.title}” is already in your library.`
          : `Imported “${imported.title}” from ${file.name}. Tap the card to play.`,
        duplicate ? 'neutral' : 'success',
      );
    } catch (error) {
      this.setStartStatus(
        `Import failed: ${error instanceof Error ? error.message : 'could not read the file.'}`,
        'error',
      );
    }
  }

  private async importMidi(file: File): Promise<void> {
    try {
      const buffer = await file.arrayBuffer();
      const inspection = inspectMidiFile(buffer);
      if (!inspection.ok) {
        this.setStartStatus(`MIDI import failed: ${inspection.errors[0] ?? 'unknown error.'}`, 'error');
        return;
      }
      if (inspection.tracks.length === 1) {
        this.finishMidiImport(buffer, file.name, inspection.tracks[0].index, false);
        return;
      }
      this.pendingMidi = { buffer, fileName: file.name, inspection };
      this.showMidiDialog();
    } catch (error) {
      this.setStartStatus(
        `MIDI import failed: ${error instanceof Error ? error.message : 'could not read the file.'}`,
        'error',
      );
    }
  }

  private showMidiDialog(): void {
    const pending = this.pendingMidi;
    if (!pending) return;
    const inspection = pending.inspection;
    this.el.midiFile.textContent = `${pending.fileName} · ${inspection.tracks.length} tracks · ${
      inspection.timeSignature ?? '—'
    } · ${inspection.keySignature ?? '—'} · ${inspection.tempoBpm} BPM`;
    this.el.midiTrackSelect.replaceChildren(
      ...inspection.tracks.map((track) => {
        const range =
          track.lowestMidi !== null && track.highestMidi !== null
            ? ` · ${midiToSpell(track.lowestMidi, inspection.keySignature ?? 'C')}–${midiToSpell(
                track.highestMidi,
                inspection.keySignature ?? 'C',
              )}`
            : '';
        return new Option(
          `${track.name} — ${track.noteCount} notes${range}${track.recommended ? ' ★' : ''}`,
          String(track.index),
        );
      }),
    );
    const recommended = inspection.tracks.find((track) => track.recommended) ?? inspection.tracks[0];
    this.el.midiTrackSelect.value = String(recommended.index);
    this.el.midiTranspose.checked = true;
    this.el.midiStatus.textContent = 'Choose the track that carries the melody.';
    this.el.midiStatus.className = 'editor-status tone-neutral';
    this.updateMidiTrackDetail();
    this.el.midiScreen.hidden = false;
    requestAnimationFrame(() => this.el.midiImport.focus({ preventScroll: true }));
  }

  private updateMidiTrackDetail(): void {
    const pending = this.pendingMidi;
    if (!pending) return;
    const track = pending.inspection.tracks.find(
      (entry) => String(entry.index) === this.el.midiTrackSelect.value,
    );
    if (!track) {
      this.el.midiTrackDetail.textContent = 'No track selected.';
      return;
    }
    const key = pending.inspection.keySignature ?? 'C';
    const range =
      track.lowestMidi !== null && track.highestMidi !== null
        ? `${midiToSpell(track.lowestMidi, key)}–${midiToSpell(track.highestMidi, key)}`
        : 'empty';
    this.el.midiTrackDetail.textContent = `${track.noteCount} notes after chord collapse · ${track.rawNoteCount} raw note events · range ${range}${
      track.recommended ? ' · recommended melodic line' : ''
    }`;
  }

  private closeMidiDialog(): void {
    this.el.midiScreen.hidden = true;
    this.pendingMidi = null;
  }

  private importSelectedMidiTrack(): void {
    const pending = this.pendingMidi;
    if (!pending) return;
    const index = Number(this.el.midiTrackSelect.value);
    this.finishMidiImport(pending.buffer, pending.fileName, index, this.el.midiTranspose.checked);
  }

  private finishMidiImport(
    buffer: ArrayBuffer,
    fileName: string,
    trackIndex: number,
    transpose: boolean,
  ): void {
    const result = parseMidiFile(buffer, fileName, { trackIndex, transpose });
    if (!result.ok || !result.riff) {
      const message = `MIDI import failed: ${result.errors[0] ?? 'unknown error.'}`;
      if (this.pendingMidi) {
        this.el.midiStatus.textContent = message;
        this.el.midiStatus.className = 'editor-status tone-error';
      } else {
        this.setStartStatus(message, 'error');
      }
      return;
    }
    this.el.midiScreen.hidden = true;
    this.pendingMidi = null;
    this.editor.show(result.riff);
    this.editor.notify('MIDI imported. Check the key, tempo, and phrases, then Save riff.');
  }

  private showCatalogueDialog(): void {
    this.refreshCatalogueDialog();
    this.el.catalogueScreen.hidden = false;
    requestAnimationFrame(() => this.el.catalogueExport.focus({ preventScroll: true }));
  }

  private closeCatalogueDialog(): void {
    this.el.catalogueScreen.hidden = true;
  }

  private refreshCatalogueDialog(): void {
    const overlay = getCatalogueOverlay();
    const entries = getEffectivePoolEntries();
    const collections = getEffectiveCollections();
    this.el.catalogueSummary.textContent = `${Object.keys(entries).length} metadata entries · ${
      collections.length
    } collections · ${overlay ? 'local overlay active' : 'shipped data'}`;
    this.el.catalogueReset.disabled = !overlay;
  }

  private setCatalogueStatus(message: string, tone: StatusTone): void {
    this.el.catalogueStatus.textContent = message;
    this.el.catalogueStatus.className = `editor-status tone-${tone}`;
  }

  private async importCatalogue(file: File): Promise<void> {
    try {
      const result = parseCatalogueText(await file.text());
      if (!result.ok || !result.file) {
        this.setCatalogueStatus(`Catalogue import failed: ${result.errors[0] ?? 'unknown error.'}`, 'error');
        return;
      }
      applyCatalogueFile(result.file);
      const counts = catalogueCounts(result.file);
      this.applyCatalogueChange(
        `Imported ${counts.entries} metadata entries and ${counts.collections} collections.`,
      );
    } catch (error) {
      this.setCatalogueStatus(
        `Catalogue import failed: ${error instanceof Error ? error.message : 'could not read the file.'}`,
        'error',
      );
    }
  }

  private applyCatalogueChange(message: string): void {
    this.buildBrowseOptions();
    this.resetBrowseFilters();
    this.refreshLibrary();
    this.refreshCatalogueDialog();
    this.setCatalogueStatus(message, 'success');
    this.setStartStatus(message, 'success');
  }

  private async consumeShareHash(): Promise<void> {
    const payload = readSharePayloadFromHash();
    if (!payload) return;
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);

    const result = await decodeSharePayload(payload);
    if (!result.ok || !result.riff) {
      this.setStartStatus(
        `Could not load the shared riff: ${result.errors[0] ?? 'invalid payload.'}`,
        'error',
      );
      return;
    }
    const imported = await this.addImportedRiff(result.riff);
    this.setStartStatus(`Loaded shared riff “${imported.title}”. Starting…`, 'success');
    await this.startRiff(imported.id);
  }

  private async deleteUserRiff(riff: Riff): Promise<void> {
    if (!this.userRiffs.some((entry) => entry.id === riff.id)) return;
    if (!window.confirm(`Remove “${riff.title}” from this device?`)) return;

    this.userRiffs = this.userRiffs.filter((entry) => entry.id !== riff.id);
    await saveUserRiffs(this.userRiffs);
    if (this.settings.lastRiffId === riff.id) {
      this.settings = { ...this.settings, lastRiffId: this.riffs.find((entry) => entry.id !== riff.id)?.id ?? null };
      void saveSettings(this.settings);
    }
    this.refreshLibrary();
    this.setStartStatus(`Removed “${riff.title}”.`, 'neutral');
    if (this.current?.riff.id === riff.id) this.showStartScreen();
  }

  private downloadWithFeedback(riff: Riff, button: HTMLButtonElement): void {
    const original = button.textContent;
    downloadRiff(riff);
    button.textContent = 'Downloaded ✓';
    window.setTimeout(() => {
      button.textContent = original;
    }, 1400);
    if (!this.el.startScreen.hidden) {
      this.setStartStatus(`Exported “${riff.title}” as canonical JSON.`, 'success');
    }
  }

  private async shareWithFeedback(riff: Riff, button: HTMLButtonElement): Promise<void> {
    const original = button.textContent;
    button.disabled = true;
    button.textContent = 'Building link…';
    try {
      const url = await buildShareUrl(riff);
      let shared = false;
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: `${riff.title} — EarRiff`, text: 'Learn this riff by ear.', url });
          shared = true;
        } catch {
          // Abort or unsupported payload: fall back to the clipboard.
        }
      }
      if (!shared) shared = await copyText(url);
      if (!shared) window.prompt('Copy this EarRiff share link:', url);
      button.textContent = shared ? 'Link ready ✓' : 'Link shown';
      if (!this.el.startScreen.hidden) {
        this.setStartStatus(
          shared
            ? 'Share link ready. The riff travels inside the URL; nothing is uploaded.'
            : 'Clipboard blocked. Copy the link from the prompt, or use Export.',
          shared ? 'success' : 'error',
        );
      }
    } finally {
      button.disabled = false;
      window.setTimeout(() => {
        button.textContent = original;
      }, 1600);
    }
  }

  private setStartStatus(text: string, tone: 'neutral' | 'success' | 'error'): void {
    this.el.startStatus.textContent = text;
    this.el.startStatus.className = `start-status tone-${tone}`;
  }

  private setAppInert(inert: boolean): void {
    this.el.app.inert = inert;
  }

  private setupRotationGuard(): void {
    const update = () => {
      const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
      const portrait = window.innerHeight > window.innerWidth;
      this.el.rotateGuard.hidden = this.rotateDismissed || !(coarsePointer && portrait);
    };

    this.el.rotateContinue.addEventListener('click', () => {
      this.rotateDismissed = true;
      update();
    });
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.screen.orientation?.addEventListener('change', update);
    update();
  }

  private async tryLockLandscape(): Promise<void> {
    try {
      const orientation = window.screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      await orientation.lock?.('landscape');
    } catch {
      // Orientation locking is restricted to fullscreen/installed PWAs.
      // The CSS/JS rotate guard covers regular browser tabs.
    }
  }
}
