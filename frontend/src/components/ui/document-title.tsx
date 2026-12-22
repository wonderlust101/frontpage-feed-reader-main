'use client';

// For a title the page's metadata can't know (an error boundary, a form's step); restored on unmount unless something
// else (the next page, after a soft navigation) has retitled the tab since.

import { useEffect } from 'react';
import { SITE_NAME } from '@/lib/site';

export function DocumentTitle({ title }: { title: string }) {
    useEffect(() => {
        const previous = document.title;
        const own = `${title} · ${SITE_NAME}`;

        document.title = own;

        return () => {
            if (document.title === own)
                document.title = previous;
        };
    }, [title]);

    return null;
}
