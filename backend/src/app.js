import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { apiLimiter, errorHandler, notFound, sanitize } from './middleware/index.js';
import api from './routes/index.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (env.trustProxy) app.set('trust proxy', env.trustProxy);
  app.use(helmet());
  app.use(cors({ origin: env.frontendUrls, credentials: true, exposedHeaders: ['Content-Disposition'] }));
  app.use(express.json({ limit: '500kb' }));
  app.use(cookieParser());
  app.use('/api', apiLimiter, sanitize);
  app.use('/api/v1', api);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
