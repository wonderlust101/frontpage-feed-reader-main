// "2 feeds need attention" as the sidebar and the All items line say it (the error mark, in the error tone), leading to
// Feeds › Needs attention (the whole library's, or one category's); the Settings home tile says it too.

import { UNCATEGORIZED } from '@frontpage/shared';
import { Icon } from '@/components/ui/icon';
import { TextLink } from '@/components/ui/text-link';
import { SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import { attentionLabel } from '../../_lib/feed-status';

const LOOK = 'inline-flex items-center gap-1.5 font-semibold whitespace-nowrap text-error';

// `categoryId`: one category's broken feeds (null is Uncategorized's); left out, the whole library's.
export function AttentionLink({ count, categoryId }: { count: number; categoryId?: string | null }) {
    const category = categoryId === undefined ? '' : `&category=${categoryId ?? UNCATEGORIZED}`;

    return (
        <TextLink
            href={`${SUBSCRIPTIONS_PAGE}?view=feeds&status=attention${category}`}
            onClick={(event) => event.stopPropagation()}
            className={`${LOOK} pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5`}
        >
            <Icon name="error" size="inline" />
            {attentionLabel(count)}
        </TextLink>
    );
}

// The same words without the way out: in select mode a tap on a row picks it, and a link there would leave the view.
export function AttentionNote({ count }: { count: number }) {
    return (
        <span className={LOOK}>
            <Icon name="error" size="inline" />
            {attentionLabel(count)}
        </span>
    );
}
