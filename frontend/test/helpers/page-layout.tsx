// Renders the reader's library the way the shell does, for setPageLayout's tests: the fixtures plus a Photos category,
// with presses, the toast and what was said read from the feedback store, and a list on screen to anchor. Call withDom() first.

import type { CategoryListResponse, PageLayout } from '@frontpage/shared';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { spyOn, type Mock } from 'bun:test';
import type { ReactNode } from 'react';
import { ReaderSession } from '../../src/app/(app)/_components/reader-session';
import { useReaderLibrary } from '../../src/app/(app)/_hooks/use-reader-library';
import { ReaderNavStoreProvider, useReaderNavStore } from '../../src/app/(app)/_lib/reader-nav-store';
import { StartLayoutContext } from '../../src/app/(app)/_lib/resolve-layout';
import { FeedbackProvider, useFeedbackStore } from '../../src/components/feedback/feedback-store';
import type { ItemScope } from '../../src/features/items/items-query';
import { CATEGORIES_KEY } from '../../src/lib/query/keys';
import { CATEGORY_LIST, recordingFocus, SUBSCRIPTION_LIST } from './reader';

// `startsWith`: a new reader who has picked nothing, on a device whose front page starts with it.
interface Layouts { photos?: PageLayout | null; allItems?: PageLayout; uncategorized?: PageLayout | null; startsWith?: PageLayout }

// The fixtures plus a Photos category, with the layouts a test starts from.
export function render({ photos = null, allItems = 'list', uncategorized = null, startsWith }: Layouts = {}) {
    const categories: CategoryListResponse = {
        ...CATEGORY_LIST,
        categories: [...CATEGORY_LIST.categories, { id: 'photos', slug: 'photos', name: 'Photos', color: null, position: 2, pinPosition: null, layout: photos, unread: 0 }],
    };

    const preferences = { preferences: { layout: allItems, uncategorizedLayout: uncategorized, isLayoutPicked: !startsWith, seen: [] } };

    function Session({ children }: { children: ReactNode }) {
        return (
            <ReaderSession lists={{ categories, subscriptions: SUBSCRIPTION_LIST, preferences }}>
                <StartLayoutContext value={startsWith ?? 'list'}>
                    <FeedbackProvider>
                        <ReaderNavStoreProvider>{children}</ReaderNavStoreProvider>
                    </FeedbackProvider>
                </StartLayoutContext>
            </ReaderSession>
        );
    }

    const { focus } = recordingFocus();

    return renderHook(
        () => ({ library: useReaderLibrary(focus).library, client: useQueryClient(), feedback: useFeedbackStore(), nav: useReaderNavStore() }),
        { wrapper: Session },
    );
}

export type Rendered = ReturnType<typeof render>['result'];

export function categoryLayout(client: QueryClient, id: string) {
    return client.getQueryData<CategoryListResponse>(CATEGORIES_KEY)?.categories.find((category) => category.id === id)?.layout;
}

export function toast(result: Rendered) {
    return result.current.feedback.getState().queue.shown;
}

export async function press(result: Rendered, scope: ItemScope, layout: PageLayout | null, refocus?: () => void): Promise<boolean> {
    let saved = false;

    await act(async () => {
        saved = await result.current.library.setPageLayout(scope, layout, refocus);
        // The query cache tells the write's observers on the next tick; inside act, so React hears it here.
        await new Promise((resolve) => setTimeout(resolve, 0));
    });

    return saved;
}

export function said(result: Rendered) {
    return result.current.feedback.getState().said.message;
}

// The page at `path`, with one row of its list in full view below its stuck date heading; the test restores the spy.
export function showList(path: string): Mock<Element['getBoundingClientRect']> {
    history.replaceState(null, '', path);
    document.body.innerHTML = '<div data-layout="list"><section><h2>Today</h2><ul><li><article><h3><a href="/category/photos/a1">A</a></h3></article></li></ul></section></div>';

    return spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
        const [top, height] = this.tagName === 'H2' ? [64, 56] : this.tagName === 'ARTICLE' ? [130, 100] : [0, 0];

        return { top, bottom: top + height, height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) };
    });
}

// Each anchor taken while the press runs, with Photos' and Design's own layouts at that moment.
export function recordAnchors(result: Rendered) {
    const taken: { anchor: unknown; photos: PageLayout | null | undefined; design: PageLayout | null | undefined }[] = [];
    const unsubscribe = result.current.nav.subscribe(({ layoutAnchor }, before) => {
        if (layoutAnchor && layoutAnchor !== before.layoutAnchor)
            taken.push({ anchor: layoutAnchor, photos: categoryLayout(result.current.client, 'photos'), design: categoryLayout(result.current.client, 'design') });
    });

    return { taken, unsubscribe };
}

export async function nextFrame() {
    await act(async () => {
        await new Promise(requestAnimationFrame);
        await new Promise((resolve) => setTimeout(resolve, 5));
    });
}
