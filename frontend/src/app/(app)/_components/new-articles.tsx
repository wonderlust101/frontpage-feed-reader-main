// The new articles button on a reader's list, when there is something for it to show.

import { NewArticlesButton } from '@/features/items/components/new-articles-button';
import { useNewArticles } from '../_hooks/use-new-articles';
import type { ListTopProps } from './list-frame';

export function NewArticles({ scope, unreadOnly, titleRef }: ListTopProps) {
    const { news, isBack, show, dismiss } = useNewArticles(scope, unreadOnly, titleRef);

    return news && <NewArticlesButton news={news} isBack={isBack} onShow={show} onDismiss={dismiss} />;
}
