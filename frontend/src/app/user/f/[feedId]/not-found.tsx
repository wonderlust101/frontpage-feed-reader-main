// A feed link that leads nowhere: unsubscribed (perhaps in another tab), or never followed. It stays inside the shell,
// so the way home is right there as well as here.

import { TextLink } from '@/components/ui/text-link';
import { ACCOUNT_HOME } from '@/features/auth/redirect-target';

export default function FeedNotFound() {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <h1 className="type-headline">This feed isn’t here</h1>
            <p className="max-w-measure text-ink-2">You may have unsubscribed from it, or the link is wrong.</p>
            <TextLink href={ACCOUNT_HOME} standalone className="self-start text-ui">
                Go to All items
            </TextLink>
        </div>
    );
}
