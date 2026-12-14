// SectionTiles: one link per section, named by the section and saying what it holds.

import '../../../../helpers/navigation';
import { withDom } from '../../../../helpers/dom';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { SettingsSection } from '../../../../../src/app/user/_lib/settings-sections';
import { SectionTiles } from '../../../../../src/app/user/settings/_components/section-tiles';

withDom();

const SECTIONS: SettingsSection[] = [
    { href: '/user/settings/subscriptions', label: 'Subscriptions', icon: 'feed', description: 'Feeds and categories', keywords: [] },
    { href: '/user/settings', label: 'Second', icon: 'manage', description: 'Something else', keywords: [] },
];

describe('SectionTiles', () => {
    test('each section is one link in the list, with its name and its line', () => {
        render(<SectionTiles sections={SECTIONS.slice(0, 1)} />);

        const tiles = within(screen.getByRole('list')).getAllByRole('link');

        expect(tiles.length).toBe(1);
        expect(tiles[0]?.getAttribute('href')).toBe('/user/settings/subscriptions');
        expect(tiles[0]?.textContent).toContain('Subscriptions');
        expect(tiles[0]?.textContent).toContain('Feeds and categories');
    });

    test('as many tiles as sections, in order', () => {
        render(<SectionTiles sections={SECTIONS} />);

        expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['SubscriptionsFeeds and categories', 'SecondSomething else']);
    });
});
