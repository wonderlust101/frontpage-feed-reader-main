// "New", after the time of an article Show put in the list, until it is read. In a wide row's narrow time column it drops
// under the time (`inColumn`), at its start: past the read dot and its gap.
export function NewMark({ inColumn = false }: { inColumn?: boolean }) {
    return (
        <span className={`text-meta font-bold whitespace-nowrap text-ink ${inColumn ? '@min-[48em]:block @min-[48em]:pl-5.5' : ''}`}>
            <span className={inColumn ? '@min-[48em]:hidden' : ''}> · </span>
            New
        </span>
    );
}
