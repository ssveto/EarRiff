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
import { intervalLabel, intervalName } from '../game/progress';

export interface IntervalDeps {
  audio: AudioEngine;
  onAnswer: (semitones: number, correct: boolean) => void;
  onClose: () => void;
}

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Element #${id} is missing from index.html.`);
  return element as T;
}

/** Name-the-interval ear training. No notes are shown, only heard. */
export class IntervalView {
  private readonly deps: IntervalDeps;
  private readonly screen: HTMLElement;
  private readonly setHost: HTMLElement;
  private readonly answers: HTMLElement;
  private readonly status: HTMLElement;
  private readonly count: HTMLElement;
  private readonly startBtn: HTMLButtonElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly upBtn: HTMLButtonElement;
  private readonly downBtn: HTMLButtonElement;

  private config: QuizConfig = {
    semitones: [...DEFAULT_INTERVALS],
    direction: 'up',
  };
  private question: QuizQuestion | null = null;
  private answered = false;
  private asked = 0;
  private correct = 0;
  private playback: Playback | null = null;

  constructor(deps: IntervalDeps) {
    this.deps = deps;
    this.screen = byId('interval-screen');
    this.setHost = byId('interval-set');
    this.answers = byId('interval-answers');
    this.status = byId('interval-status');
    this.count = byId('interval-count');
    this.startBtn = byId('interval-start');
    this.playBtn = byId('interval-play');
    this.nextBtn = byId('interval-next');
    this.upBtn = byId('interval-dir-up');
    this.downBtn = byId('interval-dir-down');

    this.renderSet();
    this.resetSession('Choose intervals, then press Start.');
    this.bind();
  }

  show(): void {
    this.screen.hidden = false;
    this.resetSession('Choose intervals, then press Start.');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    requestAnimationFrame(() => this.startBtn.focus({ preventScroll: true }));
  }

  hide(): void {
    this.stopPlayback();
    this.screen.hidden = true;
  }

  private bind(): void {
    byId('interval-close').addEventListener('click', () => this.deps.onClose());
    this.startBtn.addEventListener('click', () => this.start());
    this.playBtn.addEventListener('click', () => this.play());
    this.nextBtn.addEventListener('click', () => this.nextQuestion());
    this.upBtn.addEventListener('click', () => this.setDirection('up'));
    this.downBtn.addEventListener('click', () => this.setDirection('down'));

    this.answers.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-guess]');
      if (button) this.answer(Number(button.dataset.guess));
    });

    this.setHost.addEventListener('click', (event) => {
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

  private start(): void {
    this.asked = 0;
    this.correct = 0;
    this.question = null;
    this.startBtn.textContent = 'Restart';
    this.nextQuestion();
  }

  private nextQuestion(): void {
    const question = pickQuestion(this.config, Math.random, this.question);
    if (!question) {
      this.setStatus('Choose at least one interval to practise.', 'error');
      return;
    }

    this.question = question;
    this.answered = false;
    this.renderAnswers();
    this.updateCount();
    this.nextBtn.disabled = true;
    this.playBtn.disabled = false;
    this.setStatus(`Listen${this.config.direction === 'down' ? ' down' : ' up'}…`, 'neutral');
    this.play();
  }

  private play(): void {
    const question = this.question;
    if (!question) return;
    this.stopPlayback();
    this.playback = this.deps.audio.playSequence(questionNotes(question), QUIZ_TEMPO, {
      instrument: 'piano_grand',
      velocity: 0.9,
    });
    if (!this.answered) this.setStatus('Which interval did you hear?', 'neutral');
  }

  private answer(guess: number): void {
    const question = this.question;
    if (!question || this.answered || !Number.isInteger(guess)) return;

    this.answered = true;
    this.asked += 1;
    const correct = isCorrect(question, guess);
    if (correct) this.correct += 1;

    for (const button of this.answers.querySelectorAll<HTMLButtonElement>('[data-guess]')) {
      const value = Number(button.dataset.guess);
      button.disabled = true;
      button.classList.toggle('is-correct', value === correctChoice(question));
      button.classList.toggle('is-wrong', !correct && value === guess);
    }

    this.updateCount();
    this.playBtn.disabled = false;
    this.nextBtn.disabled = false;
    this.deps.onAnswer(question.semitones, correct);
    this.setStatus(
      correct
        ? `Correct — ${intervalLabel(question.semitones)}.`
        : `Not quite — it was ${intervalLabel(question.semitones)}. You chose ${intervalName(guess)}.`,
      correct ? 'success' : 'error',
    );
    requestAnimationFrame(() => this.nextBtn.focus({ preventScroll: true }));
  }

  private setDirection(direction: IntervalDirection): void {
    if (this.config.direction === direction) return;
    this.config = { ...this.config, direction };
    this.upBtn.setAttribute('aria-pressed', String(direction === 'up'));
    this.downBtn.setAttribute('aria-pressed', String(direction === 'down'));
    this.resetSession(
      `Now listening ${direction === 'down' ? 'down' : 'up'}. Press Start.`,
    );
  }

  private toggleInterval(semitones: number): void {
    if (!Number.isInteger(semitones)) return;
    const selected = new Set(this.config.semitones);
    if (selected.has(semitones)) {
      if (selected.size === 1) {
        this.setStatus('Keep at least one interval selected.', 'error');
        return;
      }
      selected.delete(semitones);
    } else {
      selected.add(semitones);
    }
    this.config = { ...this.config, semitones: [...selected].sort((a, b) => a - b) };
    this.renderSet();
    this.resetSession('Selection changed. Press Start.');
  }

  private resetSession(message: string): void {
    this.stopPlayback();
    this.question = null;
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
    const selected = new Set(this.config.semitones);
    const chips = ALL_INTERVALS.map((semitones) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'interval-chip';
      button.dataset.interval = String(semitones);
      button.textContent = intervalName(semitones);
      button.setAttribute('aria-pressed', String(selected.has(semitones)));
      return button;
    });
    this.setHost.replaceChildren(...chips);
  }

  private renderAnswers(): void {
    const choices = quizChoices(this.config);
    const buttons = choices.map((choice, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'interval-answer';
      button.dataset.guess = String(choice.semitones);
      button.disabled = !this.question || this.answered;
      button.title = `Press ${index + 1}`;
      button.innerHTML = `<span class="interval-answer-label">${choice.label}</span><span class="interval-answer-key">${index + 1}</span>`;
      return button;
    });
    this.answers.replaceChildren(...buttons);
  }

  private updateCount(): void {
    this.count.textContent = this.question
      ? this.asked === 0
        ? 'Listening'
        : `${this.correct}/${this.asked} correct`
      : 'Not started';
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
