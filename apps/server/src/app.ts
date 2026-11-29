import express from 'express';
import helmet from 'helmet';
import { config } from './config';
import { errorHandler, HttpError } from './lib/http';
import { cookieParser, originCheck } from './auth/middleware';
import { authRouter } from './routes/auth';
import { meRouter } from './routes/me';
import { chatsRouter } from './routes/chats';
import { volunteerRouter } from './routes/volunteer';
import { metaRouter } from './routes/meta';
import { adminRouter } from './routes/admin';
import { refuseBannedIp } from './moderation/ip-bans';

export function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxyHops);
  app.disable('x-powered-by');

  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser);
  app.use(originCheck);
  // No request logging: we never write IP addresses or request details to disk.

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  // A banned IP can't start, restore or use an identity (the admin area stays reachable).
  app.use(['/api/auth', '/api/me', '/api/chats', '/api/volunteer'], refuseBannedIp);
  app.use('/api/meta', metaRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/me', meRouter);
  app.use('/api/chats', chatsRouter);
  app.use('/api/volunteer', volunteerRouter);
  app.use('/api/admin', adminRouter);

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'not_found')));
  app.use(errorHandler);
  return app;
}
