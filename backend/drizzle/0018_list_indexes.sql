-- Built beside the old ones, so lists can be read meanwhile: dropping first would lock every reader out until it's done.
CREATE INDEX "items_feed_id_sort_at_idx_new" ON "items" USING btree ("feed_id","sort_at" DESC NULLS FIRST,"id" DESC NULLS FIRST,"first_seen_at");--> statement-breakpoint
CREATE INDEX "items_feed_id_first_seen_at_idx_new" ON "items" USING btree ("feed_id","first_seen_at","id");--> statement-breakpoint
DROP INDEX "items_feed_id_sort_at_idx";--> statement-breakpoint
DROP INDEX "items_feed_id_first_seen_at_idx";--> statement-breakpoint
ALTER INDEX "items_feed_id_sort_at_idx_new" RENAME TO "items_feed_id_sort_at_idx";--> statement-breakpoint
ALTER INDEX "items_feed_id_first_seen_at_idx_new" RENAME TO "items_feed_id_first_seen_at_idx";
