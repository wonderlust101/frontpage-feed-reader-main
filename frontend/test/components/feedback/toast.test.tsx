// Toast: a message cut for the eye (a long title) is heard whole: the shown text is hidden from screen readers and the
// whole one is read in its place. The feed glyph sits optically centred in the sticker, clear of its ring.

import { withDom } from '../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { Toast } from '../../../src/components/feedback/toast';
import type { IconName } from '../../../src/components/ui/icon';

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

    // Icon adds its own size-4, which comes later in the built CSS than size-3.5, so without the important flag every
    // sticker glyph drew at 16px in the sticker's 20px inside.
    const glyph = (icon: IconName) => {
        const { container, unmount } = render(<Toast tone="done" icon={icon} lead="Done." onDismiss={() => {}}>Message.</Toast>);
        const classes = container.querySelector('.toast svg')?.getAttribute('class') ?? '';

        unmount();

        return classes;
    };

    test.each(['undo', 'mark-read', 'categories', 'sign-out', 'mark-all-read'] as const)('the %s glyph is 14px, over the icon size', (icon) => {
        expect(glyph(icon)).toContain('size-3.5!');
    });

    // Measured in the sticker: their ink sits off its centre, so each moves back by its offset, to the nearest half pixel.
    test('glyphs whose ink sits off-centre are nudged back; centred ones are not', () => {
        expect(glyph('categories')).toContain('translate-x-[0.5px] translate-y-[0.5px]');
        expect(glyph('mark-all-read')).toContain('-translate-x-[0.5px] -translate-y-[0.5px]');
        expect(glyph('sign-out')).toContain('translate-x-px');
        expect(glyph('undo')).not.toContain('translate');
        expect(glyph('mark-read')).not.toContain('translate');
    });

    // The feed glyph grows from its bottom-left corner: at full size and box-centred it looks low-left and crowds the ring.
    test('the feed glyph is 12px and nudged up and right', () => {
        expect(glyph('feed')).toContain('size-3!');
        expect(glyph('feed')).toContain('translate-x-[0.75px] -translate-y-[0.75px]');
    });
});
