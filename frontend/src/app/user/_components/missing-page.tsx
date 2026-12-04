// What a reader page shows when its link leads nowhere: what's missing, why it may be, and the way home.

import { TextLink } from '@/components/ui/text-link';
import { READER_HOME } from '@/lib/routes';

export function MissingPage({ title, body }: { title: string; body: string }) {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <h1 className="type-headline">{title}</h1>
            <p className="max-w-measure text-ink-2">{body}</p>
            <TextLink href={READER_HOME} standalone className="self-start text-ui">
                Go to All items
            </TextLink>
        </div>
    );
}
