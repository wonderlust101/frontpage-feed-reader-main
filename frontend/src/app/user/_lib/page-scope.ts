// The article list a reader path belongs to: a list page's own, or the list an open article is read in
// (/user/c/design/a/…). null off the lists (Settings).

import type { ItemScope } from '@/features/items/items-query';

const LIST_PATH = /^\/user(?:\/([cf])\/([^/]+))?(?:\/a\/[^/]+)?$/;

export function scopeFromPath(pathname: string): ItemScope | null {
    const match = LIST_PATH.exec(pathname);

    if (!match)
        return null;

    const [, kind, id] = match;

    return kind && id ? { kind: kind === 'c' ? 'category' : 'feed', id } : { kind: 'all' };
}
