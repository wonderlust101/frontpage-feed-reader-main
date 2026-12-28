// "1 feed", "15 feeds".
export function feedCount(count: number): string {
    return `${count} ${count === 1 ? 'feed' : 'feeds'}`;
}
