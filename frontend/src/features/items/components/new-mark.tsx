// "New", after the time of an article Show put in the list, until it is read. Where the two don't fit on one line it drops
// under the time, without the dot between: in a wide row's narrow time column, and in a narrow card.

const DROPS = {
    // Past the read dot and its gap, at the time's start.
    column: { mark: '@min-[48em]:block @min-[48em]:pl-5.5', dot: '@min-[48em]:hidden' },
    card: { mark: '@max-[13em]:block', dot: '@max-[13em]:hidden' },
    never: { mark: '', dot: '' },
};

export function NewMark({ drops = 'never' }: { drops?: keyof typeof DROPS }) {
    return (
        <span className={`text-meta font-bold whitespace-nowrap text-ink ${DROPS[drops].mark}`}>
            <span className={DROPS[drops].dot}> · </span>
            New
        </span>
    );
}
