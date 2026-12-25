// A retry that fails can come back in a blink: its busy label holds this long, long enough to read.
export const MIN_BUSY_MS = 600;

// Settles as `work` does, but never sooner than that.
export async function busyAtLeast<T>(work: Promise<T>): Promise<T> {
    await Promise.allSettled([work, new Promise((resolve) => setTimeout(resolve, MIN_BUSY_MS))]);

    return work;
}
