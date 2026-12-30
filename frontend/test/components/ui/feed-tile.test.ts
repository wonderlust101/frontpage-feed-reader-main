// feedInitial: the letter a feed's tile shows, in the sidebar and in Settings alike.

import { describe, expect, test } from 'bun:test';
import { feedInitial } from '../../../src/components/ui/feed-tile';

describe('feedInitial', () => {
    test('the first letter of the title, upper-cased, accents kept', () => {
        expect(feedInitial('css-tricks')).toBe('C');
        expect(feedInitial('  élan vital')).toBe('É');
    });

    test('an emoji stays whole, a joined one and a flag too', () => {
        expect(feedInitial('🎮 Games')).toBe('🎮');
        expect(feedInitial('👩‍🍳 Cooking')).toBe('👩‍🍳');
        expect(feedInitial('🇨🇦 News')).toBe('🇨🇦');
    });

    test('a dot for a title of only spaces', () => {
        expect(feedInitial('   ')).toBe('·');
    });
});
