// "2 feeds need attention" as the sidebar and the All items line say it (the error mark, in the error tone), leading to
// Feeds › Needs attention (the whole library's, or one category's); the Settings home tile says it too.

import { UNCATEGORIZED } from '@frontpage/shared';
import { Icon } from '@/components/ui/icon';
import { TextLink } from '@/components/ui/text-link';
import { SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import { attentionLabel } from '../../_lib/feed-status';

// Inline text, so it wraps where a narrow screen or large text needs it to; the mark keeps to its number.
const LOOK = 'font-semibold text-error';

// `categoryId`: one category's broken feeds (null is Uncategorized's); left out, the whole library's.
export function AttentionLink({ count, categoryId }: { count: number; categoryId?: string | null }) {
    const category = categoryId === undefined ? '' : `&category=${categoryId ?? UNCATEGORIZED}`;

    return (
        <TextLink
            href={`${SUBSCRIPTIONS_PAGE}?view=feeds&status=attention${category}`}
            onClick={(event) => event.stopPropagation()}
            className={`${LOOK} pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5`}
        >
            <Words count={count} />
        </TextLink>
    );
}

// The same words without the way out: in select mode a tap on a row picks it, and a link there would leave the view.
export function AttentionNote({ count }: { count: number }) {
    return (
        <span className={LOOK}>
            <Words count={count} />
        </span>
    );
}

function Words({ count }: { count: number }) {
    const [number, ...rest] = attentionLabel(count).split(' ');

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
