/**
 * Trained Volunteer course. The texts (pages, questions, options) live in the
 * web app's translation files under `training.*`; only the structure and the
 * answer key live here, on the server, so the key never reaches the browser.
 *
 * If you change a question, update `training.quiz.<id>` in every
 * apps/web/messages/*.json AND the `correct` index below.
 */
export const TRAINING_MODULES = ['listening', 'boundaries', 'crisis', 'privacy', 'platform'] as const;
export type TrainingModule = (typeof TRAINING_MODULES)[number];

export interface QuizQuestion {
  id: string;
  module: TrainingModule;
  options: number;
  /** Index (0-based) of the correct option. */
  correct: number;
}

export const QUIZ: QuizQuestion[] = [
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
];

export function gradeQuiz(answers: number[]): { score: number; wrong: string[] } {
  const wrong = QUIZ.filter((q, i) => answers[i] !== q.correct).map((q) => q.id);
  const score = Math.round(((QUIZ.length - wrong.length) / QUIZ.length) * 100);
  return { score, wrong };
}

export function isTrainingModule(value: string): value is TrainingModule {
  return (TRAINING_MODULES as readonly string[]).includes(value);
}
