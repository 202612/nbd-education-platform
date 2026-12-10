-- Supabase installs pgcrypto's functions (crypt, gen_salt) into an
-- `extensions` schema, not `public` — so check_budget_password and
-- set_budget_password, which were created with `set search_path = public`,
-- couldn't actually find crypt() at call time even though the migration
-- that created them ran fine (the seed INSERT ran under the SQL editor's
-- own broader search_path, not the function's).

create or replace function check_budget_password(p_password text)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1 from budget_settings
    where password_hash = crypt(p_password, password_hash)
  );
$$;

grant execute on function check_budget_password(text) to authenticated;

create or replace function set_budget_password(p_password text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not is_admin() then
    raise exception 'Admins only';
  end if;
  update budget_settings set password_hash = crypt(p_password, gen_salt('bf'));
end;
$$;

grant execute on function set_budget_password(text) to authenticated;
