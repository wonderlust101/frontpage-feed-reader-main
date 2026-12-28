'use client';

// The new articles button over a day's line, in a box that stands for the page: on a phone it keeps to the box's foot.

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DateHeading } from '@/features/items/components/date-heading';
import { NewArticlesButton } from '@/features/items/components/new-articles-button';

export function NewArticlesDemo() {
    const [count, setCount] = useState(5);

    return (
        <div className="flex flex-col items-start gap-6">
            <Button variant="secondary" onClick={() => setCount(count + 2)}>2 More Arrive</Button>
            {/* A transform, so a fixed button inside stays inside; with contain, Safari misses taps on it. No header to stay under here. */}
            <div className="h-44 w-full overflow-hidden rounded-stage border border-edge bg-workspace px-4 pt-6 transform-gpu [--shell-header-h:0px]">
                <div>
                    {count > 0 && <NewArticlesButton news={{ count, hasMore: false }} onShow={() => setCount(0)} onDismiss={() => setCount(0)} />}
                    <DateHeading group={{ label: 'Today', range: 'Sunday, Dec 27' }} stripe="var(--color-field-sky)" unread={12} spokenCount="12 unread" />
                </div>
            </div>
        </div>
    );
}
