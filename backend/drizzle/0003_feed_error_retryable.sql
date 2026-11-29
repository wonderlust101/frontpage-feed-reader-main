ALTER TABLE "feeds" ADD COLUMN "last_error_retryable" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Back-fill feeds already failing, by isRetryableStatus (5xx, 408, 429) plus the codes without a status, frozen here.
-- A `network` error is assumed temporary: the code alone can't say, and the next real failure overwrites the guess.
UPDATE "feeds" SET "last_error_retryable" = true
WHERE "last_error_code" IS NOT NULL
  AND ("last_error_code" IN ('timeout', 'network') OR "last_error_status" >= 500 OR "last_error_status" IN (408, 429));
