import winston from 'winston';
import { env } from '../config';

const { combine, timestamp, errors, json, colorize, simple } = winston.format;

const devFormat = combine(colorize(), timestamp(), simple());
const prodFormat = combine(timestamp(), errors({ stack: true }), json());

export const logger = winston.createLogger({
  level: env.LOG_LEVEL,
  format: env.NODE_ENV === 'production' ? prodFormat : devFormat,
  defaultMeta: { service: 'api-gateway' },
  transports: [new winston.transports.Console()],
  exitOnError: false,
});

export const requestLogger = (requestId: string) =>
  logger.child({ requestId });
