// Toast: a long name cut by CSS alone, its look and time, and closing it by × or a swipe. The feed glyph sits optically
// centred in the sticker, clear of its ring.

import { withDom } from '../../helpers/dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { Toast } from '../../../src/components/feedback/toast';
import type { IconName } from '../../../src/components/ui/icon';
import { found } from '../../helpers/reader';

withDom();

describe('Toast', () => {
    test('a long name is cut by CSS alone: hover shows it whole and screen readers read it whole', () => {
        const title = 'How to Enable Hybrid Post-Quantum TLS 1.3 in Nginx and OpenSSL 3.5+';

        render(<Toast tone="error" lead="Couldn’t mark as read" name={title} onDismiss={() => {}} />);

        const name = screen.getByText(title);

        expect(name.className).toContain('truncate');
        expect(name.title).toBe(title);
        // By the name's own direction: a Hebrew or Arabic one is cut at its end too.
        expect(name.dir).toBe('auto');
        expect(name.getAttribute('aria-hidden')).toBeNull();
    });

    test('an error is the same message in red, and never leaves by itself; a done one runs its time', () => {
        const { container, rerender } = render(<Toast tone="done" lead="Deleted" name="Design" windowMs={10_000} onUndo={() => {}} onDismiss={() => {}} />);
        const button = screen.getByRole('button', { name: 'Undo' }).className;

        expect(container.querySelector<HTMLElement>('.toast-timer')?.style.getPropertyValue('--toast-window')).toBe('10000ms');

        rerender(<Toast tone="error" lead="Couldn’t delete" name="Design" onRetry={() => {}} onDismiss={() => {}} />);

        expect(screen.getByRole('button', { name: 'Try Again' }).className).toBe(button);
        expect(container.querySelector('.toast .bg-destructive svg')).toBeTruthy();
        expect(container.querySelector('.toast-timer')).toBeNull();
    });

    test('Close closes it', () => {
        const onDismiss = mock(() => {});

        render(<Toast tone="done" lead="Deleted" onDismiss={onDismiss} />);
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));

        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    // Drags the message sideways by `by` pixels and lets go.
    function swipe(by: number, pointerType = 'touch', end: 'pointerUp' | 'pointerCancel' = 'pointerUp') {
        const toast = found(document.querySelector<HTMLElement>('.toast') ?? undefined);
        const at = { pointerType, isPrimary: true, pointerId: 1 };

        toast.setPointerCapture = () => {};
        fireEvent.pointerDown(toast, { ...at, clientX: 200 });
        fireEvent.pointerMove(toast, { ...at, clientX: 200 + by });

        const during = toast.style.translate;

        fireEvent[end](toast, { ...at, clientX: 200 + by });

        return { toast, during };
    }

    test.each([120, -120])('a swipe of %ipx takes it away', async (by) => {
        const onDismiss = mock(() => {});

        render(<Toast tone="done" lead="Deleted" onDismiss={onDismiss} />);

        expect(swipe(by).during).toBe(`${by}px 0`);
        await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1));
    });

    test.each<[string, number, string, 'pointerUp' | 'pointerCancel']>([
        ['a nudge slides back', 20, 'touch', 'pointerUp'],
        ['a tap does not move it', 4, 'touch', 'pointerUp'],
        ['a drag the browser takes over (scrolling) slides back', 120, 'touch', 'pointerCancel'],
        ['a mouse drag does nothing, so its words can be selected', 120, 'mouse', 'pointerUp'],
    ])('%s', async (_, by, pointerType, end) => {
        const onDismiss = mock(() => {});

        render(<Toast tone="done" lead="Deleted" onDismiss={onDismiss} />);

        expect(swipe(by, pointerType, end).toast.style.translate).toBe('');
        await new Promise((resolve) => setTimeout(resolve, 200));
        expect(onDismiss).not.toHaveBeenCalled();
    });

    test('a quick flick closes it, however short; the same drag done slowly slides back', async () => {
        const onDismiss = mock(() => {});

        render(<Toast tone="done" lead="Deleted" onDismiss={onDismiss} />);

        const toast = document.querySelector<HTMLElement>('.toast')!;
        const at = (type: string, clientX: number, timeStamp: number) => {
            const event = new PointerEvent(type, { bubbles: true, clientX, pointerId: 1, pointerType: 'touch', isPrimary: true });

            Object.defineProperty(event, 'timeStamp', { value: timeStamp });
            fireEvent(toast, event);
        };
        const drag = (tookMs: number) => {
            at('pointerdown', 0, 1000);
            at('pointermove', 40, 1000 + tookMs);
            at('pointerup', 40, 1000 + tookMs);
        };

        drag(800);
        expect(toast.style.translate).toBe('');

        drag(80);
        expect(toast.style.translate).toBe('120px 0');
        await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1));
    });

    test('one replaced while it leaves does not close the next', async () => {
        const onDismiss = mock(() => {});
        const { rerender } = render(<Toast key="1" tone="done" lead="Deleted" onDismiss={onDismiss} />);

        swipe(120);
        rerender(<Toast key="2" tone="done" lead="Filed" onDismiss={onDismiss} />);
        await new Promise((resolve) => setTimeout(resolve, 200));

        expect(onDismiss).not.toHaveBeenCalled();
    });

    // Icon adds its own size-4, so the glyph's share of the sticker needs the important flag.
    const glyph = (icon: IconName) => {
        const { container, unmount } = render(<Toast tone="done" icon={icon} lead="Done." onDismiss={() => {}}>Message.</Toast>);
        const classes = container.querySelector('.toast svg')?.getAttribute('class') ?? '';

        unmount();

        return classes;
    };

    test.each(['undo', 'mark-read', 'categories', 'sign-out', 'mark-all-read'] as const)('the %s glyph fills its share of the sticker, over the icon size', (icon) => {
        expect(glyph(icon)).toContain('size-[56%]!');
    });

    // Measured in the sticker: their ink sits off its centre, so each moves back by its offset.
    test('glyphs whose ink sits off-centre are nudged back; centred ones are not', () => {
        expect(glyph('categories')).toContain('translate-x-[3.5%] translate-y-[3.5%]');
        expect(glyph('mark-all-read')).toContain('-translate-x-[3.5%] -translate-y-[3.5%]');
        expect(glyph('sign-out')).toContain('translate-x-[7%]');
        expect(glyph('undo')).not.toContain('translate');
        expect(glyph('mark-read')).not.toContain('translate');
    });

    // The feed glyph grows from its bottom-left corner: at full size and box-centred it looks low-left and crowds the ring.
    test('the feed glyph is smaller and nudged up and right', () => {
        expect(glyph('feed')).toContain('size-[48%]!');
        expect(glyph('feed')).toContain('translate-x-[6%] -translate-y-[6%]');
    });
});
