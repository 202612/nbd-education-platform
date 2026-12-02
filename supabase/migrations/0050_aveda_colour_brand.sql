-- Adds "Aveda Colour" as its own brand, separate from the regular Aveda
-- catalog listing (same split pattern as Kevin Murphy / Kevin Murphy
-- Colour and Eleven Australia / Eleven Australia Colour). Reuses Aveda's
-- existing logo, since it's the same brand's colour range, not a new
-- logo. brandHeaderPhoto() in the app already branches on the "colour"
-- substring in the name to pick the right header photo — no code change
-- needed beyond this row existing.
insert into brands (name, tagline, logo_url)
select 'Aveda Colour', 'Full Spectrum demi-permanent colour', logo_url
from brands
where name ilike 'aveda'
  and not exists (select 1 from brands where name ilike 'aveda colour');
