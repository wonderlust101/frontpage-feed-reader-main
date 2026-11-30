// The category rows while the reader's list loads, in the same sizes as real rows, so nothing moves when it lands.

const BAR_WIDTHS = ['w-24', 'w-30', 'w-16', 'w-22', 'w-26'];

export function CategoryRowsSkeleton() {
    return (
        <div>
            <p role="status" className="sr-only">
                Loading your categories…
            </p>
            <div aria-hidden="true" className="mx-3 my-2 h-px bg-rule-soft" />
            <ul aria-hidden="true" className="flex flex-col gap-0.5">
                {BAR_WIDTHS.map((width) => (
                    <li key={width} className="flex min-h-11 items-center gap-3 px-3 lg:min-h-10">
                        <span className="mx-[3px] size-3 flex-none rounded-full bg-skeleton" />
                        <span className={`h-2.5 rounded-full bg-skeleton ${width}`} />
                        <span className="ml-auto h-6 w-7 rounded-full bg-skeleton" />
                    </li>
                ))}
            </ul>
        </div>
    );
}
