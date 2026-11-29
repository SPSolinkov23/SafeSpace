/**
 * Trained Volunteer course. The texts (pages, questions, options) live in the
 * web app's translation files under `volunteer.*`; only the structure and the
 * answer keys live here, on the server, so the keys never reach the browser.
 *
 * If you change a question, update `volunteer.quiz.<id>` in every
 * apps/web/messages/*.json AND the `correct` index below.
 *
 * Three quiz sets, the same five modules:
 *   standard  the course quiz for new applicants (q1–q10)
 *   retake    different questions, same level, after a first strike (r1–r10)
 *   hard      subtler questions and a higher pass mark, after a second strike (h1–h12)
 */
import type { QuizSet } from '@safespace/shared';

export const TRAINING_MODULES = ['listening', 'boundaries', 'crisis', 'privacy', 'platform'] as const;
export type TrainingModule = (typeof TRAINING_MODULES)[number];

export interface QuizQuestion {
  id: string;
  module: TrainingModule;
  options: number;
  /** Index (0-based) of the correct option. */
  correct: number;
}

export const QUIZZES: Record<QuizSet, QuizQuestion[]> = {
  standard: [
    { id: 'q1', module: 'listening', options: 4, correct: 1 },
    { id: 'q2', module: 'listening', options: 4, correct: 2 },
    { id: 'q3', module: 'boundaries', options: 4, correct: 0 },
    { id: 'q4', module: 'boundaries', options: 4, correct: 3 },
    { id: 'q5', module: 'crisis', options: 4, correct: 1 },
    { id: 'q6', module: 'crisis', options: 4, correct: 2 },
    { id: 'q7', module: 'privacy', options: 4, correct: 0 },
    { id: 'q8', module: 'privacy', options: 4, correct: 2 },
    { id: 'q9', module: 'platform', options: 4, correct: 3 },
    { id: 'q10', module: 'platform', options: 4, correct: 1 },
  ],
  retake: [
    { id: 'r1', module: 'listening', options: 4, correct: 1 },
    { id: 'r2', module: 'listening', options: 4, correct: 2 },
    { id: 'r3', module: 'boundaries', options: 4, correct: 1 },
    { id: 'r4', module: 'boundaries', options: 4, correct: 3 },
    { id: 'r5', module: 'crisis', options: 4, correct: 3 },
    { id: 'r6', module: 'crisis', options: 4, correct: 0 },
    { id: 'r7', module: 'privacy', options: 4, correct: 0 },
    { id: 'r8', module: 'privacy', options: 4, correct: 2 },
    { id: 'r9', module: 'platform', options: 4, correct: 2 },
    { id: 'r10', module: 'platform', options: 4, correct: 3 },
  ],
  hard: [
    { id: 'h1', module: 'listening', options: 4, correct: 1 },
    { id: 'h2', module: 'listening', options: 4, correct: 2 },
    { id: 'h3', module: 'listening', options: 4, correct: 1 },
    { id: 'h4', module: 'boundaries', options: 4, correct: 0 },
    { id: 'h5', module: 'boundaries', options: 4, correct: 2 },
    { id: 'h6', module: 'boundaries', options: 4, correct: 2 },
    { id: 'h7', module: 'crisis', options: 4, correct: 3 },
    { id: 'h8', module: 'crisis', options: 4, correct: 0 },
    { id: 'h9', module: 'crisis', options: 4, correct: 0 },
    { id: 'h10', module: 'privacy', options: 4, correct: 3 },
    { id: 'h11', module: 'privacy', options: 4, correct: 1 },
    { id: 'h12', module: 'platform', options: 4, correct: 2 },
  ],
};

/** The course quiz (kept as a name for the places that only deal with new applicants). */
export const QUIZ = QUIZZES.standard;

export function gradeQuiz(answers: number[], set: QuizSet = 'standard'): { score: number; wrong: string[] } {
  const questions = QUIZZES[set];
  const wrong = questions.filter((q, i) => answers[i] !== q.correct).map((q) => q.id);
  const score = Math.round(((questions.length - wrong.length) / questions.length) * 100);
  return { score, wrong };
}

export function isTrainingModule(value: string): value is TrainingModule {
  return (TRAINING_MODULES as readonly string[]).includes(value);
}
