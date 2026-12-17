'use client';

// The shipped added-feed card as a picture: it sits inside an inert example, so its buttons can never be pressed and
// its handlers do nothing.

import { AddedCard } from '@/features/subscriptions/components/added-card';

function nothing() {}

export function AddedCardPicture() {
    return (
        <AddedCard
            titleId="landing-added-title"
            feedId="Slow Kitchen"
            title="Slow Kitchen"
            description={null}
            category={{ name: 'Cooking', color: 'var(--color-field-tangerine)' }}
            details="48 articles · latest today"
            onStartReading={nothing}
            onAddAnother={nothing}
            onUndo={nothing}
            onDone={nothing}
        />
    );
}
