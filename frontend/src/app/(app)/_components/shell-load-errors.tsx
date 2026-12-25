'use client';

// Lists that didn't load, in the sidebar and the search. When the articles are gone too, the page's own card has the words
// and the one Try Again, so the sidebar only shows what is missing.

import { lostWords, SearchLoadError } from '@/components/app-shell/search/search-load-error';
import type { SearchNotice } from '@/components/app-shell/search/search-palette';
import { FailedMenuRows } from '@/components/feedback/failed-rows';
import { useTryAgain } from '@/components/feedback/hooks/use-try-again';
import { MenuLoadError } from '@/components/feedback/menu-load-error';
import { useArticlesFailed } from '../_hooks/use-articles-failed';
import { focusHeadingIfLost } from '../_lib/focus-page-heading';
import type { ReaderLibrary } from '../_hooks/use-reader-library';

export function CategoriesLoadError({ library }: { library: ReaderLibrary }) {
    const retry = useTryAgain(true);
    const areFeedsMissing = library.subscriptions.state.status === 'error';
    const isEverything = useArticlesFailed() && areFeedsMissing;

    if (isEverything)
        return (
            <div className="mt-3 border-t border-edge px-3 pt-3">
                <p className="text-ui text-ink-2">Categories didn&rsquo;t load.</p>
                <FailedMenuRows className="mt-2" />
            </div>
        );

    // Feeds sit under categories, so with both gone one Try Again asks for both.
    return (
        <MenuLoadError
            what="Your Categories"
            retry={retry.state}
            onTryAgain={() => retry.run(() => reload(library, { categories: true, feeds: areFeedsMissing }).finally(focusHeadingIfLost))}
        >
            <FailedMenuRows isTrying={retry.state.isBusy} className="mt-3.5" />
        </MenuLoadError>
    );
}

export function FeedsLoadError({ library }: { library: ReaderLibrary }) {
    const retry = useTryAgain(true);

    return <MenuLoadError what="Your Feeds" retry={retry.state} onTryAgain={() => retry.run(() => library.subscriptions.reload().finally(focusHeadingIfLost))} />;
}

// What of the reader's own the search couldn't look through; nothing when it has it all.
export function notSearched(library: ReaderLibrary): SearchNotice | undefined {
    const missing = { categories: library.categories.state.status === 'error', feeds: library.subscriptions.state.status === 'error' };

    if (!missing.categories && !missing.feeds)
        return undefined;

    return { lost: lostWords(missing, 'or'), bar: <SearchLoadError missing={missing} onTryAgain={() => reload(library, missing)} /> };
}

function reload(library: ReaderLibrary, missing: { categories: boolean; feeds: boolean }): Promise<unknown> {
    return Promise.all([missing.categories && library.categories.reload(), missing.feeds && library.subscriptions.reload()]);
}
