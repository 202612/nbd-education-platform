-- Davines Colour and Aveda Colour were seeded with explanatory taglines
-- (0050/0051), which show up as extra text under the brand name on the
-- "Brands you stock" checklist during registration. Chloe wants these
-- two to show just the plain brand name, matching how the other colour
-- variants (Kevin Murphy Colour, Eleven Australia Colour) already
-- appear with no tagline.
update brands set tagline = null
where name ilike 'davines colour' or name ilike 'aveda colour';
