// A count with its noun ("1 feed", "12 feeds"), as Settings' pages write their totals.

export function plural(count: number, one: string, many: string): string {
    return `${count.toLocaleString('en')} ${count === 1 ? one : many}`;
}
