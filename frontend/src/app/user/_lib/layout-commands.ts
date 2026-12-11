// Ctrl K's layout actions for the list on screen. Each sets the page's own layout, as the menu's do; the palette is gone
// by then, so a toast closing from under focus (Undo, Dismiss, Try again) hands it to the page's heading.

import { PAGE_LAYOUTS, type PageLayout } from '@frontpage/shared';
import type { ShellCommand } from '@/components/app-shell/search/search-results';
import type { ItemScope } from '@/features/items/items-query';
import { focusPageHeading } from './focus-page-heading';
import { LAYOUT_ICONS, layoutName } from './resolve-layout';

type SetPageLayout = (scope: ItemScope, layout: PageLayout, refocus: () => void) => Promise<boolean>;

export function layoutCommands(scope: ItemScope, pageName: string, setPageLayout: SetPageLayout): ShellCommand[] {
    return PAGE_LAYOUTS.map((layout) => ({
        label: `Layout for ${pageName}: ${layoutName(layout)}`,
        icon: LAYOUT_ICONS[layout],
        run: () => void setPageLayout(scope, layout, () => focusPageHeading({ href: window.location.pathname })),
    }));
}
