// useSidebarRename: the screen redraws when a rename starts or ends, never while the reader types in its field.

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { ReaderSession } from '../../../../src/app/user/_components/reader-session';
import { ReaderNavStoreProvider } from '../../../../src/app/user/_lib/reader-nav-store';
import { sidebarLookups } from '../../../../src/app/user/_lib/sidebar-rows';
import { SidebarStoreProvider, useSidebarStore } from '../../../../src/app/user/_lib/sidebar-store';
import { useReaderLibrary } from '../../../../src/app/user/_hooks/use-reader-library';
import { useSidebarRename } from '../../../../src/app/user/_hooks/use-sidebar-rename';
import { FeedbackProvider } from '../../../../src/components/feedback/feedback-store';
import { readerCategoryHref } from '../../../../src/lib/routes';
import { CATEGORY_LIST, recordingFocus, SUBSCRIPTION_LIST, PREFERENCES } from '../../../helpers/reader';

withDom();

function Session({ children }: { children: ReactNode }) {
    return (
        <ReaderSession lists={{ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES }}>
            <FeedbackProvider>
                <SidebarStoreProvider init={{ sort: 'yours', pathname: '/user', openCategory: null }}>
                    <ReaderNavStoreProvider>{children}</ReaderNavStoreProvider>
                </SidebarStoreProvider>
            </FeedbackProvider>
        </ReaderSession>
    );
}

describe('useSidebarRename', () => {
    test('typing in the field never redraws the screen; starting and ending a rename does, once each', () => {
        let renders = 0;
        const { focus } = recordingFocus();
        const { result } = renderHook(
            () => {
                renders += 1;

                const library = useReaderLibrary(focus).library;
                const lookups = sidebarLookups(library.categories.state.categories, library.subscriptions.state.subscriptions);

                return { rename: useSidebarRename({ library, lookups, showSaved: () => {} }), sidebar: useSidebarStore() };
            },
            { wrapper: Session },
        );
        const { actions } = result.current.sidebar.getState();
        const before = renders;

        act(() => actions.startRename(readerCategoryHref('design'), 'categories', 'Design'));
        expect(renders - before).toBe(1);

        const started = renders;

        act(() => actions.setRenameDraft('D'));
        act(() => actions.setRenameDraft('De'));
        act(() => actions.setRenameDraft('Des'));
        expect(renders - started).toBe(0);

        act(() => actions.endRename());
        expect(renders - started).toBe(1);
    });
});
