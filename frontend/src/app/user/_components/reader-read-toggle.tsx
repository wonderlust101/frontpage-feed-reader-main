// The reader's "Mark as unread" (keep it for later) in the byline, then "Mark as read" to undo that; its slot fits the longer
// label, so the byline never moves when it flips. Its mark is the article's state, as the list's dot: a ring once read.

interface ReaderReadToggleProps {
    isRead: boolean;
    onToggle: () => void;
}

const LABELS = ['Mark as unread', 'Mark as read'];

export function ReaderReadToggle({ isRead, onToggle }: ReaderReadToggleProps) {
    const label = isRead ? 'Mark as unread' : 'Mark as read';

    return (
        <button
            type="button"
            onClick={onToggle}
            className="inline-flex min-h-[42px] flex-none items-center gap-2.5 rounded-control px-1 text-ui font-medium text-ink underline decoration-[1.5px] underline-offset-4 hover:decoration-[3px] pointer-coarse:min-h-11"
        >
            <span aria-hidden="true" className={`size-2.5 flex-none rounded-full ${isRead ? 'shadow-[inset_0_0_0_1.5px_var(--color-ink)]' : 'bg-ink'}`} />
            <span className="grid">
                {LABELS.map((text) => (
                    <span key={text} aria-hidden={text !== label} className={`col-start-1 row-start-1 ${text === label ? '' : 'invisible'}`}>
                        {text}
                    </span>
                ))}
            </span>
        </button>
    );
}
