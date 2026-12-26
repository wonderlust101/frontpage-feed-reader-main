// A page's three layouts as people see them: the name, and the glyph the switcher, the page menu and Ctrl K share.

import type { PageLayout } from '@frontpage/shared';
import type { IconName } from '@/components/ui/icon';

const LAYOUT_NAMES = { list: 'List', media: 'Media', cards: 'Cards' } as const satisfies Record<PageLayout, string>;

export const LAYOUT_ICONS: Record<PageLayout, IconName> = { list: 'layout-list', media: 'layout-media', cards: 'layout-cards' };

export function layoutName(layout: PageLayout): 'List' | 'Media' | 'Cards' {
    return LAYOUT_NAMES[layout];
}
