// The reader's "Mark unread" (keep it for later) in the byline, then "Mark read" to undo that; its slot fits the longer
// label, so the byline never moves when it flips. Its mark is the list's read dot: a ring to come back to, a dot read.

interface ReaderReadToggleProps {
    isRead: boolean;
    onToggle: () => void;
}

const LABELS = ['Mark unread', 'Mark read'];

export function ReaderReadToggle({ isRead, onToggle }: ReaderReadToggleProps) {
    const label = isRead ? 'Mark unread' : 'Mark read';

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
