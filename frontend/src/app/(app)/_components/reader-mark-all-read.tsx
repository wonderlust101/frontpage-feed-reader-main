// A reader's "Mark N as read", which leaves out the articles waiting behind the new articles button.

import { useWaitingArticles } from '../_hooks/use-new-articles';
import type { MarkReadProps } from './list-header';
import { MarkAllRead } from './mark-all-read';

export function ReaderMarkAllRead({ scope, name, unreadOnly }: MarkReadProps) {
    return <MarkAllRead scope={scope} name={name} waiting={useWaitingArticles(scope, unreadOnly)} />;
}
