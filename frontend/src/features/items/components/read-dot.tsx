// An article's read state as a mark, never a control: the logo's filled ink dot while unread, nothing once read (its slot
// stays, so nothing moves). Marking read or unread is the row's menu, the reader, and opening it.

export function ReadDot({ isRead }: { isRead: boolean }) {
    return <span aria-hidden="true" data-read={isRead || undefined} className="read-dot" />;
}
