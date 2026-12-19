// A page is a frame around <Suspense> around the part that reads the request; this runs that part and answers what it
// renders (or throws what it throws: a redirect's digest, notFound).

import type { ReactElement, ReactNode } from 'react';

type Part = ReactElement<{ children: ReactElement }, (props: object) => Promise<ReactNode>>;

export function renderPageBody(page: ReactElement): Promise<ReactNode> {
    const frame = page as ReactElement<{ children: ReactElement<{ children: Part }> }>;
    const inner = frame.props.children.props.children;

    return inner.type(inner.props);
}
