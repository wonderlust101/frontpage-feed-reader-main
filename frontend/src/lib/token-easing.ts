// The motion curves as tokens.css defines them (--ease-out, --ease-spring), read when an animation starts: Web Animations
// can't take var(), and a copy of the curve here would drift from the tokens.
export function tokenEasing(name: 'out' | 'spring'): string {
    return getComputedStyle(document.documentElement).getPropertyValue(`--ease-${name}`).trim();
}
