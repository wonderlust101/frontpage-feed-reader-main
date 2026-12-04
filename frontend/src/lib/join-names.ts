// A sentence names up to this many (in a toast or a dialog); past it, it counts them.
export const MAX_NAMED = 3;

// "Design", "Design and Music", "Design, Music and Trips".
export function joinNames(names: string[]): string {
    if (names.length < 2)
        return names.join('');

    return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
