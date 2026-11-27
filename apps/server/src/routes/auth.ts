import { Router } from 'express';
import { z } from 'zod';
import { AGE_BRACKETS } from '@liberhack/shared';
import { HttpError, parse } from '../lib/http';
import { verifyCaptcha } from '../lib/captcha';
import { limitByIp } from '../lib/rate-limit';
import { USER_COOKIE, clearCookie, setUserCookie } from '../lib/cookies';
import { destroyUserSession } from '../auth/sessions';
import { restoreWithAccessKey, startAnonymous } from '../users/service';

const startSchema = z.object({
  ageBracket: z.enum(AGE_BRACKETS),
  acceptTerms: z.literal(true),
  captchaToken: z.string().max(4096).optional().nullable(),
});

const restoreSchema = z.object({ accessKey: z.string().trim().min(8).max(64) });

export const authRouter = Router();

// No accounts: a new anonymous identity per start. Captcha + 10 per hour per (hashed) IP.
authRouter.post('/start', limitByIp('start', 10, 3600), async (req, res) => {
  const body = parse(startSchema, req.body);
  if (!(await verifyCaptcha(body.captchaToken))) throw new HttpError(400, 'captcha_failed');
  const result = await startAnonymous(body.ageBracket);
  setUserCookie(res, result.token);
  res.status(201).json({ ok: true });
});

// Bring an identity back on this device with its access key.
authRouter.post('/restore', limitByIp('restore', 10, 900), async (req, res) => {
  const { accessKey } = parse(restoreSchema, req.body);
  const result = await restoreWithAccessKey(accessKey);
  setUserCookie(res, result.token);
  res.json({ ok: true });
});

authRouter.post('/logout', async (req, res) => {
  await destroyUserSession(req.cookies?.[USER_COOKIE]);
  clearCookie(res, USER_COOKIE);
  res.json({ ok: true });
});
