// The one next/link mock for the test run (Bun's mock.module lasts the whole run, so two files mocking it differently
// would break each other): every Link's props by href, the real Link still rendered, and a useLinkStatus a test sets.

import { afterEach, mock } from 'bun:test';
import RealLink from 'next/link';
import type { ComponentProps } from 'react';

export const linkProps = new Map<string, ComponentProps<typeof RealLink>>();

// What useLinkStatus answers; a test that sets it puts it back.
export const linkStatus = { pending: false };

const OriginalLink = RealLink;

afterEach(() => linkProps.clear());

mock.module('next/link', () => ({
    default: (props: ComponentProps<typeof RealLink>) => {
        linkProps.set(String(props.href), props);

        return <OriginalLink {...props} />;
    },
    useLinkStatus: () => ({ pending: linkStatus.pending }),
}));
