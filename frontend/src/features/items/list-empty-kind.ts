// `caught-up`: the "Unread" filter is on and nothing is unread. `quiet`: a guest's feed with nothing in the 30 days guest
// pages show.
export type EmptyKind = 'no-feeds' | 'empty-category' | 'all-filed' | 'waiting' | 'caught-up' | 'quiet';
