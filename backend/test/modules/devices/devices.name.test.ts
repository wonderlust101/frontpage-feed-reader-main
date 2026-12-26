// What a browser's own label (its user agent) becomes on the page. The label is any text the sender likes, so only names
// the parser itself knows are ever shown.

import { describe, expect, test } from 'bun:test';
import { describeDevice } from '../../../src/modules/devices/devices.name';

const WEBKIT = 'AppleWebKit/537.36 (KHTML, like Gecko)';

describe('describeDevice', () => {
    test.each([
        ['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox on Linux', 'computer'],
        ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', 'Safari on iOS', 'phone'],
        [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${WEBKIT} Chrome/138.0.0.0 Safari/537.36 Edg/138.0.0.0`, 'Microsoft Edge on Windows', 'computer'],
        [`Mozilla/5.0 (Linux; Android 14; SM-S921B) ${WEBKIT} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`, 'Samsung Internet on Android', 'phone'],
        [`Mozilla/5.0 (Linux; Android 14; SM-X710) ${WEBKIT} Chrome/138.0.0.0 Safari/537.36`, 'Chrome on Android', 'phone'],
        ['Mozilla/5.0 (Linux; U; Android 14; en-us; 2311DRK48G) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/119.0.0.0 Mobile Safari/537.36 XiaoMi/MiuiBrowser/14.9.0', 'Miui on Android', 'phone'],
        ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1 OPT/4.6.1', 'Opera Touch on iOS', 'phone'],
        ['Firefox/140.0', 'Firefox', 'unknown'],
    ] as const)('%s → %s (%s)', (userAgent, name, kind) => {
        expect(describeDevice(userAgent)).toEqual({ name, kind });
    });

    test.each([null, '', '   ', '<script>', 'curl/8.9.1', 'Your account is locked. Call 555-0100/1.0 (x)', 'constructor/1.0 (x)', '\u202Eevil/1.0 (x)'])('%p is no name we know', (userAgent) => {
        expect(describeDevice(userAgent)).toEqual({ name: null, kind: 'unknown' });
    });
});
