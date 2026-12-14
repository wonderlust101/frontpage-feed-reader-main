// A sentence names up to this many (in a toast or a dialog); past it, it counts them.
export const MAX_NAMED = 3;

// How long a name another wrote (an article's or a feed's title) may run in a toast before it is cut.
const SHORT_NAME_MAX = 48;

// That name cut at a word break before the limit, ending in "…", so a long title doesn't fill the toast. Show it with the
// whole name for screen readers (the toast's `spoken`).
export function shortName(name: string): string {
    if (name.length <= SHORT_NAME_MAX)
        return name;

    const cut = name.slice(0, SHORT_NAME_MAX);
    const wordEnd = cut.lastIndexOf(' ');

    return `${(wordEnd > 0 ? cut.slice(0, wordEnd) : cut).trimEnd()}…`;
}

// "Design", "Design and Music", "Design, Music and Trips".
export function joinNames(names: string[]): string {
    if (names.length < 2)
        return names.join('');

    return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
