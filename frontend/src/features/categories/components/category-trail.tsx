// A category page's trail back home, above its title: All items, then the category with its field dot. The name is
// plain text, not a link, so the sidebar row stays the page's one aria-current.

import { FieldDot } from '@/components/app-shell/nav-row';
import { TextLink } from '@/components/ui/text-link';

type CategoryTrailProps = {
    homeHref: string;
    name: string;
    color: string;
};

export function CategoryTrail({ homeHref, name, color }: CategoryTrailProps) {
    return (
        <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-x-2 text-ui text-ink-2">
                <li>
                    <TextLink href={homeHref} className="font-medium">
                        All items
                    </TextLink>
                </li>
                <li aria-hidden="true">/</li>
                <li className="flex min-w-0 items-center gap-1.5 font-semibold text-ink">
                    <FieldDot color={color} />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
                </li>
            </ol>
        </nav>
    );
}
