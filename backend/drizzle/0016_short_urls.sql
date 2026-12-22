-- Shorter addresses (FRR-113): a slug per category and subscription, a short id per item. Existing rows are filled here,
-- in the same transaction, so the columns can be required at once. Migrate while no feed refresh runs (row locks on items).
ALTER TABLE "items" ADD COLUMN "short_id" text;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "slug" text;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "slug" text;--> statement-breakpoint
-- VOLATILE runs it once per row; a plain subquery could run once and give every item the same id. A clash (about 1 in
-- 6 million at 6,000 items) fails the unique index below and rolls the whole migration back: run it again.
CREATE FUNCTION frontpage_short_id() RETURNS text LANGUAGE sql VOLATILE AS $$
    SELECT string_agg(substr('123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz', 1 + floor(random() * 58)::int, 1), '')
    FROM generate_series(1, 8)
$$;--> statement-breakpoint
UPDATE "items" SET "short_id" = frontpage_short_id();--> statement-breakpoint
-- slugify() from packages/shared, near enough: a long name is cut at 60 characters, not at a word.
CREATE FUNCTION frontpage_slug(name text, fallback text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT coalesce(nullif(rtrim(left(trim(BOTH '-' FROM regexp_replace(lower(regexp_replace(normalize(name, NFKD), '[\u0300-\u036f]', '', 'g')), '[^a-z0-9]+', '-', 'g')), 60), '-'), ''), fallback)
$$;--> statement-breakpoint
-- First come keeps the plain slug (sidebar order, then follow order); later clashes get -2, -3 ….
-- "uncategorized" stays free for the virtual Uncategorized page.
DO $$
DECLARE
    r record;
    candidate text;
    n integer;
BEGIN
    FOR r IN SELECT id, user_id, frontpage_slug(name, 'category') AS base FROM categories ORDER BY user_id, position, id LOOP
        candidate := r.base;
        n := 1;
        WHILE candidate = 'uncategorized' OR EXISTS (SELECT 1 FROM categories WHERE user_id = r.user_id AND slug = candidate) LOOP
            n := n + 1;
            candidate := r.base || '-' || n;
        END LOOP;
        UPDATE categories SET slug = candidate WHERE id = r.id;
    END LOOP;

    FOR r IN
        SELECT s.id, s.user_id, frontpage_slug(coalesce(s.custom_title, f.title), 'feed') AS base
        FROM subscriptions s JOIN feeds f ON f.id = s.feed_id
        ORDER BY s.user_id, s.created_at, s.id
    LOOP
        candidate := r.base;
        n := 1;
        WHILE EXISTS (SELECT 1 FROM subscriptions WHERE user_id = r.user_id AND slug = candidate) LOOP
            n := n + 1;
            candidate := r.base || '-' || n;
        END LOOP;
        UPDATE subscriptions SET slug = candidate WHERE id = r.id;
    END LOOP;
END $$;--> statement-breakpoint
DROP FUNCTION frontpage_short_id();--> statement-breakpoint
DROP FUNCTION frontpage_slug(text, text);--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "short_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "subscriptions" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_short_id_check" CHECK ("items"."short_id" ~ '^[1-9A-HJ-NP-Za-km-z]{8}$');--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_slug_check" CHECK ("categories"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length("categories"."slug") <= 64);--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_slug_check" CHECK ("subscriptions"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length("subscriptions"."slug") <= 64);--> statement-breakpoint
CREATE UNIQUE INDEX "items_short_id_unique" ON "items" USING btree ("short_id");--> statement-breakpoint
CREATE UNIQUE INDEX "categories_user_id_slug_unique" ON "categories" USING btree ("user_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "subscriptions_user_id_slug_unique" ON "subscriptions" USING btree ("user_id","slug");
