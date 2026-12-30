'use client';

// A list page's layout as a radio group (layout-segments.tsx) in the header's toolbar. Beside it, "from <parent>" on a page
// that follows its parent; pressing the checked segment keeps it ("Kept for this page").

import type { PageLayout } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { use, useEffect, useId, useRef, useState } from 'react';
import { LayoutSegments } from '@/features/items/components/layout-segments';
import type { ItemScope } from '@/features/items/items-query';
import { usePageLayout } from '../_hooks/use-page-layout';
import { possessive, readLayoutSources, resolveLayout, StartLayoutContext } from '../_lib/resolve-layout';
import { useLayoutActions } from '../_lib/shared-library';
import { layoutName } from '@/features/items/page-layouts';

interface LayoutSwitcherProps {
    scope: ItemScope;
    className?: string;
}

export function LayoutSwitcher({ scope, className = '' }: LayoutSwitcherProps) {
    const client = useQueryClient();
    const { setPageLayout } = useLayoutActions();
    const startLayout = use(StartLayoutContext);
    const { layout, own, parent, pageName } = usePageLayout(scope);
    const following = own === null ? parent : null;
    const descriptionId = useId();
    // The page whose parent's layout was just kept as its own, so the line can say so in place of "from <parent>".
    const [keptFor, setKeptFor] = useState<string | null>(null);
    const note = following ? `from ${following.name}` : keptFor !== null && keptFor === pageName ? 'Kept for this page' : null;
    const groupRef = useRef<HTMLDivElement>(null);

    // News of this visit only, though Next keeps the page.
    useEffect(() => () => setKeptFor(null), []);

    const description = own === null && parent ? `Uses ${possessive(parent.name)} layout (${layoutName(layout)})` : `${pageName} layout: ${layoutName(layout)}`;

    // Undo calls this before the layout it brings back is drawn; the cache has it already, so its radio is found from there.
    function refocus() {
        const shown = resolveLayout(scope, readLayoutSources(client, startLayout)).layout;

        groupRef.current?.querySelector<HTMLElement>(`[data-layout="${shown}"]`)?.focus();
    }

    // The checked layout pressed again changes nothing on a page that already owns it; on one using its parent's, it keeps
    // that layout as the page's own (R16), which drops the "from" line. On a new reader's Front Page, it picks the layout.
    function choose(next: PageLayout) {
        if (next === layout && own !== null)
            return;

        setKeptFor(next === layout && following ? (pageName ?? null) : null);
        void setPageLayout(scope, next, refocus);
    }

    // A page the reader's lists don't hold (yet) has nothing to save a layout to.
    if (!pageName)
        return null;

    return (
        <div className={`flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-1.5 ${className}`}>
            <LayoutSegments layout={layout} onChoose={choose} label="Layout" describedBy={descriptionId} title={description} groupRef={groupRef} />
            {/* Beside the group, not in a segment, so picking a layout moves nothing; the group's description says it too. Where
                it doesn't fit beside the group (a phone, a long name) it wraps onto its own line, whole. */}
            {note && (
                <span aria-hidden="true" className="min-w-0 flex-[1_1_12em] text-meta text-muted">
                    {note}
                </span>
            )}
            <span id={descriptionId} hidden>
                {description}
            </span>
        </div>
    );
}
