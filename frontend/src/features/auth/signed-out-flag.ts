// "You were signed out", carried in sessionStorage across the full load from /signed-out to the guest page, which reads
// it once. Blocked storage only loses the notice.

const FLAG_KEY = 'frontpage-signed-out';

export function setSignedOutFlag(): void {
    try {
        sessionStorage.setItem(FLAG_KEY, '1');
    } catch {
        // No notice, nothing else lost.
    }
}

// Whether the flag was set, clearing it, so the notice shows once.
export function takeSignedOutFlag(): boolean {
    try {
        const isSet = sessionStorage.getItem(FLAG_KEY) === '1';

        sessionStorage.removeItem(FLAG_KEY);

        return isSet;
    } catch {
        return false;
    }
}
