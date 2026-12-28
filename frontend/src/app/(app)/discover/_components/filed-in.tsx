'use client';

// Where a feed followed here just went, "In Science", for its card on Discover (discover.css puts it in the time's place). It
// stays out where it doesn't fit; the button says enough.

import { useState } from 'react';
import { useFollow, type FollowableFeed } from '../../_hooks/use-follow';
import { useFollows } from '../../_lib/follow-store';

interface FiledInProps {
    feed: FollowableFeed;
    // Until the answer names the category: a follow goes into the reader's one of the topic's name.
    topic: { name: string; color: string };
}

// Most cards say nothing, and a page has near a hundred: they ask the store alone, as Follow reads the reader's lists already.
export function FiledIn(props: FiledInProps) {
    const isAskedFor = useFollows((state) => props.feed.id in state.wishes || state.filedFeedIds.includes(props.feed.id));

    return isAskedFor && <FiledPlace {...props} />;
}

function FiledPlace({ feed, topic }: FiledInProps) {
    const { state, categoryName, categoryColor } = useFollow(feed);
    const [isOut, setOut] = useState(false);

    if (state !== 'followed-now')
        return null;

    function watchFit(text: HTMLSpanElement) {
        const measure = () => setOut(text.scrollWidth > text.clientWidth);
        const observer = new ResizeObserver(measure);

        observer.observe(text);
        measure();

        return () => observer.disconnect();
    }

    const name = categoryName ?? topic.name;

    return (
        // Another name is another width, so it is measured anew.
        <span key={name} ref={watchFit} data-out={isOut || undefined} className="discover-filed">
            <span aria-hidden="true" className="field-dot fill-edge size-2.5 flex-none rounded-full" style={{ background: categoryColor ?? topic.color }} />
            In {name}
        </span>
    );
}
