DROP INDEX "items_feed_id_sort_at_idx";--> statement-breakpoint
DROP INDEX "items_feed_id_first_seen_at_idx";--> statement-breakpoint
CREATE INDEX "items_feed_id_sort_at_idx" ON "items" USING btree ("feed_id","sort_at" DESC NULLS FIRST,"id" DESC NULLS FIRST,"first_seen_at");--> statement-breakpoint
CREATE INDEX "items_feed_id_first_seen_at_idx" ON "items" USING btree ("feed_id","first_seen_at","id");