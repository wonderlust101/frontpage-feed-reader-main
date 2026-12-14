-- A feed that wrote its title twice over ("Design MilkDesign Milk") keeps one copy, by the rule normalize.ts now applies on
-- every full fetch: the two halves match and the phrase has a space, so a name like "BonBon" stays whole. A feed whose
-- server answers 304 never re-saves its title, so the stored ones are repaired here once.
UPDATE "feeds"
SET "title" = left("title", length("title") / 2)
WHERE length("title") % 2 = 0
  AND left("title", length("title") / 2) = right("title", length("title") / 2)
  AND strpos(left("title", length("title") / 2), ' ') > 0;
