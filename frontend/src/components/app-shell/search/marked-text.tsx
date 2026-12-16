// Text with every match of a search marked in the Lemon search highlight: the search palette's results and the
// Subscriptions rows a search found. `markClassName`: another mark where Lemon can't show (on a category's own colour).

import { matchParts } from './search-match';

export function MarkedText({ text, query, markClassName = 'bg-field-lemon text-on-field' }: { text: string; query: string; markClassName?: string }) {
    return matchParts(text, query).map((part, index) =>
        part.isMatch ? (
            <mark key={index} className={markClassName}>
                {part.text}
            </mark>
        ) : (
            part.text
        ),
    );
}
