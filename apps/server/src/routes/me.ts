import { Router } from 'express';
import { z } from 'zod';
import { SUPPORT_STYLES, TOPICS } from '@safespace/shared';
import { parse, uuidParam } from '../lib/http';
import { USER_COOKIE, clearCookie } from '../lib/cookies';
import { requireUser } from '../auth/middleware';
import { deleteAccount, getMe, issueAccessKey, rerollIdentity, updateProfile } from '../users/service';
import { markNoticeSeen } from '../users/notices';

const profileSchema = z.object({
  canHelp: z.array(z.enum(TOPICS)).max(20),
  needsHelp: z.array(z.enum(TOPICS)).max(20),
  style: z.enum(SUPPORT_STYLES),
});

export const meRouter = Router();
meRouter.use(requireUser);

meRouter.get('/', async (req, res) => {
  res.json(await getMe(req.user!));
});

meRouter.put('/profile', async (req, res) => {
  await updateProfile(req.user!.id, parse(profileSchema, req.body));
  res.json(await getMe(req.user!));
});

meRouter.post('/reroll', async (req, res) => {
  await rerollIdentity(req.user!.id);
  res.json(await getMe(req.user!));
});

meRouter.post('/notices/:id/seen', async (req, res) => {
  await markNoticeSeen(req.user!.id, parse(uuidParam, req.params.id));
  res.json({ ok: true });
});

// Shown once; replaces any previous key.
meRouter.post('/access-key', async (req, res) => {
  res.json({ accessKey: await issueAccessKey(req.user!.id) });
});

meRouter.post('/delete', async (req, res) => {
  await deleteAccount(req.user!.id);
  clearCookie(res, USER_COOKIE);
  res.json({ ok: true });
});
