// Ctrl K's layout actions for the list on screen: the other layouts first, then the one showing, last, and on a page with
// its own layout, "Same as <parent>". Each sets the page's own layout, as the menu's do; the one showing, run on a page
// that follows its parent, keeps it as the page's own. The palette is gone by then, so a toast closing from under focus
// (Undo, Dismiss, Try again) hands it to the page's heading.

import { PAGE_LAYOUTS, type PageLayout } from '@frontpage/shared';
import type { ShellCommand } from '@/components/app-shell/search/search-results';
import type { ItemScope } from '@/features/items/items-query';
import { focusPageHeading } from './focus-page-heading';
import { LAYOUT_ICONS, layoutName, type ResolvedLayout } from './resolve-layout';

type SetPageLayout = (scope: ItemScope, layout: PageLayout | null, refocus: () => void) => Promise<boolean>;

export function layoutCommands(scope: ItemScope, pageName: string, { layout, own, parent }: ResolvedLayout, setPageLayout: SetPageLayout): ShellCommand[] {
    const set = (next: PageLayout | null) => () => void setPageLayout(scope, next, () => focusPageHeading({ href: window.location.pathname }));
    const command = (value: PageLayout, detail?: string, run = set(value)): ShellCommand => ({ label: `Layout for ${pageName}: ${layoutName(value)}`, icon: LAYOUT_ICONS[value], detail, run });
    const others = PAGE_LAYOUTS.filter((value) => value !== layout).map((value) => command(value));
    const following = own === null && parent;
    const current = following ? command(layout, `Current · from ${parent.name} · Enter keeps it here`) : command(layout, 'Current', () => {});
    const same: ShellCommand[] =
        parent && own !== null
            ? [{ label: `Layout for ${pageName}: Same as ${parent.name} (${layoutName(parent.layout)})`, icon: LAYOUT_ICONS[parent.layout], run: set(null) }]
            : [];

    return [...others, ...same, current];
}
