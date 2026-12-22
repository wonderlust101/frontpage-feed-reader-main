import type { RateLimitInfo } from 'express-rate-limit';
import type { AuthSession } from '../modules/auth/auth.types';

declare global {
    namespace Express {
        interface Locals {
            /** The signed-in reader's session, set by requireAuth. */
            auth?: AuthSession;
            /** This request's id, set by requestLogger and sent back as X-Request-Id. */
            requestId?: string;
        }

        interface Request {
            /** The reader's count and reset time, set by express-rate-limit. */
            rateLimit?: RateLimitInfo;
        }
    }
}

export {};
