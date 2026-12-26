// The reader's initials on a Lemon disc, its top-right edge curling up as paper. Whoever draws it places it and sets
// --sheet-edge, its outline.

// Two initials with an M, a W or anything not Latin (李小, an emoji) would run into the curl at the usual size.
const WIDE_PAIR = /^(?=..).*(?:[MW]|[^\p{Script=Latin}\d])/u;

export function InitialsDecal({ initials }: { initials: string }) {
    const isWide = WIDE_PAIR.test(initials);

    return (
        <svg viewBox="0 0 120 120">
            <path d="M73.98 7.84A54 54 0 1 0 113.79 64.71Z" fill="var(--color-field-lemon)" stroke="var(--sheet-edge)" strokeWidth={3.5} strokeLinejoin="round" />
            <path d="M73.98 7.84Q73.2 50.77 113.79 64.71Z" fill="var(--color-paper)" stroke="var(--sheet-edge)" strokeWidth={3} strokeLinejoin="round" />
            <text x="54" y={isWide ? 71 : 74} textAnchor="middle" fill="var(--color-on-field)" className="font-display font-bold" fontSize={isWide ? 32 : 40} letterSpacing={-1}>
                {initials}
            </text>
        </svg>
    );
}
