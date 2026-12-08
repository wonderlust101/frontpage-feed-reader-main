CREATE TABLE "feed_icons" (
	"feed_id" uuid PRIMARY KEY NOT NULL,
	"image" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "image_thumbnails" (
	"source_hash" text PRIMARY KEY NOT NULL,
	"image" "bytea" NOT NULL,
	"byte_size" integer NOT NULL,
	"last_viewed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "feeds" ADD COLUMN "icon_hash" text;--> statement-breakpoint
ALTER TABLE "feeds" ADD COLUMN "icon_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "feed_icons" ADD CONSTRAINT "feed_icons_feed_id_feeds_id_fk" FOREIGN KEY ("feed_id") REFERENCES "public"."feeds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "image_thumbnails_last_viewed_at_idx" ON "image_thumbnails" USING btree ("last_viewed_at");