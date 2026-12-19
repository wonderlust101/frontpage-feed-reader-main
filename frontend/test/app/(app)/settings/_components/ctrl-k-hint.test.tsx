// CtrlKHint: one quiet line under Settings' tiles naming the jump shortcut, ⌘K on Apple devices, only for a fine pointer.

import { withDom } from '../../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { CtrlKHint } from '../../../../../src/app/(app)/settings/_components/ctrl-k-hint';

withDom();

const original = Object.getOwnPropertyDescriptor(navigator, 'platform');

afterEach(() => {
    if (original)
        Object.defineProperty(navigator, 'platform', original);
    else
        Reflect.deleteProperty(navigator, 'platform');
});

describe('CtrlKHint', () => {
    test('names Ctrl K by default', () => {
        Object.defineProperty(navigator, 'platform', { value: 'Win32', configurable: true });

        const { container } = render(<CtrlKHint />);

        expect(container.textContent).toBe("Know what you're after? Press Ctrl K to jump to it.");
    });

    test('names ⌘K on a Mac', () => {
        Object.defineProperty(navigator, 'platform', { value: 'MacIntel', configurable: true });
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
