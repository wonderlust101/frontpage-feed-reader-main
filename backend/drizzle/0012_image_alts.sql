DROP INDEX "items_blurb_due_idx";--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "has_undescribed_images" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "image_alts" jsonb;--> statement-breakpoint
CREATE INDEX "items_blurb_due_idx" ON "items" USING btree ("first_seen_at" DESC NULLS LAST) WHERE ("items"."summary" = '' or "items"."has_undescribed_images") and "items"."page_checked_at" is null and "items"."url" is not null;