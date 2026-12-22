import { createLogger, type Logger } from '../lib/logger';
import { env } from './env';

/**
 * The server's logger, at `LOG_LEVEL`: one JSON line per event on stdout in production, readable text anywhere else.
 * Built when first imported, like `env`, so nothing can log before it exists.
 */
export const logger: Logger = createLogger({ level: env.LOG_LEVEL, isPretty: env.NODE_ENV !== 'production' });
