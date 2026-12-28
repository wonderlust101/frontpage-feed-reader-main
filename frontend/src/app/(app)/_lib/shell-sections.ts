// The shell's sections: a reader's, and the one a guest and the loading shell have. No 'use client': the server layout
// reads them too.

import type { ShellView } from '@/components/app-shell/nav-entries';
import { HOME_KEYWORDS, HOME_NAME } from '@/lib/home-name';
import { DISCOVER_PAGE, READER_HOME } from '@/lib/routes';

const FRONT_PAGE = { href: READER_HOME, label: HOME_NAME, icon: 'all-items', keywords: HOME_KEYWORDS } satisfies ShellView;

export const READER_SECTIONS: ShellView[] = [FRONT_PAGE, { href: DISCOVER_PAGE, label: 'Discover', icon: 'website' }];

export const GUEST_SECTIONS: ShellView[] = [FRONT_PAGE];
