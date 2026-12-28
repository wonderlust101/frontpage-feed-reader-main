// The motion curves as tokens.css defines them, read when an animation starts: Web Animations
// can't take var(), and a copy of the curve here would drift from the tokens.
const TOKENS = { out: '--ease-out', carry: '--ease-carry', spring: '--ease-spring', press: '--spring-press' } as const;

export function tokenEasing(name: keyof typeof TOKENS): string {
    return getComputedStyle(document.documentElement).getPropertyValue(TOKENS[name]).trim();
}
