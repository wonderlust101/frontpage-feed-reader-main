// A page is a frame, maybe the section tabs, then <Suspense> around the part that reads the request; this runs that part
// and answers what it renders (or throws what it throws: a redirect's digest, notFound).

import type { ReactElement, ReactNode } from 'react';

type Part = ReactElement<{ children: ReactElement }, (props: object) => Promise<ReactNode>>;

export function renderPageBody(page: ReactElement): Promise<ReactNode> {
    const frame = page as ReactElement<{ children: ReactElement | ReactElement[] }>;
    const suspense = [frame.props.children].flat().at(-1) as ReactElement<{ children: Part }>;
    const inner = suspense.props.children;

    return inner.type(inner.props);
}
