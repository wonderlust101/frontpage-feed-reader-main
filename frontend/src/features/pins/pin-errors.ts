// What the reader sees when a pin request fails.

import { MAX_PINS } from '@frontpage/shared';
import type { RequestFailure } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';

const MESSAGES: Partial<Record<string, string>> = {
    pin_limit_reached: `Pinned is full at ${MAX_PINS}. Unpin one to make room.`,
    category_not_found: 'Looks like that category was deleted in another tab.',
    subscription_not_found: 'Looks like a feed was removed in another tab.',
    pins_changed: 'Your pins changed in another tab. We’ve reloaded them, so try again.',
};

export function pinErrorMessage(failure: RequestFailure): string {
    return failureMessage(failure, MESSAGES);
}
