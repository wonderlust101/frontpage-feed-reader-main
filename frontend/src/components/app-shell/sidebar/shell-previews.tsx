// What an account adds, as locked rows at the foot of the sidebar and the drawer, so the header only holds what a guest
// can use. Several share the sign-up href, so the rows key on their label.

import { LockedView, LockedViewInline } from './locked-view';
import type { ShellPreview } from '../nav-entries';

interface ShellPreviewsProps {
    previews: ShellPreview[];
    // "beside" in the sidebar (a popover by the row); "in-place" in the drawer (the preview unfolds under its row).
    opens: 'beside' | 'in-place';
}

export function ShellPreviews({ previews, opens }: ShellPreviewsProps) {
    if (previews.length === 0)
        return null;

    return (
        // Named apart from the account offer at a list's or article's end, the region "With an account" on the same page.
        <section aria-label="Views with an account" className={`border-t border-edge pt-3 ${opens === 'beside' ? 'mt-auto' : ''}`}>
            <h2 className="px-3 pb-1.5 text-meta font-semibold text-ink-2">
                With an Account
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
