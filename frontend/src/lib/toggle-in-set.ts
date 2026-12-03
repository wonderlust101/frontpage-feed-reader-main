// A set with `value` added, or taken out when it was there; the input set is left as it was.
export function toggleInSet<T>(set: ReadonlySet<T>, value: T): Set<T> {
    const next = new Set(set);

    if (!next.delete(value))
        next.add(value);

    return next;
}
