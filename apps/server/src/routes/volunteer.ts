import { Router } from 'express';
import { z } from 'zod';
import { parse } from '../lib/http';
import { requireActiveUser, requireUser } from '../auth/middleware';
import {
  completeModule,
  getApplicationState,
  getVolunteerState,
  setDailyCap,
  startApplication,
  submitQuiz,
} from '../volunteers/service';
import { QUIZ } from '../volunteers/training';

export const volunteerRouter = Router();
volunteerRouter.use(requireUser);

volunteerRouter.get('/', async (req, res) => {
  const [application, volunteer] = await Promise.all([getApplicationState(req.user!.id), getVolunteerState(req.user!.id)]);
  res.json({ application, volunteer });
});

volunteerRouter.post('/apply', requireActiveUser, async (req, res) => {
  await startApplication(req.user!);
  res.status(201).json({ application: await getApplicationState(req.user!.id) });
});

volunteerRouter.post('/modules/:moduleId/complete', async (req, res) => {
  await completeModule(req.user!.id, String(req.params.moduleId));
  res.json({ application: await getApplicationState(req.user!.id) });
});

volunteerRouter.post('/quiz', async (req, res) => {
  const { answers } = parse(z.object({ answers: z.array(z.number().int().min(0).max(9)).length(QUIZ.length) }), req.body);
  const result = await submitQuiz(req.user!.id, answers);
  res.json({ ...result, application: await getApplicationState(req.user!.id) });
});

volunteerRouter.put('/settings', async (req, res) => {
  const { dailyCapMinutes } = parse(z.object({ dailyCapMinutes: z.number().int().min(15).max(1440) }), req.body);
  res.json({ volunteer: await setDailyCap(req.user!.id, dailyCapMinutes) });
});
