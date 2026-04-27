import 'express-async-errors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config';
import { logger } from './utils/logger';
import { closeRedis, getRedisClient } from './utils/redis';
import { router } from './router/routes';
import {
  requestIdMiddleware,
  dynamicCors,
  timingMiddleware,
  errorHandler,
  notFoundHandler,
} from './middleware/common';

const app = express();

// ── Security headers ──────────────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: false, // Gateway, not a browser app
}));

// ── Request middleware ────────────────────────────────────────────────────────
app.use(requestIdMiddleware);
app.use(timingMiddleware);
app.use(dynamicCors);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan('combined', {
  stream: { write: (msg) => logger.info(msg.trim()) },
  skip: (req) => req.path === '/health',
}));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/', router);

// ── Error handling ────────────────────────────────────────────────────────────
app.use(notFoundHandler);
app.use(errorHandler);

// ── Bootstrap ─────────────────────────────────────────────────────────────────
async function start(): Promise<void> {
  // Warm up Redis connection
  await getRedisClient().ping();

  const server = app.listen(env.PORT, env.HOST, () => {
    logger.info('API Gateway started', {
      host:    env.HOST,
      port:    env.PORT,
      env:     env.NODE_ENV,
      cacheMs: env.AUTH_CACHE_TTL_MS,
    });
  });

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    logger.info(`${signal} received — shutting down`);
    server.close(async () => {
      await closeRedis();
      logger.info('Shutdown complete');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT',  () => shutdown('SIGINT'));
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', { error: err.message, stack: err.stack });
    process.exit(1);
  });
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled rejection', { reason });
    process.exit(1);
  });
}

start().catch((err) => {
  console.error('Failed to start gateway:', err);
  process.exit(1);
});

export default app;
