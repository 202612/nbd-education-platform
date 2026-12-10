-- Education Budget & Invoices — a private, password-gated admin section for
-- tracking the 2027 education budget. Deliberately separate from the
-- customer-facing `brands` table: these "brands" are internal cost codes
-- (KM, ELEVEN, ASAP, Mix, BKT...) that don't match the retail brands
-- customers train on, and several of them aren't retail brands at all.
--
-- RLS on every table here is is_admin()-only, same as the rest of the admin
-- surface — but that's not the only gate. A *second*, independent password
-- (checked via check_budget_password below) guards the React-side tab
-- itself, since this is financial data Chloe wants extra-protected even
-- from other admins who might share the regular admin login.
--
-- Supabase installs pgcrypto's functions (crypt, gen_salt) into an
-- `extensions` schema, not `public`. CREATE FUNCTION resolves names in the
-- *session's* current search_path at creation time (a function's own `SET
-- search_path` only takes effect once it's running later), so without this
-- the CREATE FUNCTION statements below fail outright with "function
-- crypt(text, text) does not exist" and the whole script rolls back.
set search_path to public, extensions;

create table if not exists budget_brands (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  budget_2027 numeric not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into budget_brands (name) values
  ('KM'), ('KM Colour'), ('ELEVEN'), ('ELE Colour'), ('K18'), ('ASAP'),
  ('O Cos'), ('Color Wow'), ('Mix'), ('Davines'), ('Calecim'), ('Aveda'),
  ('Bumble'), ('Living Proof'), ('A+A'), ('GLOWWA'), ('BKT')
on conflict (name) do nothing;

create table if not exists budget_invoices (
  id uuid primary key default gen_random_uuid(),
  supplier text,
  invoice_no text,
  invoice_date date,
  po_number text,
  brand_id uuid references budget_brands(id),
  category text,
  description text,
  type text not null default 'Spend' check (type in ('Spend', 'Funds in')),
  net numeric not null default 0,
  vat numeric not null default 0,
  gross numeric not null default 0,
  vat_treatment text not null default 'Excl. VAT' check (vat_treatment in ('Excl. VAT', 'Incl. VAT', 'No VAT')),
  status text not null default 'Received' check (status in ('Received', 'Approved', 'Paid')),
  file_path text,
  added_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists budget_invoices_brand_id_idx on budget_invoices(brand_id);
create index if not exists budget_invoices_invoice_date_idx on budget_invoices(invoice_date);

create table if not exists budget_settings (
  id boolean primary key default true check (id),
  vat_rate numeric not null default 23,
  password_hash text not null
);

insert into budget_settings (id, vat_rate, password_hash)
values (true, 23, crypt('changeme', gen_salt('bf')))
on conflict (id) do nothing;

alter table budget_brands enable row level security;
alter table budget_invoices enable row level security;
alter table budget_settings enable row level security;

create policy "admins full access to budget brands" on budget_brands for all
  using (is_admin()) with check (is_admin());
create policy "admins full access to budget invoices" on budget_invoices for all
  using (is_admin()) with check (is_admin());
create policy "admins full access to budget settings" on budget_settings for all
  using (is_admin()) with check (is_admin());

-- Private bucket for the original invoice PDFs/photos — admin-only, no
-- customer-facing policy at all.
insert into storage.buckets (id, name, public)
values ('invoices', 'invoices', false)
on conflict (id) do nothing;

create policy "admins full access to invoice files" on storage.objects for all
  using (bucket_id = 'invoices' and is_admin())
  with check (bucket_id = 'invoices' and is_admin());

-- The second gate: checked from the React side before the Budget tab's
-- content renders at all. security definer so a non-admin session can't
-- even read budget_settings directly to brute-force this.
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
