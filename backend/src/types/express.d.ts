import type { RateLimitInfo } from 'express-rate-limit';
import type { AuthSession } from '../modules/auth/auth.types';

declare global {
    namespace Express {
        interface Locals {
            /** The signed-in reader's session, set by requireAuth. */
            auth?: AuthSession;
        }

        interface Request {
            /** The reader's count and reset time, set by express-rate-limit. */
            rateLimit?: RateLimitInfo;
        }
    }
}

export {};
