ALTER TABLE "items" ADD COLUMN "is_link_only" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "discussion_url" text;