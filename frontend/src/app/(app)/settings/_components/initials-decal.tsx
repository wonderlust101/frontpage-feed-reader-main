// The reader's initials on a Lemon disc, its top-right edge curling up as paper. Whoever draws it places it and sets
// --sheet-edge, its outline.

export function InitialsDecal({ initials }: { initials: string }) {
    return (
        <svg viewBox="0 0 120 120">
            <path d="M73.98 7.84A54 54 0 1 0 113.79 64.71Z" fill="var(--color-field-lemon)" stroke="var(--sheet-edge)" strokeWidth={3.5} strokeLinejoin="round" />
            <path d="M73.98 7.84Q73.2 50.77 113.79 64.71Z" fill="var(--color-paper)" stroke="var(--sheet-edge)" strokeWidth={3} strokeLinejoin="round" />
            <text x="54" y="74" textAnchor="middle" fill="var(--color-on-field)" className="font-display font-bold" fontSize={40} letterSpacing={-1}>
                {initials}
            </text>
        </svg>
    );
}
