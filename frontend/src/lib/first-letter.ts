// The first letter of a name as a reader sees it, upper-cased, for a tile or a dot: an emoji stays whole, where charAt(0)
// takes half of it. '' for a name of only spaces.

const LETTERS = new Intl.Segmenter();

export function firstLetter(name: string): string {
    const [first] = LETTERS.segment(name.trim());

    return first?.segment.toUpperCase() ?? '';
}
