import { spyOn } from 'bun:test';
import { logger } from '../../src/config/logger';

/** What a test saw: each logger call and each console call, as the terminal would show it. */
export interface RecordedOutput {
    logged: string[];
    printed: string[];
}

const LOGGER_LEVELS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'] as const;
const CONSOLE_LEVELS = ['debug', 'info', 'log', 'warn', 'error'] as const;

/**
 * Records everything the logger and the console are given until `mock.restore()`, and prints none of it.
 *
 * @returns The two lists, filled in as calls happen: `logged` (the logger) and `printed` (straight to the console).
 */
export function recordOutput(): RecordedOutput {
    const output: RecordedOutput = { logged: [], printed: [] };

    for (const level of LOGGER_LEVELS)
        spyOn(logger, level).mockImplementation(((...args: unknown[]) => output.logged.push(toText(args))) as never);

    for (const level of CONSOLE_LEVELS)
        spyOn(console, level).mockImplementation((...args: unknown[]) => output.printed.push(toText(args)));

    return output;
}

/**
 * One call's arguments as one line of text.
 *
 * @param args - The arguments.
 * @returns Each argument as Bun prints it, joined by spaces.
 */
function toText(args: unknown[]): string {
    return args.map((arg) => Bun.inspect(arg)).join(' ');
}
