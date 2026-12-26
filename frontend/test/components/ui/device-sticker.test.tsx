// A device's sticker: one colour and icon per kind, decoration only, and an empty slot once it is signed out.

import { withDom } from '../../helpers/dom';
import { render } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { DeviceSticker } from '@/components/ui/device-sticker';

withDom();

test.each([
    ['computer', 'bg-field-sky', 'lucide-laptop'],
    ['phone', 'bg-field-coral', 'lucide-smartphone'],
    ['unknown', 'bg-field-none', 'lucide-question-mark'],
] as const)('%s', (kind, fill, icon) => {
    const { container } = render(<DeviceSticker kind={kind} />);
    const face = container.querySelector('.device-sticker-face')!;

    expect(face.classList.contains(fill)).toBe(true);
    expect(face.querySelector('svg')?.getAttribute('class')).toContain(icon);
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
});

test('neighbours lean differently, and the leans start over in a long list', () => {
    const lean = (order: number) => render(<DeviceSticker kind="computer" order={order} />).container.firstElementChild!.className;

    expect(new Set([0, 1, 2, 3].map(lean)).size).toBe(4);
    expect(lean(4)).toBe(lean(0));
});

test('signed out: the face is gone, the slot stays', () => {
    const { container } = render(<DeviceSticker kind="phone" isGone />);

    expect(container.querySelector('.device-sticker-face')?.hasAttribute('data-gone')).toBe(true);
    expect(container.querySelector('.device-sticker-slot')).not.toBeNull();
});
