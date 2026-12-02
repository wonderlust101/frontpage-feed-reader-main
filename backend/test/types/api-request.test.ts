// ApiRequest keeps the body and query `unknown`, so a controller can't use them before parseInput. If anyone loosens the
// type, the @ts-expect-error lines below fail the typecheck.

import { expect, test } from 'bun:test';
import type { ApiRequest } from '../../src/types/api-request';

test('a controller cannot read the body or the query before parsing them', () => {
    function readsUncheckedInput(req: ApiRequest<{ id: string }>) {
        const id: string = req.params.id;
        // @ts-expect-error: the body is unknown until parseInput has checked it.
        const name: string = req.body.name;
        // @ts-expect-error: the query is unknown too.
        const url: string = req.query.url;

        return [id, name, url];
    }

    expect(readsUncheckedInput).toBeFunction();
});
