import Bowser from 'bowser';
import type { Device } from '@frontpage/shared';

// Bowser finds the last two, but its own list leaves them out.
const BROWSERS = new Set([...Object.values(Bowser.BROWSER_MAP), 'Miui', 'Opera Touch']);

const SYSTEMS = new Set(Object.values(Bowser.OS_MAP));

const KINDS: Partial<Record<string, Device['kind']>> = { desktop: 'computer', mobile: 'phone', tablet: 'phone' };

/**
 * What to call a signed-in browser.
 *
 * @remarks A user agent is any text its sender likes, and for one it doesn't know Bowser gives that text back as the
 * browser's name. Only names we know are used, so nobody can write a message on a reader's page.
 * @param userAgent - What the browser called itself when it signed in.
 * @returns Its name, null when we don't know the browser, and what kind of device it is on.
 * @example
 * describeDevice(firefoxOnLinux) // { name: 'Firefox on Linux', kind: 'computer' }
 */
export function describeDevice(userAgent: string | null): Pick<Device, 'name' | 'kind'> {
    // Bowser throws on an empty one.
    if (!userAgent)
        return { name: null, kind: 'unknown' };

    const { browser, os, platform } = Bowser.parse(userAgent);

    if (!browser.name || !BROWSERS.has(browser.name))
        return { name: null, kind: 'unknown' };

    // "Samsung Internet for Android" already names its system.
    const browserName = browser.name.replace(' for Android', '');

    return {
        name: os.name && SYSTEMS.has(os.name) ? `${browserName} on ${os.name}` : browserName,
        kind: KINDS[platform.type ?? ''] ?? 'unknown',
    };
}
