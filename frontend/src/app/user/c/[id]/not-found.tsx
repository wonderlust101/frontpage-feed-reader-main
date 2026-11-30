// A category link that leads nowhere: deleted (perhaps in another tab), or never the reader's. It stays inside the
// shell, so the way home is right there as well as here.

import { TextLink } from '@/components/ui/text-link';
import { ACCOUNT_HOME } from '@/features/auth/redirect-target';

export default function CategoryNotFound() {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <h1 className="type-headline">This category isn’t here</h1>
            <p className="max-w-measure text-ink-2">It may have been deleted, or the link is wrong. Any feeds it had are in Uncategorized.</p>
            <TextLink href={ACCOUNT_HOME} standalone className="self-start text-ui">
                Go to All items
            </TextLink>
        </div>
    );
}
