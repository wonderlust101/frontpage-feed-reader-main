// The one name readers see for the home page (/all); code still calls its scope 'all'.

export const HOME_NAME = 'Front Page';

// The words search also finds it by: what it was called before, and what it holds.
export const HOME_KEYWORDS = ['all items', 'feeds'];

// "on Front Page", "in Science". A category a reader names "Front Page" reads "on" too.
export function inList(name: string): string {
    return `${name === HOME_NAME ? 'on' : 'in'} ${name}`;
}
