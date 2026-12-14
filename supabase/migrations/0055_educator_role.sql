-- Educator accounts: a second, restricted admin tier. Educators get an
-- admin-style dashboard (Overview, Customers, Brands & modules, Approvals)
-- but not Budget, Design, Security, Webinars, Certificates, or the AI
-- assistant. The restriction has to hold at the database layer, not just
-- be a hidden tab in the UI — someone could otherwise just call the API
-- directly.

alter table admins add column if not exists role text not null default 'admin'
  check (role in ('admin', 'educator'));

-- is_admin() now means "full admin specifically" — before this, any row in
-- `admins` made is_admin() true, so without this change adding educator
-- rows to the same table would have silently made them full admins too.
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where auth_id = auth.uid() and role = 'admin')
$$;

-- is_staff() means "admin OR educator" — used only on the four tables
-- educators need the same full access to as Chloe already has. Everything
-- else in the app stays is_admin()-only, unchanged.
create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where auth_id = auth.uid())
$$;

grant execute on function is_staff() to authenticated;

drop policy if exists "admins full access to brands" on brands;
create policy "staff full access to brands" on brands for all
  using (is_staff()) with check (is_staff());

drop policy if exists "admins full access to brand_steps" on brand_steps;
create policy "staff full access to brand_steps" on brand_steps for all
  using (is_staff()) with check (is_staff());

drop policy if exists "admins full access to accounts" on accounts;
create policy "staff full access to accounts" on accounts for all
  using (is_staff()) with check (is_staff());

drop policy if exists "admins full access to app_users" on app_users;
create policy "staff full access to app_users" on app_users for all
  using (is_staff()) with check (is_staff());

-- resolve_login() now tells an educator apart from a full admin, so the
-- frontend can render the cut-down dashboard. The "view as customer"
-- branch above this in the function is untouched — it's keyed off
-- admins.view_as_app_user_id, which educators will never have set, since
-- admin_set_view_as (0019_admin_view_as_customer.sql) stays is_admin()-only.
create or replace function resolve_login()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := auth.jwt() ->> 'email';
  v_uid uuid := auth.uid();
  v_admin admins;
  v_user app_users;
  v_account accounts;
  found_admin boolean := false;
  found_user boolean := false;
begin
  if v_uid is null then
    return jsonb_build_object('kind', 'unauthenticated');
  end if;

  select * into v_admin from admins where auth_id = v_uid;
  found_admin := found;
  if not found_admin and v_email is not null then
    select * into v_admin from admins where email = v_email and auth_id is null;
    if found then
      update admins set auth_id = v_uid where id = v_admin.id;
      found_admin := true;
    end if;
  end if;

  if found_admin and v_admin.view_as_app_user_id is not null then
    select * into v_user from app_users where id = v_admin.view_as_app_user_id;
    if found then
      select * into v_account from accounts where id = v_user.account_id;
      return jsonb_build_object(
        'kind', 'customer',
        'admin_testing', true,
        'admin_name', v_admin.name,
        'user', jsonb_build_object('id', v_user.id, 'name', v_user.name, 'email', v_user.email, 'role', v_user.role, 'account_id', v_user.account_id),
        'account', jsonb_build_object(
          'id', v_account.id, 'company_name', v_account.company_name, 'customer_number', v_account.customer_number,
          'main_contact_name', v_account.main_contact_name, 'main_contact_email', v_account.main_contact_email,
          'status', v_account.status, 'approved_brand_ids', v_account.approved_brand_ids, 'is_demo', v_account.is_demo
        )
      );
    end if;
    update admins set view_as_app_user_id = null where id = v_admin.id;
  end if;

  if found_admin then
    return jsonb_build_object(
      'kind', case when v_admin.role = 'educator' then 'educator' else 'admin' end,
      'admin', jsonb_build_object('id', v_admin.id, 'name', v_admin.name, 'email', v_admin.email, 'role', v_admin.role)
    );
  end if;

  select * into v_user from app_users where auth_id = v_uid;
  found_user := found;
  if not found_user and v_email is not null then
    select * into v_user from app_users where email = v_email and auth_id is null;
    if found then
      update app_users set auth_id = v_uid where id = v_user.id;
      found_user := true;
    end if;
  end if;
  if found_user then
    select * into v_account from accounts where id = v_user.account_id;
    return jsonb_build_object(
      'kind',
      case
        when v_user.status = 'pending' then 'staff_pending'
        when v_account.status = 'approved' then 'customer'
        else 'pending'
      end,
      'user', jsonb_build_object('id', v_user.id, 'name', v_user.name, 'email', v_user.email, 'role', v_user.role, 'account_id', v_user.account_id),
      'account', jsonb_build_object(
        'id', v_account.id, 'company_name', v_account.company_name, 'customer_number', v_account.customer_number,
        'main_contact_name', v_account.main_contact_name, 'main_contact_email', v_account.main_contact_email,
        'status', v_account.status, 'approved_brand_ids', v_account.approved_brand_ids, 'is_demo', v_account.is_demo
      )
    );
  end if;

  return jsonb_build_object('kind', 'unrecognized');
end;
$$;

-- The five named educators. auth_id stays null until each one signs in —
-- same self-linking bootstrap every admin/customer uses: they go to the
-- normal sign-in page, use "Part of a team? Create your password" with
-- this exact email, and resolve_login() links them up on first login.
insert into admins (name, email, role) values
  ('Martina Gahan', 'mar@nationalbeauty.ie', 'educator'),
  ('Rachel Mellett', 'rachelmellett@nationalbeauty.ie', 'educator'),
  ('Hannah O Flynn', 'hannah@nationalbeauty.ie', 'educator'),
  ('Sarah Jane', 'sarahjane@nationalbeauty.ie', 'educator'),
  ('Aoife Hoban', 'aoifehoban@nationalbeauty.ie', 'educator')
on conflict (email) do nothing;

-- Niamh O Regan: a second full admin, same access as Chloe (role defaults
-- to 'admin') — everything except the Budget section's own separate
-- password, which stays gated per-password rather than per-login.
insert into admins (name, email, role) values
  ('Niamh O Regan', 'niamh@nationalbeauty.ie', 'admin')
on conflict (email) do nothing;
