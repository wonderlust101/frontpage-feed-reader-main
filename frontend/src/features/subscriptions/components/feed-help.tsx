// "How to find one?" at the end of the no-feed error, "What works?" at the end of a refused address, and the help each opens
// under the address: the one place the form grows on its own errors, and only when asked.

interface FeedHelpToggleProps {
    label: string;
    isOpen: boolean;
    onToggle: () => void;
    // The help's id.
    controls: string;
}

// Underlined in the error's own colour, with a hit area 24px or more tall that doesn't change the line.
export function FeedHelpToggle({ label, isOpen, onToggle, controls }: FeedHelpToggleProps) {
    return (
        <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={controls}
            onClick={onToggle}
            className="relative rounded-sm underline decoration-1 underline-offset-2 after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] hover:decoration-2"
        >
            {label}
        </button>
    );
}

// `site`: the host typed, opened in a new tab to look for its feed link while the dialog waits for the paste.
export function FeedHelp({ id, site }: { id: string; site: string | null }) {
    return (
        <p id={id} className="mt-2 text-meta text-pretty text-ink-2">
            Look for an RSS or Atom icon, or a link that says “Feed” or “RSS”. It’s often at the bottom of the page. Copy that link
            and paste it here. Some sites don’t have a feed.
            {site && (
                <>
                    {' '}
                    <a
                        href={`https://${site}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold wrap-anywhere text-ink underline decoration-1 underline-offset-2 hover:decoration-2"
                    >
                        Open {site} ↗<span className="sr-only"> (opens in a new tab)</span>
                    </a>
                </>
            )}
        </p>
    );
}

export function AddressHelp({ id }: { id: string }) {
    return (
        <p id={id} className="mt-2 text-meta text-pretty text-ink-2">
            Try a site anyone can visit, like <strong className="font-semibold text-ink">example.com</strong>. Addresses that only work on your home or office network won’t open.
        </p>
    );
}
