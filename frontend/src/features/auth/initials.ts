// The reader's initials for the account avatar and the Settings decal: the first letters of the first two words of the name,
// or the email's first letter when the name is blank. Letters as a reader sees them, so a flag or joined emoji stays whole.

export function initialsOf(name: string, email: string): string {
    const fromName = name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => (new Intl.Segmenter().segment(word).containing(0)?.segment ?? '').toUpperCase())
        .join('');

    return fromName || email.charAt(0).toUpperCase();
}
