// useIsApplePlatform: true on Mac, iPhone and iPad, so shortcuts can say ⌘ there and Ctrl elsewhere.

import { withDom } from '../../helpers/dom';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { useIsApplePlatform } from '../../../src/lib/hooks/use-is-apple-platform';

withDom();

const original = Object.getOwnPropertyDescriptor(navigator, 'platform');

function setPlatform(platform: string) {
    Object.defineProperty(navigator, 'platform', { value: platform, configurable: true });
}

afterEach(() => {
    if (original)
        Object.defineProperty(navigator, 'platform', original);
    else
        Reflect.deleteProperty(navigator, 'platform');
});

describe('useIsApplePlatform', () => {
    test.each(['MacIntel', 'iPhone', 'iPad'])('is true on %s', (platform) => {
        setPlatform(platform);

        expect(renderHook(() => useIsApplePlatform()).result.current).toBe(true);
    });

    test.each(['Win32', 'Linux x86_64'])('is false on %s', (platform) => {
        setPlatform(platform);

        expect(renderHook(() => useIsApplePlatform()).result.current).toBe(false);
    });
});
