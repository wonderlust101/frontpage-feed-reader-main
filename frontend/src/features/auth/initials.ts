// The reader's initials for the account avatar and the Settings decal: the first letters of the first two words of the name,
// or the email's first letter when the name has none. Letters as a reader sees them, so a flag or joined emoji stays whole.

// Punctuation is no initial: "(Ada)" gives A.
const INITIAL = /[\p{L}\p{N}\p{Extended_Pictographic}\p{Regional_Indicator}]/u;

export function initialsOf(name: string, email: string): string {
    const fromName = name.split(/\s+/).map(initialOf).filter(Boolean).slice(0, 2).join('');

    return fromName || email.charAt(0).toUpperCase();
}

function initialOf(word: string): string {
    const letters = Array.from(new Intl.Segmenter().segment(word), ({ segment }) => segment);

    return (letters.find((letter) => INITIAL.test(letter)) ?? '').toUpperCase();
}
