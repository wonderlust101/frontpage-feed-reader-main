import { createSideProcess } from '../side-process';
import type { PreparedIcon, ResizeOptions } from './process';

export interface DrawingJob {
    source: Uint8Array;
    /** What to make of it; an icon without. */
    resize?: ResizeOptions;
}

type Made<Job extends DrawingJob> = Job extends { resize: ResizeOptions } ? Uint8Array : PreparedIcon | null;

// Real drawings take well under a second.
const DRAW_LIMIT_MS = 5_000;
const DRAW_MAX_MEMORY_MB = 512;

const drawer = createSideProcess<DrawingJob, unknown>(new URL('./drawings.process.ts', import.meta.url), { limitMs: DRAW_LIMIT_MS, maxMemoryMb: DRAW_MAX_MEMORY_MB });

/**
 * Does what process.ts does, in a process of its own, for an SVG and whatever isn't surely a photo: an SVG is a program,
 * and one of 700 bytes can draw for a minute. sharp's own time limit is only looked at between steps, and one step can be
 * all of it.
 *
 * @param job - The file, and the picture to make of it.
 * @returns The picture's bytes, or the icon (null when it isn't one).
 * @throws {Error} When it can't be drawn, or takes too much time or memory.
 */
export async function draw<Job extends DrawingJob>(job: Job): Promise<Made<Job>> {
    return (await drawer.run(job)) as Made<Job>;
}
