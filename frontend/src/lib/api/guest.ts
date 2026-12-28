// Server-side reads of the public guest API: no visitor's cookie goes along, so an answer can be kept for everyone.

import 'server-only';

const REQUEST_TIMEOUT_MS = 5000;

// With the server's key, the guest API skips its per-IP limit: every visitor's uncached read comes from this one address.
export function guestGet(path: string): Promise<Response> {
    const key = process.env.GUEST_SERVER_KEY;

    return fetch(`${process.env.API_URL}${path}`, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), ...(key && { headers: { 'X-Guest-Server-Key': key } }) });
}
