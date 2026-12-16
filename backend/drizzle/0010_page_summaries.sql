ALTER TABLE "feeds" ADD COLUMN "page_tagline" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "page_checked_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "items_blurb_due_idx" ON "items" USING btree ("first_seen_at" DESC NULLS LAST) WHERE "items"."summary" = '' and "items"."page_checked_at" is null and "items"."url" is not null;