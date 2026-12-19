// QuietNote: a quiet feed's page says nothing is broken, why the list is quiet, and where to manage the feed.

import { withDom } from '../../../helpers/dom';
import type { Subscription } from '@frontpage/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { QuietNote } from '../../../../src/app/(app)/_components/quiet-note';
import { feedStatus } from '../../../../src/app/(app)/_lib/feed-status';
import { subscriptionFeedHref } from '../../../../src/lib/routes';
import { found, subscription } from '../../../helpers/reader';

withDom();

const QUIET: Subscription = { ...subscription('s1', 'f1', 'The Verge', null), health: 'stale' };

describe('QuietNote', () => {
    test("says nothing is broken, then the quiet feed's own words, and links to the feed in Settings", () => {
        const { container } = render(<QuietNote subscriptionId="s1" status={found(feedStatus(QUIET) ?? undefined)} />);

        expect(container.textContent).toBe(
            "Nothing is broken. The feed works; the site just hasn't posted anything new for a while. We'll keep checking.Manage in Settings",
        );
        expect(screen.getByText('Nothing is broken.').tagName).toBe('STRONG');
        expect(screen.getByRole('link', { name: 'Manage in Settings' }).getAttribute('href')).toBe(subscriptionFeedHref('s1'));
    });
});
