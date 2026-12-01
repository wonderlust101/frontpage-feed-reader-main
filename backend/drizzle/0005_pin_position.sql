ALTER TABLE "categories" ADD COLUMN "pin_position" integer;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "pin_position" integer;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_pin_position_check" CHECK ("categories"."pin_position" >= 0);--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_pin_position_check" CHECK ("subscriptions"."pin_position" >= 0);