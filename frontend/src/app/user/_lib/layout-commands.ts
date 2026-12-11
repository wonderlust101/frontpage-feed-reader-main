// Ctrl K's layout actions for the list on screen. Each sets the page's own layout, as the menu's do; the palette has no
// control for Undo to bring focus back to.

import { PAGE_LAYOUTS, type PageLayout } from '@frontpage/shared';
import type { ShellCommand } from '@/components/app-shell/search/search-results';
import type { ItemScope } from '@/features/items/items-query';
import { LAYOUT_ICONS, layoutName } from './resolve-layout';

export function layoutCommands(scope: ItemScope, pageName: string, setPageLayout: (scope: ItemScope, layout: PageLayout) => Promise<boolean>): ShellCommand[] {
    return PAGE_LAYOUTS.map((layout) => ({
        label: `Layout for ${pageName}: ${layoutName(layout)}`,
        icon: LAYOUT_ICONS[layout],
        run: () => void setPageLayout(scope, layout),
    }));
}
