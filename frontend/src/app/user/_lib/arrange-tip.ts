// The one-time touch tip under the Categories label ("Press and hold a row to move it, or a feed onto a category"), until
// the reader picks up a row to move it, moves one, or closes it. Kept per device; where storage is blocked the tip never
// shows, rather than showing every visit.

const SEEN_KEY = 'frontpage-arrange-tip-seen';

const listeners = new Set<() => void>();

export function isArrangeTipDue(): boolean {
    try {
        return localStorage.getItem(SEEN_KEY) === null;
    } catch {
        return false;
    }
}

export function markArrangeTipSeen() {
    try {
        localStorage.setItem(SEEN_KEY, '1');
    } catch {
        // Blocked storage: the tip goes for this visit, as isArrangeTipDue then says false anyway.
    }

    listeners.forEach((listener) => listener());
}

export function subscribeArrangeTip(listener: () => void): () => void {
    listeners.add(listener);

    return () => listeners.delete(listener);
}
