import type { AudioEngine, Playback } from '../audio/AudioEngine';
import {
  ALL_INTERVALS,
  DEFAULT_INTERVALS,
  QUIZ_TEMPO,
  correctChoice,
  isCorrect,
  pickQuestion,
  questionNotes,
  quizChoices,
  type IntervalDirection,
  type QuizConfig,
  type QuizQuestion,
} from '../game/intervalQuiz';
import {
  isNoteCorrect,
  noteChoices,
  noteLabel,
  pickNoteQuestion,
  type NotePool,
  type NoteQuestion,
} from '../game/noteQuiz';
import { intervalLabel, intervalName } from '../game/progress';
import { midiToSpell } from '../music/theory';

export type EarMode = 'intervals' | 'notes';

export interface EarTrainingDeps {
  audio: AudioEngine;
  onIntervalAnswer: (semitones: number, correct: boolean) => void;
  onNoteAnswer: (pitchClass: number, correct: boolean) => void;
  onClose: () => void;
}

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Element #${id} is missing from index.html.`);
  return element as T;
}

/** Ear training: name the interval, or name the note. Nothing is shown before the guess. */
export class EarTrainingView {
  private readonly deps: EarTrainingDeps;
  private readonly screen: HTMLElement;
  private readonly status: HTMLElement;
  private readonly count: HTMLElement;
  private readonly answers: HTMLElement;
  private readonly intervalSettings: HTMLElement;
  private readonly noteSettings: HTMLElement;
  private readonly intervalSet: HTMLElement;
  private readonly startBtn: HTMLButtonElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly intervalTab: HTMLButtonElement;
  private readonly noteTab: HTMLButtonElement;
  private readonly upBtn: HTMLButtonElement;
  private readonly downBtn: HTMLButtonElement;
  private readonly naturalBtn: HTMLButtonElement;
  private readonly chromaticBtn: HTMLButtonElement;

  private mode: EarMode = 'intervals';
  private intervalConfig: QuizConfig = {
    semitones: [...DEFAULT_INTERVALS],
    direction: 'up',
  };
  private notePool: NotePool = 'natural';
  private intervalQuestion: QuizQuestion | null = null;
  private noteQuestion: NoteQuestion | null = null;
  private answered = false;
  private asked = 0;
  private correct = 0;
  private playback: Playback | null = null;

  constructor(deps: EarTrainingDeps) {
    this.deps = deps;
    this.screen = byId('ear-screen');
    this.status = byId('ear-status');
    this.count = byId('ear-count');
    this.answers = byId('ear-answers');
    this.intervalSettings = byId('ear-interval-settings');
    this.noteSettings = byId('ear-note-settings');
    this.intervalSet = byId('ear-interval-set');
    this.startBtn = byId('ear-start');
    this.playBtn = byId('ear-play');
    this.nextBtn = byId('ear-next');
    this.intervalTab = byId('ear-tab-intervals');
    this.noteTab = byId('ear-tab-notes');
    this.upBtn = byId('ear-dir-up');
    this.downBtn = byId('ear-dir-down');
    this.naturalBtn = byId('ear-note-natural');
    this.chromaticBtn = byId('ear-note-chromatic');

    this.renderSet();
    this.syncTabs('intervals');
    this.bind();
  }

  show(): void {
    this.screen.hidden = false;
    this.resetSession(this.promptForMode());
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    requestAnimationFrame(() => this.startBtn.focus({ preventScroll: true }));
  }

  hide(): void {
    this.stopPlayback();
    this.screen.hidden = true;
  }

