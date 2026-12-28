// The add-feed dialog's steps, and what leads from one to the next: the form, with its answer to the last try, then the
// new feed's card.

import type { SubscriptionDetail } from '@frontpage/shared';
import type { AddFeedStatus } from '@/features/subscriptions/components/add-feed-form';
import { alreadyFollowedSentence, problemSentence } from '@/features/subscriptions/components/subscribe-problem';
import type { SubscribeOutcome } from '@/features/subscriptions/hooks/use-reader-subscriptions';
import type { RequestFailure } from '@/lib/api/browser';

export interface FollowedFeed { feedId: string; slug: string; title: string; categoryId: string | null }

interface FiledIn { name: string; color: string }

// What the form says about the last try, under the field it is about. `lead`: a category made for the feed, which stays.
export type FormAnswer =
    | { kind: 'no-address' }
    // The new category's name can't be used.
    | { kind: 'name'; message: string }
    // The reader follows it: the main button opens `feed` (null when their list doesn't have it).
    | { kind: 'already'; feed: FollowedFeed | null; category: FiledIn; lead: string }
    | { kind: 'refused'; failure: RequestFailure; address: string; lead: string };

interface FormStep { kind: 'form'; status: AddFeedStatus; answer: FormAnswer | null }

export type Step =
    | FormStep
    // `replaces`: the broken feed's title, when this feed replaces it.
    | { kind: 'added'; subscription: SubscriptionDetail; foundOn: string | null; undoProblem: string | null; replaces: string | null };

interface Asked {
    address: string;
    lead: string;
    feeds: (FollowedFeed & { id: string })[];
    categoryOf: (categoryId: string | null) => FiledIn;
}

export const EMPTY_FORM: FormStep = { kind: 'form', status: 'idle', answer: null };

export const NO_ADDRESS = 'Paste a site’s or feed’s address first.';

// The last answer about the address stays until the next one is in, or the site turns out slow.
export function searchingStep(now: Step): Step {
    return { kind: 'form', status: 'searching', answer: now.kind === 'form' && now.answer?.kind !== 'name' ? now.answer : null };
}

export function slowStep(now: Step): Step {
    return now.kind === 'form' && now.status === 'searching' ? { ...EMPTY_FORM, status: 'slow' } : now;
}

export function answerTo(outcome: Extract<SubscribeOutcome, { kind: 'already' | 'failed' }>, { address, lead, feeds, categoryOf }: Asked): FormAnswer {
    if (outcome.kind === 'failed')
        return { kind: 'refused', failure: outcome.failure, address, lead };

    const followed = feeds.find((feed) => feed.id === outcome.subscriptionId);
    const feed = followed ? { feedId: followed.feedId, slug: followed.slug, title: followed.title, categoryId: followed.categoryId } : null;

    return { kind: 'already', feed, category: categoryOf(feed?.categoryId ?? null), lead };
}

// A changed address is a new question: the last answer goes, and the main button adds again.
export function withoutAddressAnswer(now: Step): Step {
    return now.kind === 'form' && now.answer && now.answer.kind !== 'name' ? EMPTY_FORM : now;
}

export function withoutNameAnswer(now: Step): Step {
    return now.kind === 'form' && now.answer?.kind === 'name' ? { ...now, answer: null } : now;
}

// An answer as a screen reader hears it.
export function answerSentence(answer: FormAnswer): string {
    switch (answer.kind) {
        case 'no-address':
            return NO_ADDRESS;
        case 'name':
            return answer.message;
        case 'already':
            return `${answer.lead}${alreadyFollowedSentence(answer.category.name)}`;
        case 'refused':
            return `${answer.lead}${problemSentence(answer.failure, answer.address)}`;
    }
}
