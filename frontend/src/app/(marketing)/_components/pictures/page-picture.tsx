// A category's or a feed's page: its sticker, name and count over its list, as the reader's list header has them.

import type { ReactNode } from 'react';
import { countsLine } from '@/features/items/item-counts';

interface PagePictureProps {
    sticker: ReactNode;
    name: string;
    unread: number;
    total: number;
    children: ReactNode;
}

export function PagePicture({ sticker, name, unread, total, children }: PagePictureProps) {
    return (
        <div className="landing-page-picture">
            <div className="landing-page-head">
                {sticker}
                <span className="grid">
                    <span className="type-headline">{name}</span>
                    <span className="text-meta text-muted">{countsLine(unread, total)}</span>
                </span>
            </div>
            {children}
        </div>
    );
}
