-- What a reader has seen, and whether they picked a layout (FRR-67): a null layout means never picked.
ALTER TABLE "user_preferences" ALTER COLUMN "layout" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "user_preferences" ALTER COLUMN "layout" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD COLUMN "seen" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
-- Everyone who is here already: no welcome, tours or tips, except Discover's, which is new to them too. Their list stays a list.
INSERT INTO user_preferences (user_id, layout, seen)
SELECT id, 'list', ARRAY['welcome','tour-front-page','tour-article','tour-subscriptions','tip-category','tip-feed','tip-add-feed'] FROM users
ON CONFLICT (user_id) DO UPDATE SET seen = excluded.seen;
