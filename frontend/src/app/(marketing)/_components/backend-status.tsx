import { connection } from 'next/server';
import { getHealth } from '@/lib/api/server';

const DB_LABEL = {
    connected: 'connected',
    error: 'error',
} as const;

// Rendered on each request, not cached.
export async function BackendStatus() {
    await connection();

    const health = await getHealth();

    return (
        <p className="text-ui text-ink-2" role="status">
            {health ? `API: online · Database: ${DB_LABEL[health.database]}` : 'API: offline'}
        </p>
    );
}
