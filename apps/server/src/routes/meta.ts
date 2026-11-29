import { Router } from 'express';
import { config } from '../config';
import type { QuizSet } from '@safespace/shared';
import { QUIZZES, TRAINING_MODULES } from '../volunteers/training';
import { passPercentFor } from '../volunteers/service';

export const metaRouter = Router();

/** Public, non-secret settings the web app needs. (No answer key!) */
metaRouter.get('/', (_req, res) => {
  res.json({
    chat: {
      inactivityMinutes: Math.round(config.chat.inactivityMs / 60_000),
      warningMinutes: Math.round(config.chat.warningMs / 60_000),
      maxLength: config.chat.maxLength,
    },
    volunteers: {
      probationChats: config.volunteers.probationChats,
      quizPassPercent: config.volunteers.quizPassPercent,
      minRatings: config.volunteers.minRatings,
      minAverageRating: config.volunteers.minAverageRating,
      maxStrikes: config.volunteers.maxStrikes,
      strikeWaitDays: config.volunteers.strikeWaitDays,
    },
    training: {
      modules: TRAINING_MODULES,
      // Every quiz set, without the answers; an application says which one it takes.
      quizzes: Object.fromEntries(
        (Object.keys(QUIZZES) as QuizSet[]).map((set) => [
          set,
          { passPercent: passPercentFor(set), questions: QUIZZES[set].map((q) => ({ id: q.id, module: q.module, options: q.options })) },
        ]),
      ),
    },
    captchaEnabled: Boolean(config.turnstileSecret),
  });
});
