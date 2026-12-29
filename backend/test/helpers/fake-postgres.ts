import net from 'node:net';

/** What the fake database does with a `begin`, or with everything once `silent`. */
type Behaviour = 'answer' | 'drop at begin' | 'drop after begin' | 'silent';

/**
 * Starts the smallest server that `pg` takes for Postgres: it says yes to every query, and drops connections or stops
 * answering when told to, which PGlite can't do.
 *
 * @returns Its URL, `behave()` to change what it does from now on, and `stop`.
 */
export async function startFakePostgres() {
    let behaviour: Behaviour = 'answer';
    const ready = message('Z', Buffer.from('I'));
    const done = (tag: string) => Buffer.concat([message('C', Buffer.from(`${tag}\0`)), ready]);
    const server = net.createServer((socket) => {
        let isStarted = false;

        socket.on('error', () => {});
        socket.on('data', (data) => {
            if (!isStarted) {
                isStarted = true;
                socket.write(Buffer.concat([message('R', Buffer.from([0, 0, 0, 0])), ready]));

                return;
            }

            const isBegin = data.subarray(5).toString().startsWith('begin');

            if (behaviour === 'silent')
                return;

            if (isBegin && behaviour === 'drop at begin') {
                socket.destroy();

                return;
            }

            socket.write(done(isBegin ? 'BEGIN' : 'SELECT 0'));

            if (isBegin && behaviour === 'drop after begin')
                setTimeout(() => socket.destroy(), 5);
        });
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    return {
        url: `postgres://reader:secret@127.0.0.1:${(server.address() as net.AddressInfo).port}/frontpage`,
        behave: (next: Behaviour) => {
            behaviour = next;
        },
        stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
    };
}

/**
 * One message in Postgres's wire format.
 *
 * @param type - Its one-letter type.
 * @param body - What it holds.
 * @returns The bytes.
 */
function message(type: string, body: Buffer): Buffer {
    const head = Buffer.alloc(5);

    head.write(type, 0);
    head.writeInt32BE(4 + body.length, 1);

    return Buffer.concat([head, body]);
}
