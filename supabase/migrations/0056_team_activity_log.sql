-- Team tab: who's on staff, when they last logged in, and a log of what
-- they do — including views, not just edits. Full-admin-only (not shown
-- to educators), same "my section" boundary as everything else.

alter table admins add column if not exists last_login_at timestamptz;

create table if not exists admin_activity (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references admins(id) on delete cascade,
  action text not null,
  detail text,
  created_at timestamptz not null default now()
);

create index if not exists admin_activity_admin_id_idx on admin_activity(admin_id);
create index if not exists admin_activity_created_at_idx on admin_activity(created_at desc);

alter table admin_activity enable row level security;

-- Full admins only — educators don't see other staff's activity, and there
-- is deliberately no insert policy at all: every write goes through
-- log_admin_activity() below, so nothing client-side can forge an entry
-- under someone else's name.
create policy "admins read activity log" on admin_activity for select
  using (is_admin());

create or replace function log_admin_activity(p_action text, p_detail text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid;
begin
  select id into v_admin_id from admins where auth_id = auth.uid();
  if v_admin_id is null then
    return; -- not staff — silently no-op rather than erroring, so a stray
            -- call can never break the screen it's logging from
  end if;
  insert into admin_activity (admin_id, action, detail) values (v_admin_id, p_action, p_detail);
end;
$$;

grant execute on function log_admin_activity(text, text) to authenticated;

-- resolve_login() redefined again, same shape as 0055_educator_role.sql's
-- version, with one addition: bump last_login_at on the admin branch —
-- but debounced to once per 30 minutes, since this RPC fires far more
-- often than "once per sign-in" (hourly token refreshes, and the "Exit
-- test mode" button calls it directly). Without the debounce, "last
-- login" would really mean "last network request", not a real sign-in.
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
    if v_admin.last_login_at is null or v_admin.last_login_at < now() - interval '30 minutes' then
      update admins set last_login_at = now() where id = v_admin.id;
    end if;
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
