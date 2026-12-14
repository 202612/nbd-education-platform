-- 0055_educator_role.sql opened up brands, brand_steps, accounts, and
-- app_users to educators (via is_staff()), but missed several things an
-- educator actually touches while "editing all modules": the quiz_questions
-- table itself, and the three storage buckets used when uploading a step's
-- video, thumbnail, or a brand's logo. Each of these still required
-- is_admin(), so an educator (e.g. Rachel) hit "new row violates row-level
-- security policy" the moment they tried to save a quiz question, and would
-- have hit an equivalent storage error uploading a video/logo/thumbnail.

drop policy if exists "admins full access to quiz_questions" on quiz_questions;
create policy "staff full access to quiz_questions" on quiz_questions for all
  using (is_staff()) with check (is_staff());

-- training-videos bucket
drop policy if exists "admins upload training videos" on storage.objects;
create policy "staff upload training videos" on storage.objects for insert
  with check (bucket_id = 'training-videos' and public.is_staff());

drop policy if exists "admins update training videos" on storage.objects;
create policy "staff update training videos" on storage.objects for update
  using (bucket_id = 'training-videos' and public.is_staff());

drop policy if exists "admins delete training videos" on storage.objects;
create policy "staff delete training videos" on storage.objects for delete
  using (bucket_id = 'training-videos' and public.is_staff());

-- brand-logos bucket
drop policy if exists "admins upload brand logos" on storage.objects;
create policy "staff upload brand logos" on storage.objects for insert
  with check (bucket_id = 'brand-logos' and public.is_staff());

drop policy if exists "admins update brand logos" on storage.objects;
create policy "staff update brand logos" on storage.objects for update
  using (bucket_id = 'brand-logos' and public.is_staff());

drop policy if exists "admins delete brand logos" on storage.objects;
create policy "staff delete brand logos" on storage.objects for delete
  using (bucket_id = 'brand-logos' and public.is_staff());

-- step-thumbnails bucket
drop policy if exists "admins upload step thumbnails" on storage.objects;
create policy "staff upload step thumbnails" on storage.objects for insert
  with check (bucket_id = 'step-thumbnails' and public.is_staff());

drop policy if exists "admins update step thumbnails" on storage.objects;
create policy "staff update step thumbnails" on storage.objects for update
  using (bucket_id = 'step-thumbnails' and public.is_staff());

drop policy if exists "admins delete step thumbnails" on storage.objects;
create policy "staff delete step thumbnails" on storage.objects for delete
  using (bucket_id = 'step-thumbnails' and public.is_staff());
