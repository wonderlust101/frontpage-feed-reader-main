// An article's read state and its switch in one: a filled ink dot while unread, an empty ring once read. Pressing it
// flips the state. Its halo shows it can be pressed; a read row's ring shows only on hover, focus and touch.

interface ReadDotProps {
    // The article's title, in the dot's name, so each dot says which article it marks.
    title: string;
    isRead: boolean;
    onToggle: () => void;
}

// A fixed name with aria-pressed, so a screen reader hears "Unread: <title>, pressed" and what pressing changes.
export function ReadDot({ title, isRead, onToggle }: ReadDotProps) {
    return (
        <button
            type="button"
            aria-label={`Unread: ${title}`}
            aria-pressed={!isRead}
            title={isRead ? 'Mark as unread' : 'Mark as read'}
            data-read={isRead || undefined}
            onClick={onToggle}
            className="read-dot"
        >
            <span aria-hidden="true" className="read-dot-mark" />
        </button>
    );
}
