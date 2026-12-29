// ReaderTextControls: Aa, the Text popup and ⋯ at the end of the reader's active bar (FR-17, FR-19, FR-22), and the
// placeholder that keeps their room where they aren't.

import '../../../helpers/popover';
import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import type { ItemSummary } from '@frontpage/shared';
import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { useState, type ReactNode } from 'react';
import { ReaderControlsPlaceholder, ReaderTextControls } from '../../../../src/app/(app)/_components/reader-text-controls';
import { ReadActionsContext } from '../../../../src/app/(app)/_lib/shared-library';
import { FeedbackProvider } from '../../../../src/components/feedback/feedback-store';
import { useReadingSettings } from '../../../../src/features/preferences/hooks/use-reading-settings';
import { stubReadActions } from '../../../helpers/read-actions';
import { resetReadingSettings } from '../../../helpers/reading-settings';

withDom();

const ITEM: ItemSummary = {
    id: 'a1',
    shortId: 'a1',
    feed: { id: 'f1', title: 'The Verge', slug: 'f1', iconUrl: null, categoryId: null, health: 'active', language: null },
    title: 'Article 1',
    url: 'https://example.test/1',
    author: null,
    summary: '',
    imageUrl: null,
    publishedAt: '2026-12-04T15:15:00Z',
    sortAt: '2026-12-04T15:15:00Z',
    firstSeenAt: '2026-12-04T15:15:00Z',
    hasFullContent: false,
    isLinkOnly: false,
    discussionUrl: null,
    isRead: false,
};

// The page's side: it owns whether the tuner is open, as useReaderBars does.
function Controls({ children }: { children?: ReactNode }) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <FeedbackProvider>
            <ReadActionsContext value={stubReadActions().actions}>
                <ReaderTextControls item={ITEM} onToggleRead={() => {}} isTunerOpen={isOpen} onTunerOpenChange={setIsOpen}>
                    {children}
                </ReaderTextControls>
            </ReadActionsContext>
        </FeedbackProvider>
    );
}

function renderControls() {
    return render(
        <Controls>
            <a href="/settings/reading">All Reading Settings ›</a>
        </Controls>,
    );
}

function aa() {
    return screen.getByRole('button', { name: /^Aa Text/ });
}

afterEach(() => {
    resetReadingSettings();
    delete document.documentElement.dataset.tuner;
});

describe('ReaderTextControls', () => {
    test('Aa is named "Aa Text 100%" with aria-expanded false and aria-haspopup dialog', () => {
        renderControls();

        expect(aa().textContent).toBe('Aa Text 100%');
        expect(aa().getAttribute('aria-expanded')).toBe('false');
        expect(aa().getAttribute('aria-haspopup')).toBe('dialog');
    });

    test("Aa's name follows the saved size", () => {
        const { result, unmount } = renderHook(useReadingSettings);

        act(() => result.current.set('size', '150'));
        unmount();
        renderControls();

        expect(aa().textContent).toBe('Aa Text 150%');
    });

    test('the tuner sits between Aa and More in the DOM', () => {
        renderControls();

        const tuner = screen.getByRole('dialog', { name: 'Text Settings', hidden: true });
        const more = screen.getByRole('button', { name: 'More actions for Article 1' });

        expect(aa().nextElementSibling === tuner).toBe(true);
        expect(Boolean(tuner.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
        expect(tuner.getAttribute('popover')).toBe('manual');
        expect(aa().getAttribute('popovertarget')).toBe(tuner.id);
    });

    test('opening marks Aa expanded and shows the popup with its link, its close button, and no Done or reset', () => {
        renderControls();
        act(() => aa().click());

        expect(aa().getAttribute('aria-expanded')).toBe('true');
        expect(screen.getByRole('link', { name: 'All Reading Settings ›' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Close Text Settings' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
        expect(screen.queryByRole('button', { name: /Reset/ })).toBeNull();
    });

    test('a guest page passes no link, so the popup has no foot', () => {
        render(<Controls />);
        act(() => aa().click());

        expect(screen.queryByRole('link', { name: /All Reading Settings/ })).toBeNull();
        expect(document.querySelector('.reader-tuner-foot')).toBeNull();
    });

    test('the placeholder is hidden from screen readers and the keyboard', () => {
        const { container } = render(<ReaderControlsPlaceholder />);
        const placeholder = container.firstElementChild!;

        expect(placeholder.getAttribute('aria-hidden')).toBe('true');
        expect(placeholder.hasAttribute('inert')).toBe(true);
        expect(placeholder.className).toContain('invisible');
        expect(screen.queryAllByRole('button')).toHaveLength(0);
        expect(container.querySelector('[popover], [popovertarget]')).toBeNull();
        // The same boxes as the real controls, so the bar keeps its room.
        expect(placeholder.querySelector('.reader-aa')?.textContent).toBe('Aa Text 100%');
    });
});
