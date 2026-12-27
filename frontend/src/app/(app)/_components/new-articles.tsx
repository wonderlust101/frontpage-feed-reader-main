// The new articles button on a reader's list, when there is something for it to show, and the same in Ctrl K: from deep in a
// list the button is many Tabs away.

import { useEffect, useEffectEvent } from 'react';
import { NewArticlesButton } from '@/features/items/components/new-articles-button';
import { newArticlesLabel } from '@/features/items/new-articles';
import { useNewArticles } from '../_hooks/use-new-articles';
import { useReaderNavStore } from '../_lib/reader-nav-store';
import type { ListTopProps } from './list-frame';

export function NewArticles({ scope, unreadOnly, titleRef }: ListTopProps) {
    const readerNav = useReaderNavStore();
    const { news, isBack, show, dismiss } = useNewArticles(scope, unreadOnly, titleRef);
    const label = news && newArticlesLabel(news);
    const run = useEffectEvent(show);

    useEffect(() => {
        if (label === null)
            return;

        const { setShowNews } = readerNav.getState();

        setShowNews({ label, icon: 'move-up', keywords: ['latest', 'refresh', 'update', 'reload', 'unread'], run: () => run() });

        return () => setShowNews(null);
    }, [label, readerNav]);

    return news && <NewArticlesButton news={news} isBack={isBack} onShow={show} onDismiss={dismiss} />;
}
