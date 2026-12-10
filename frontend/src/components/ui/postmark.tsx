// Postmark: a paper-and-ink stamp link that opens the original article in a new tab. reveal="row" hides it by opacity
// (it stays in the tab order); on touch, where a row always shows it, it is drawn at 28px inside its 44px link.

interface PostmarkProps {
    href: string;
    reveal?: 'always' | 'row';
    // Opening the original counts as reading it.
    onOpen?: () => void;
}

// Keyboard focus only (:focus-visible): a click leaves focus on the link while the original opens in a new tab, and
// :focus-within would keep the stamp showing after the reader comes back.
const ROW_REVEAL =
    'opacity-0 transition-opacity group-hover/row:opacity-100 group-has-focus-visible/row:opacity-100 pointer-coarse:opacity-100 focus-visible:opacity-100';

// Ink is always the on-field (dark) ink, since the face is always paper, in both themes.
export function Postmark({ href, reveal = 'always', onOpen }: PostmarkProps) {
    return (
        <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onOpen}
            title="Open original"
            aria-label="Open original (opens in new tab)"
            className={`grid size-[42px] flex-none place-items-center rounded-[9px] pointer-coarse:size-11 [forced-color-adjust:none] ${reveal === 'row' ? ROW_REVEAL : ''}`}
        >
            <svg
                viewBox="0 0 42 42"
                fill="none"
                stroke="var(--color-on-field)"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className={reveal === 'row' ? 'size-[42px] pointer-coarse:size-7' : 'size-[42px] pointer-coarse:size-11'}
            >
                <rect x="1" y="1" width="40" height="40" rx="9" fill="var(--color-paper)" strokeWidth="1.5" />
                <rect x="5" y="5" width="32" height="32" rx="6" strokeWidth="1.5" strokeDasharray="3 3" />
                <g strokeWidth="2.4">
                    <path d="M16 26 26 16" />
                    <path d="M17.5 16H26v8.5" />
                </g>
            </svg>
        </a>
    );
}
