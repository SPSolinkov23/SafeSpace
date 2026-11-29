import { Router } from 'express';
import { z } from 'zod';
import { parse } from '../lib/http';
import { requireActiveUser, requireUser } from '../auth/middleware';
import {
  completeModule,
  getApplicationState,
  getVolunteerState,
  startApplication,
  submitQuiz,
} from '../volunteers/service';
import { QUIZZES } from '../volunteers/training';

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
  const { answers } = parse(z.object({ answers: z.array(z.number().int().min(0).max(9)).min(1).max(Math.max(...Object.values(QUIZZES).map((q) => q.length))) }), req.body);
  const result = await submitQuiz(req.user!.id, answers);
  res.json({ ...result, application: await getApplicationState(req.user!.id) });
});
