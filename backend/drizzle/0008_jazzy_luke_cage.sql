ALTER TABLE "subscriptions" ADD COLUMN "layout" text;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD COLUMN "uncategorized_layout" text;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_layout_check" CHECK ("categories"."layout" in ('list', 'media', 'cards'));--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_layout_check" CHECK ("subscriptions"."layout" in ('list', 'media', 'cards'));--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_layout_check" CHECK ("user_preferences"."layout" in ('list', 'media', 'cards'));--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_uncategorized_layout_check" CHECK ("user_preferences"."uncategorized_layout" in ('list', 'media', 'cards'));