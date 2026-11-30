// What an account adds, as locked rows at the foot of the sidebar and the drawer, so the header only holds what a guest
// can use. Several share the sign-up href, so the rows key on their label.

import { useId } from 'react';
import { LockedView } from './locked-view';
import type { ShellPreview } from './nav-entries';

export function ShellPreviews({ previews }: { previews: ShellPreview[] }) {
    const headingId = useId();

    if (previews.length === 0)
        return null;

    return (
        <section aria-labelledby={headingId} className="mt-auto border-t border-edge pt-3">
            <h2 id={headingId} className="px-3 pb-1.5 text-meta font-semibold text-ink-2">
                With an account
            </h2>
            <ul className="flex flex-col gap-0.5">
                {previews.map((view) => (
                    <li key={view.label}>
                        <LockedView view={view} />
                    </li>
                ))}
            </ul>
        </section>
    );
}
