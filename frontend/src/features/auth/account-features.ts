// The locked rows an account would add to a guest's sidebar. None of these is built, so only /design-system shows them;
// each goes back to the guest shell with its feature.

import type { ShellPreview } from '@/components/app-shell/nav-entries';

export const ACCOUNT_FEATURE_VIEWS = [
    { href: '/sign-up', label: 'Saved', icon: 'saved', preview: 'Keep articles for later in one list, ready on any device you sign in on.' },
    {
        href: '/sign-up',
        label: 'Weekly Digest',
        icon: 'digest',
        preview: 'One page that sums up the week across your feeds, so the important posts never slip by.',
    },
    { href: '/sign-up', label: 'Reading Stats', icon: 'analytics', preview: 'See what you read, how much and when, across your categories.' },
] satisfies ShellPreview[];