  private bind(): void {
    byId('ear-close').addEventListener('click', () => this.deps.onClose());
    this.startBtn.addEventListener('click', () => this.start());
    this.playBtn.addEventListener('click', () => this.play());
    this.nextBtn.addEventListener('click', () => this.nextQuestion());
    this.intervalTab.addEventListener('click', () => this.setMode('intervals'));
    this.noteTab.addEventListener('click', () => this.setMode('notes'));
    this.upBtn.addEventListener('click', () => this.setDirection('up'));
    this.downBtn.addEventListener('click', () => this.setDirection('down'));
    this.naturalBtn.addEventListener('click', () => this.setNotePool('natural'));
    this.chromaticBtn.addEventListener('click', () => this.setNotePool('chromatic'));

    this.answers.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-guess]');
      if (button) this.answer(Number(button.dataset.guess));
    });

    this.intervalSet.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-interval]');
      if (button) this.toggleInterval(Number(button.dataset.interval));
    });

    document.addEventListener('keydown', (event) => {
      if (this.screen.hidden || this.answered) return;
      const index = Number(event.key);
      if (!Number.isInteger(index) || index < 1 || index > 9) return;
      const button = this.answers.querySelectorAll<HTMLButtonElement>('[data-guess]')[index - 1];
      if (button) {
        event.preventDefault();
        button.click();
      }
    });
  }

  private setMode(mode: EarMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.syncTabs(mode);
    this.resetSession(this.promptForMode());
  }

  private syncTabs(mode: EarMode): void {
    this.intervalTab.setAttribute('aria-selected', String(mode === 'intervals'));
    this.noteTab.setAttribute('aria-selected', String(mode === 'notes'));
    this.intervalSettings.hidden = mode !== 'intervals';
    this.noteSettings.hidden = mode !== 'notes';
  }

  private promptForMode(): string {
    return this.mode === 'intervals'
      ? 'Choose intervals, then press Start.'
      : 'Press Start to hear one note, then name it.';
  }

  private start(): void {
    this.asked = 0;
    this.correct = 0;
    this.intervalQuestion = null;
    this.noteQuestion = null;
    this.startBtn.textContent = 'Restart';
    this.nextQuestion();
  }

  private nextQuestion(): void {
    this.answered = false;
    this.nextBtn.disabled = true;

    if (this.mode === 'intervals') {
      const question = pickQuestion(this.intervalConfig, Math.random, this.intervalQuestion);
      if (!question) {
        this.setStatus('Choose at least one interval to practise.', 'error');
        return;
      }
      this.intervalQuestion = question;
      this.noteQuestion = null;
      this.setStatus(`Listen${this.intervalConfig.direction === 'down' ? ' down' : ' up'}…`, 'neutral');
    } else {
      const question = pickNoteQuestion(this.notePool, Math.random, this.noteQuestion);
      if (!question) {
        this.setStatus('No notes available to practise.', 'error');
        return;
      }
      this.noteQuestion = question;
      this.intervalQuestion = null;
      this.setStatus('Listen…', 'neutral');
    }

    this.renderAnswers();
    this.updateCount();
    this.playBtn.disabled = false;
    this.play();
    if (!this.answered) {
      this.setStatus(
        this.mode === 'intervals' ? 'Which interval did you hear?' : 'Which note did you hear?',
        'neutral',
      );
    }
  }

  private play(): void {
    this.stopPlayback();
    if (this.mode === 'intervals') {
      const question = this.intervalQuestion;
      if (!question) return;
      this.playback = this.deps.audio.playSequence(questionNotes(question), QUIZ_TEMPO, {
        instrument: 'piano_grand',
        velocity: 0.9,
      });
    } else {
      const question = this.noteQuestion;
      if (!question) return;
      this.deps.audio.stopAll();
      this.deps.audio.playNote(question.midi, 1.1, undefined, 0.9);
    }
  }

  private answer(guess: number): void {
    if (this.answered || !Number.isInteger(guess)) return;

    if (this.mode === 'intervals') {
      const question = this.intervalQuestion;
      if (!question) return;
      this.answered = true;
      this.asked += 1;
      const correct = isCorrect(question, guess);
      if (correct) this.correct += 1;
      this.markAnswers(correctChoice(question), guess, correct);
      this.updateCount();
      this.playBtn.disabled = false;
      this.nextBtn.disabled = false;
      this.deps.onIntervalAnswer(question.semitones, correct);
      this.setStatus(
        correct
          ? `Correct — ${intervalLabel(question.semitones)}.`
          : `Not quite — it was ${intervalLabel(question.semitones)}. You chose ${intervalName(guess)}.`,
        correct ? 'success' : 'error',
      );
    } else {
      const question = this.noteQuestion;
      if (!question) return;
      this.answered = true;
      this.asked += 1;
      const correct = isNoteCorrect(question, guess);
      if (correct) this.correct += 1;
      this.markAnswers(question.pitchClass, guess, correct);
      this.updateCount();
      this.playBtn.disabled = false;
      this.nextBtn.disabled = false;
      this.deps.onNoteAnswer(question.pitchClass, correct);
      const name = midiToSpell(question.midi, 'C');
      this.setStatus(
        correct
          ? `Correct — ${name}.`
          : `Not quite — it was ${name}. You chose ${noteLabel(guess)}.`,
        correct ? 'success' : 'error',
      );
    }

    requestAnimationFrame(() => this.nextBtn.focus({ preventScroll: true }));
  }

  private markAnswers(correctGuess: number, guess: number, correct: boolean): void {
    for (const button of this.answers.querySelectorAll<HTMLButtonElement>('[data-guess]')) {
      const value = Number(button.dataset.guess);
      button.disabled = true;
      button.classList.toggle('is-correct', value === correctGuess);
      button.classList.toggle('is-wrong', !correct && value === guess);
    }
  }

  private setDirection(direction: IntervalDirection): void {
    if (this.intervalConfig.direction === direction) return;
    this.intervalConfig = { ...this.intervalConfig, direction };
    this.upBtn.setAttribute('aria-pressed', String(direction === 'up'));
    this.downBtn.setAttribute('aria-pressed', String(direction === 'down'));
    this.resetSession(`Now listening ${direction === 'down' ? 'down' : 'up'}. Press Start.`);
  }

  private setNotePool(pool: NotePool): void {
    if (this.notePool === pool) return;
    this.notePool = pool;
    this.naturalBtn.setAttribute('aria-pressed', String(pool === 'natural'));
    this.chromaticBtn.setAttribute('aria-pressed', String(pool === 'chromatic'));
    this.resetSession(
      pool === 'natural'
        ? 'Naturals only. Press Start.'
        : 'All twelve notes. Press Start.',
    );
  }

  private toggleInterval(semitones: number): void {
    if (!Number.isInteger(semitones)) return;
    const selected = new Set(this.intervalConfig.semitones);
    if (selected.has(semitones)) {
      if (selected.size === 1) {
        this.setStatus('Keep at least one interval selected.', 'error');
        return;
      }
      selected.delete(semitones);
    } else {
      selected.add(semitones);
    }
    this.intervalConfig = { ...this.intervalConfig, semitones: [...selected].sort((a, b) => a - b) };
    this.renderSet();
    this.resetSession('Selection changed. Press Start.');
  }

  private resetSession(message: string): void {
    this.stopPlayback();
    this.intervalQuestion = null;
    this.noteQuestion = null;
    this.answered = false;
    this.asked = 0;
    this.correct = 0;
    this.startBtn.textContent = 'Start';
    this.playBtn.disabled = true;
    this.nextBtn.disabled = true;
    this.renderAnswers();
    this.updateCount();
    this.setStatus(message, 'neutral');
  }

  private renderSet(): void {
    const selected = new Set(this.intervalConfig.semitones);
    const chips = ALL_INTERVALS.map((semitones) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'interval-chip';
      button.dataset.interval = String(semitones);
      button.textContent = intervalName(semitones);
      button.setAttribute('aria-pressed', String(selected.has(semitones)));
      return button;
    });
    this.intervalSet.replaceChildren(...chips);
  }

  private renderAnswers(): void {
    const choices =
      this.mode === 'intervals'
        ? quizChoices(this.intervalConfig).map((choice) => ({
            value: choice.semitones,
            label: choice.label,
          }))
        : noteChoices(this.notePool).map((choice) => ({
            value: choice.pitchClass,
            label: choice.label,
          }));

    const hasQuestion = this.mode === 'intervals' ? Boolean(this.intervalQuestion) : Boolean(this.noteQuestion);
    const buttons = choices.map((choice, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'interval-answer';
      button.dataset.guess = String(choice.value);
      button.disabled = !hasQuestion || this.answered;
      if (index < 9) button.title = `Press ${index + 1}`;
      button.innerHTML = `<span class="interval-answer-label">${choice.label}</span>${
        index < 9 ? `<span class="interval-answer-key">${index + 1}</span>` : ''
      }`;
      return button;
    });
    this.answers.replaceChildren(...buttons);
  }

  private updateCount(): void {
    this.count.textContent = this.hasQuestion()
      ? this.asked === 0
        ? 'Listening'
        : `${this.correct}/${this.asked} correct`
      : 'Not started';
  }

  private hasQuestion(): boolean {
    return this.mode === 'intervals' ? this.intervalQuestion !== null : this.noteQuestion !== null;
  }

  private setStatus(message: string, tone: 'neutral' | 'success' | 'error'): void {
    this.status.textContent = message;
    this.status.className = `interval-status tone-${tone}`;
  }

  private stopPlayback(): void {
    this.playback?.stop();
    this.playback = null;
  }
}
