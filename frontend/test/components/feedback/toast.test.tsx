// Toast: a message cut for the eye (a long title) is heard whole: the shown text is hidden from screen readers and the
// whole one is read in its place. The feed glyph sits optically centred in the sticker, clear of its ring.

import { withDom } from '../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { Toast } from '../../../src/components/feedback/toast';

withDom();

describe('Toast', () => {
    test('with `spoken`, the shown message is hidden from screen readers and the whole one read instead', () => {
        render(
            <Toast tone="error" lead="Couldn't mark" spoken='"A very long title, whole" as read.' onDismiss={() => {}}>
                &quot;A very long…&quot; as read.
            </Toast>,
        );

        expect(screen.getByText('"A very long…" as read.').getAttribute('aria-hidden')).toBe('true');
        expect(screen.getByText('"A very long title, whole" as read.').className).toContain('sr-only');
    });

    test('without it, the message is read as shown', () => {
        render(
            <Toast tone="done" lead="Saved." onDismiss={() => {}}>
                Container queries in practice.
            </Toast>,
        );

        expect(screen.getByText(/Container queries in practice\./).getAttribute('aria-hidden')).toBeNull();
        expect(document.querySelector('.sr-only:not(:empty)')?.textContent ?? '').not.toContain('Container queries');
    });

    // The feed glyph grows from its bottom-left corner: at 14px and box-centred it looked low-left and crowded the ring.
    test('the feed glyph is smaller and nudged up and right; other glyphs keep their size', () => {
        const { container, unmount } = render(<Toast tone="done" icon="feed" lead="Feed renamed." onDismiss={() => {}}>The article opened in its feed.</Toast>);
        const feedGlyph = container.querySelector('.toast svg')?.getAttribute('class') ?? '';

        expect(feedGlyph).toContain('size-3!');
        expect(feedGlyph).toContain('translate-x-[0.75px]');
        expect(feedGlyph).toContain('-translate-y-[0.75px]');
        unmount();

        render(<Toast tone="done" lead="Deleted." onDismiss={() => {}}>Design.</Toast>);

        expect(document.querySelector('.toast svg')?.getAttribute('class')).toContain('size-3.5');
    });
});
