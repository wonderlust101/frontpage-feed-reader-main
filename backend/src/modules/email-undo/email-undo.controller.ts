import type { EmailUndoResponse } from '@frontpage/shared';
import { emailUndoBody } from '@frontpage/shared/requests';
import type { Database } from '../../db';
import { parseInput } from '../../lib/validation';
import type { ApiHandler } from '../../types/api-request';
import { undoEmailChange } from '../auth/auth.email-undo';

/**
 * POST /api/email-undo { token, deletesNewAccount? }: gives an account back to the address it was moved away from.
 *
 * @param db - Database to write.
 * @returns The handler; it answers with the address and a token to choose a password with; 404 `undo_link_invalid`, or 409
 * `old_email_taken` or `old_email_started`.
 */
export function undoEmailChangeController(db: Database): ApiHandler<EmailUndoResponse> {
    return async (req, res) => {
        const { token, deletesNewAccount } = parseInput(emailUndoBody, req.body);

        res.json(await undoEmailChange(db, token, deletesNewAccount));
    };
}
