import { Router } from 'express';
import { config } from '../config';
import { QUIZ, TRAINING_MODULES } from '../volunteers/training';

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
      maxDailyCapMinutes: config.volunteers.maxDailyCapMinutes,
      minRatings: config.volunteers.minRatings,
      minAverageRating: config.volunteers.minAverageRating,
    },
    training: {
      modules: TRAINING_MODULES,
      quiz: QUIZ.map((q) => ({ id: q.id, module: q.module, options: q.options })),
    },
    captchaEnabled: Boolean(config.turnstileSecret),
  });
});
