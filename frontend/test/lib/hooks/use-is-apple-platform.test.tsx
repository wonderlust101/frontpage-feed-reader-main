// useIsApplePlatform: true on Mac, iPhone and iPad, so shortcuts can say ⌘ there and Ctrl elsewhere. It reads
// userAgentData's platform where the browser has one, then the user agent; never navigator.platform.

import { withDom } from '../../helpers/dom';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { renderToString } from 'react-dom/server';
import { useIsApplePlatform } from '../../../src/lib/hooks/use-is-apple-platform';

withDom();

type NavigatorName = 'userAgentData' | 'userAgent' | 'platform';

interface NavigatorSetup { userAgentData?: { platform: string }; userAgent?: string; platform?: string }

const NAMES: NavigatorName[] = ['userAgentData', 'userAgent', 'platform'];

const originals = new Map(NAMES.map((name) => [name, Object.getOwnPropertyDescriptor(navigator, name)]));

const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD_UA = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const WINDOWS_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const LINUX_FIREFOX_UA = 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

function Shortcut() {
    return <>{useIsApplePlatform() ? '⌘K' : 'Ctrl K'}</>;
}

function setNavigator(name: NavigatorName, value: unknown) {
    Object.defineProperty(navigator, name, { value, configurable: true });
}

afterEach(() => {
    for (const [name, original] of originals) {
        if (original)
            Object.defineProperty(navigator, name, original);
        else
            Reflect.deleteProperty(navigator, name);
    }
});

describe('useIsApplePlatform', () => {
    test.each<[string, boolean, NavigatorSetup]>([
        ['userAgentData says macOS, the user agent says Windows', true, { userAgentData: { platform: 'macOS' }, userAgent: WINDOWS_UA }],
        ['userAgentData says iOS', true, { userAgentData: { platform: 'iOS' } }],
        ['userAgentData says Windows, the user agent says Mac', false, { userAgentData: { platform: 'Windows' }, userAgent: MAC_UA }],
        ['userAgentData has an empty platform, the user agent says Mac', true, { userAgentData: { platform: '' }, userAgent: MAC_UA }],
        ['Safari on a Mac, no userAgentData', true, { userAgent: MAC_UA }],
        ['an iPhone, no userAgentData', true, { userAgent: IPHONE_UA }],
        ['an iPad, no userAgentData', true, { userAgent: IPAD_UA }],
        ['Windows, no userAgentData', false, { userAgent: WINDOWS_UA }],
        ['Firefox on Linux, no userAgentData', false, { userAgent: LINUX_FIREFOX_UA }],
        ['Android, no userAgentData', false, { userAgent: ANDROID_UA }],
        ['navigator.platform says MacIntel, the user agent says Windows', false, { userAgent: WINDOWS_UA, platform: 'MacIntel' }],
    ])('%s: %p', (_, expected, setup) => {
        for (const name of NAMES) {
            if (name in setup)
                setNavigator(name, setup[name]);
        }

        expect(renderHook(() => useIsApplePlatform()).result.current).toBe(expected);
    });

    test('the server render says Ctrl K even on a Mac, so hydration starts from the same text', () => {
        setNavigator('userAgent', MAC_UA);

        expect(renderToString(<Shortcut />)).toBe('Ctrl K');
    });
});
