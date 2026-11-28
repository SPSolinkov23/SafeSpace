import { Router } from 'express';
import { z } from 'zod';
import { REPORT_NOTE_MAX, REPORT_REASONS } from '@safespace/shared';
import { HttpError, parse, uuidParam } from '../lib/http';
import { limitByIp } from '../lib/rate-limit';
import { requireUser } from '../auth/middleware';
import { blockPartner, getChatState, leaveChat, rateChat } from '../chat/service';
import { reportChat } from '../moderation/service';
import { applyVolunteerRating } from '../volunteers/service';

const reportSchema = z.object({
  reason: z.enum(REPORT_REASONS),
  note: z.string().max(REPORT_NOTE_MAX).optional(),
  block: z.boolean().optional(),
});

const rateSchema = z.object({ score: z.number().int().min(1).max(5), helped: z.boolean() });

export const chatsRouter = Router();
chatsRouter.use(requireUser);

chatsRouter.get('/:id', async (req, res) => {
  const state = await getChatState(parse(uuidParam, req.params.id), req.user!.id);
  if (!state) throw new HttpError(404, 'chat_expired');
  res.json(state);
});

chatsRouter.post('/:id/leave', async (req, res) => {
  await leaveChat(parse(uuidParam, req.params.id), req.user!.id);
  res.json({ ok: true });
});

chatsRouter.post('/:id/block', async (req, res) => {
  await blockPartner(parse(uuidParam, req.params.id), req.user!.id);
  res.json({ ok: true });
});

// Reports work during the chat and from the post-chat screen, as long as the chat exists.
chatsRouter.post('/:id/report', limitByIp('report', 20, 3600), async (req, res) => {
  await reportChat(parse(uuidParam, req.params.id), req.user!.id, parse(reportSchema, req.body));
  res.json({ ok: true });
});

chatsRouter.post('/:id/rate', async (req, res) => {
  const body = parse(rateSchema, req.body);
  const volunteerId = await rateChat(parse(uuidParam, req.params.id), req.user!.id, body.score, body.helped);
  // A rating of someone acting as the volunteer also counts towards their volunteer rating.
  // Only the rater's latest rating of this volunteer counts (one vote per person).
  if (volunteerId) await applyVolunteerRating(volunteerId, req.user!.id, body.score);
  res.json({ ok: true });
});
