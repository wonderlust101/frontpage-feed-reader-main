// "2 feeds need attention" (red) or "2 feeds aren't updating" (amber), as the sidebar and the All Items line say it, leading to
// Feeds › Needs attention (the whole library's, or one category's); the Settings home tile says it too.

import { UNCATEGORIZED } from '@frontpage/shared';
import { Icon } from '@/components/ui/icon';
import { TextLink } from '@/components/ui/text-link';
import { SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import { attentionLabel, type FeedAttention } from '../../_lib/feed-status';

// Inline text, so it wraps where a narrow screen or large text needs it to; the mark keeps to its number.
const lookOf = ({ needsReader }: FeedAttention) => `font-semibold ${needsReader ? 'text-error' : 'text-warning'}`;

// `categoryId`: one category's broken feeds (null is Uncategorized's); left out, the whole library's.
export function AttentionLink({ attention, categoryId }: { attention: FeedAttention; categoryId?: string | null }) {
    const category = categoryId === undefined ? '' : `&category=${categoryId ?? UNCATEGORIZED}`;

    return (
        <TextLink
            href={`${SUBSCRIPTIONS_PAGE}?view=feeds&status=attention${category}`}
            onClick={(event) => event.stopPropagation()}
            className={`${lookOf(attention)} pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5`}
        >
            <Words attention={attention} />
        </TextLink>
    );
}

// The same words without the way out: in select mode a tap on a row picks it, and a link there would leave the view.
export function AttentionNote({ attention }: { attention: FeedAttention }) {
    return (
        <span className={lookOf(attention)}>
            <Words attention={attention} />
        </span>
    );
}

function Words({ attention }: { attention: FeedAttention }) {
    const [number, ...rest] = attentionLabel(attention).split(' ');

    return (
        <>
            <span className="whitespace-nowrap">
                <Icon name="error" size="inline" className="mr-1.5 inline-block align-[-0.15em]" />
                {number}
            </span>{' '}
            {rest.join(' ')}
        </>
    );
}
