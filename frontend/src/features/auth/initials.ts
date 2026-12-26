// The reader's initials for the account avatar and the Settings decal: the first letters of the first two words of the name,
// or the email's first letter when the name is blank, so the circle is never empty. Array.from keeps an emoji whole.

export function initialsOf(name: string, email: string): string {
    const fromName = name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => (Array.from(word)[0] ?? '').toUpperCase())
        .join('');

    return fromName || email.charAt(0).toUpperCase();
}
