// CtrlKHint: one quiet line under Settings' tiles naming the jump shortcut, ⌘K on Apple devices, only for a fine pointer.

import { withDom } from '../../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { CtrlKHint } from '../../../../../src/app/(app)/settings/_components/ctrl-k-hint';

withDom();

const original = Object.getOwnPropertyDescriptor(navigator, 'userAgent');

function setUserAgent(userAgent: string) {
    Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true });
}

afterEach(() => {
    if (original)
        Object.defineProperty(navigator, 'userAgent', original);
    else
        Reflect.deleteProperty(navigator, 'userAgent');
});

describe('CtrlKHint', () => {
    test('names Ctrl K by default', () => {
        setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');

        const { container } = render(<CtrlKHint />);

        expect(container.textContent).toBe('Know what you’re after? Press Ctrl K to jump to it.');
    });

    test('names ⌘K on a Mac', () => {
        setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15');
        render(<CtrlKHint />);

        expect(screen.getByText('⌘K').tagName).toBe('KBD');
    });

    test('shows only where the pointer is fine, and the key keeps its width when it changes', () => {
        const { container } = render(<CtrlKHint />);
        const hint = container.firstElementChild;

        expect(hint?.classList.contains('hidden')).toBe(true);
        expect(hint?.classList.contains('pointer-fine:block')).toBe(true);
        expect([...(hint?.querySelector('kbd')?.classList ?? [])].some((name) => name.startsWith('min-w-'))).toBe(true);
    });
});
