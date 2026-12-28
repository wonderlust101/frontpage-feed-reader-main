// How often a feed posts, in words, from how many new articles it brought in the last 7 days.

// `isShort`: "About 2 a day", for a row that already says it is a feed.
export function paceOf(lastWeek: number, { isShort = false } = {}): string {
    if (lastWeek >= 7)
        return about(Math.round(lastWeek / 7), 'day', isShort);

    return lastWeek >= 1 ? about(lastWeek, 'week', isShort) : 'Now and then';
}

function about(articles: number, unit: 'day' | 'week', isShort: boolean): string {
    const noun = articles === 1 ? 'article ' : 'articles ';

    return `About ${articles} ${isShort ? '' : noun}a ${unit}`;
}
