// How often a feed posts, in words, from how many new articles it brought in the last 7 days.

export function paceOf(lastWeek: number): string {
    if (lastWeek >= 7)
        return about(Math.round(lastWeek / 7), 'day');

    return lastWeek >= 1 ? about(lastWeek, 'week') : 'Now and then';
}

function about(articles: number, unit: 'day' | 'week'): string {
    return `About ${articles} ${articles === 1 ? 'article' : 'articles'} a ${unit}`;
}
