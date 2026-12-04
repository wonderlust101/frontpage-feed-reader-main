// What an account adds, as locked rows at the foot of the sidebar and the drawer, so the header only holds what a guest
// can use. Several share the sign-up href, so the rows key on their label.

import { useId } from 'react';
import { LockedView, LockedViewInline } from './locked-view';
import type { ShellPreview } from '../nav-entries';

interface ShellPreviewsProps {
    previews: ShellPreview[];
    // "beside" in the sidebar (a popover by the row); "in-place" in the drawer (the preview unfolds under its row).
    opens: 'beside' | 'in-place';
}

export function ShellPreviews({ previews, opens }: ShellPreviewsProps) {
    const headingId = useId();

    if (previews.length === 0)
        return null;

    return (
        <section aria-labelledby={headingId} className={`border-t border-edge pt-3 ${opens === 'beside' ? 'mt-auto' : ''}`}>
            <h2 id={headingId} className="px-3 pb-1.5 text-meta font-semibold text-ink-2">
                With an account
            </h2>
            <ul className="flex flex-col gap-0.5">
                {previews.map((view) => (
                    <li key={view.label}>
                        {opens === 'beside' ? <LockedView view={view} /> : <LockedViewInline view={view} />}
                    </li>
                ))}
            </ul>
        </section>
    );
}
