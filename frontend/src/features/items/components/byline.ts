// A row's byline links, as classes: the reader's rows and cards draw them, and so do the landing's pictures of them.

// Both links are "● Name", underlined (no arrow: the underline says link); names wrap in full beside their dot. The pseudo-element
// grows the hit area to 24px (44px on touch) without adding height, and the link sits above the row's stretched title link.
// Shared with a card's feed line.
export const LINK = 'pointer-events-auto relative flex min-w-0 max-w-full items-start gap-2 rounded-tag before:absolute before:inset-x-0 before:-inset-y-[max(0px,calc(12px-0.5lh))] pointer-coarse:before:-inset-y-[max(0px,calc(22px-0.5lh))]';
export const NAME = 'min-w-0 break-words [overflow-wrap:anywhere] text-ink underline decoration-ink/35 decoration-[1.5px] underline-offset-[3px] group-hover/feed:decoration-ink group-hover/category:decoration-ink';
// A feed's name stops at about 28 characters with an ellipsis (its title tooltip has it whole), so a long publisher
// name ("Articles on Smashing Magazine — For Web Designers…") doesn't fill every row; categories keep their whole name.
export const FEED_NAME = `${NAME} max-w-[28ch] truncate pb-[0.2em]`;
