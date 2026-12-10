// The one-time hint, the first time opening an article marks it read: that its dot in the list brings it back. Kept per
// device; where storage is blocked the hint never shows, rather than showing on every article.

const SEEN_KEY = 'frontpage-read-tip-seen';

// True once per device: the first call takes the hint, so it is never shown twice.
export function takeReadTip(): boolean {
    try {
        if (localStorage.getItem(SEEN_KEY) !== null)
            return false;

        localStorage.setItem(SEEN_KEY, '1');

        return true;
    } catch {
        return false;
    }
}
