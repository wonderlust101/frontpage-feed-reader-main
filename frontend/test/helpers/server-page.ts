// What the server sends for a component once everything it waits for has answered (async components included), as a
// document to query. For server components, which Testing Library can't render.

import type { ReactNode } from 'react';
import { renderToReadableStream } from 'react-dom/server';

export async function renderPage(component: ReactNode): Promise<HTMLElement> {
    const stream = await renderToReadableStream(component);

    await stream.allReady;

    const page = document.createElement('div');

    page.innerHTML = await new Response(stream).text();

    return page;
}
