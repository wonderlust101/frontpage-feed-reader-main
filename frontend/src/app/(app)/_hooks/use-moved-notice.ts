// After the redirect from a list that's gone (?moved=category|feed), a toast says why the article opened in its feed;
// then ?moved leaves the address, so a refresh or a shared link doesn't say it again.

import { useEffect } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';

// Old slugs aren't kept, so a category can't tell renamed from deleted; an unfollowed feed's article can't be read at all.
const LEADS = { category: 'Category renamed or deleted.', feed: 'Feed renamed.' } as const;

export function useMovedNotice(): void {
    const feedback = useFeedbackActions();

    useEffect(() => {
        // Read here, not from a prop: Strict Mode's second run finds ?moved already gone.
        const url = new URL(window.location.href);
        const moved = url.searchParams.get('moved');

        if (moved !== 'category' && moved !== 'feed')
            return;

        url.searchParams.delete('moved');
        window.history.replaceState(null, '', url);
        feedback.show({ tone: 'done', icon: 'info', lead: LEADS[moved], message: 'The article opened in its feed.' });
    }, [feedback]);
}
