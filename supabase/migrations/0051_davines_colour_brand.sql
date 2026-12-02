-- Adds "Davines Colour" as its own brand, separate from the regular
-- Davines catalog listing (same split pattern as Kevin Murphy / Kevin
-- Murphy Colour and Aveda / Aveda Colour). Reuses Davines's existing
-- logo, since it's the same brand's colour range, not a new logo.
-- brandHeaderPhoto() in the app already branches on the "colour"
-- substring in the name to pick the right header photo — no code
-- change needed beyond this row existing.
insert into brands (name, tagline, logo_url)
select 'Davines Colour', 'The Present Time permanent colour', logo_url
from brands
where name ilike 'davines'
  and not exists (select 1 from brands where name ilike 'davines colour');
