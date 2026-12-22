// URL-safe names for category and feed addresses (/category/tech-news). Pure string work, so it runs in both apps.

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// slugify stops at 60, leaving room for a -2, -3 … suffix when two names give the same slug.
export const SLUG_MAX_LENGTH = 64;
const SLUG_BASE_LENGTH = 60;

/** Lowercase ASCII words joined by single dashes ("Bon Appétit" → "bon-appetit"); `fallback` when nothing is left. */
export function slugify(text: string, fallback: string): string {
    const slug = text
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

    if (slug.length <= SLUG_BASE_LENGTH)
        return slug || fallback;

    const cut = slug.slice(0, SLUG_BASE_LENGTH);
    // Cut at a word boundary unless the next character already is one, or there is none.
    const atWord = slug[SLUG_BASE_LENGTH] === '-' || !cut.includes('-') ? cut : cut.slice(0, cut.lastIndexOf('-'));

    return atWord.replace(/-$/, '');
}
