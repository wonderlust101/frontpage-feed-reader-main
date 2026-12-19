// The foot of a reader's Aa popup: the way to every reading setting on the Reading page.

import Link from 'next/link';
import { Icon } from '@/components/ui/icon';
import { READING_PAGE } from '@/lib/routes';

export function ReadingSettingsLink() {
    return (
        <Link href={READING_PAGE}>
            <Icon name="settings" />
            <span className="flex-1">All reading settings</span>
            <Icon name="next" />
        </Link>
    );
}
