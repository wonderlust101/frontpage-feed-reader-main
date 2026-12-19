// A page that only says what happened and the way on: the reader's error page, unknown addresses and the app-wide error
// page. Pages outside the shell pass the logo (nothing else there says where the reader is) and wrap it in <main>.

import type { ReactNode } from 'react';

interface PageNoticeProps {
    title: string;
    description: string;
    logo?: ReactNode;
    children: ReactNode;
}

export function PageNotice({ title, description, logo, children }: PageNoticeProps) {
    return (
        <div className="mx-auto my-auto flex w-full max-w-md flex-col gap-4 px-gutter py-12">
            {logo}
            <h1 className="type-headline">{title}</h1>
            <p className="text-ink-2">{description}</p>
            {children}
        </div>
    );
}
