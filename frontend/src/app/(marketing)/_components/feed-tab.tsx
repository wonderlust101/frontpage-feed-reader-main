// A browser tab with a feed in it: one of the forty the page promises to give the day off.

import { Icon } from '@/components/ui/icon';
import { feedInitial } from '@/components/ui/feed-tile';

export function FeedTab({ name }: { name: string }) {
    return (
        <span className="landing-tab">
            <b>{feedInitial(name)}</b>
            {name}
            <Icon name="close" size="inline" />
        </span>
    );
}
