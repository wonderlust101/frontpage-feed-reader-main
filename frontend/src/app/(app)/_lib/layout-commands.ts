// Ctrl K's layout actions for the list on screen: the other layouts, "Same as <parent>" on a page with its own, then the one
// showing (run while following, it keeps it). Each sets the page's own layout; a closing toast hands focus to the heading.

import { PAGE_LAYOUTS, type PageLayout } from '@frontpage/shared';
import type { ShellCommand } from '@/components/app-shell/search/search-results';
import type { ItemScope } from '@/features/items/items-query';
import { LAYOUT_ICONS, layoutName } from '@/features/items/page-layouts';
import { focusPageHeading } from './focus-page-heading';
import type { ResolvedLayout } from './resolve-layout';

type SetPageLayout = (scope: ItemScope, layout: PageLayout | null, refocus: () => void) => Promise<boolean>;

export function layoutCommands(scope: ItemScope, pageName: string, { layout, own, parent }: ResolvedLayout, setPageLayout: SetPageLayout): ShellCommand[] {
    const set = (next: PageLayout | null) => () => void setPageLayout(scope, next, () => focusPageHeading({ href: window.location.pathname }));
    const command = (value: PageLayout, detail?: string, run = set(value)): ShellCommand => ({ label: `Layout for ${pageName}: ${layoutName(value)}`, icon: LAYOUT_ICONS[value], detail, run });
    const following = own === null && parent;
    // On a new reader's Front Page, with none of its own yet, the one showing can still be picked.
    const current = following ? command(layout, `Follows ${parent.name} · Enter keeps ${layoutName(layout)} here`) : command(layout, 'Current', own === null ? set(layout) : () => {});
    // The switcher's order, whichever is current, so the choices sit in the same place on every page.
    const choices = PAGE_LAYOUTS.map((value) => (value === layout ? current : command(value)));
    const same: ShellCommand[] =
        parent && own !== null
            ? [{ label: `Layout for ${pageName}: Same as ${parent.name} (${layoutName(parent.layout)})`, icon: LAYOUT_ICONS[parent.layout], run: set(null) }]
            : [];

    return [...choices, ...same];
}
