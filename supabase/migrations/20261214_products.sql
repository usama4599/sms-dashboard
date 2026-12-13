-- ============================================================================
-- Products migration (2026-12-14)
-- Run this in the Supabase SQL Editor BEFORE deploying the new frontend.
--
-- What it does:
--   1. claimed_numbers gets a `service` column (backfilled from stock).
--   2. Stock table (phone_numbers) becomes admin-only readable, so a
--      logged-in user can no longer read credentials before buying.
--   3. get_product_stock()  — safe stock counts/prices for users.
--   4. buy_product()        — atomic buy: check balance, deduct credits,
--                             reveal the credential only after payment.
--   5. admin_bulk_add_products() — admin stock upload, one line per item.
-- ============================================================================

-- 0. Allow the 8 product services (live constraint only allowed
--    'facebook' and 'usa_virtual') -------------------------------------------
alter table public.phone_numbers
  drop constraint if exists phone_numbers_service_check;

alter table public.phone_numbers
  add constraint phone_numbers_service_check check (service in (
    'facebook_simple_ids', 'fb_verified_ids', 'fb_confirm_location_ids',
    'usa_virtual', 'usa_physical_numbers', 'whatsapp_numbers',
    'tiktok_numbers', 'gmail_ids'
  ));

-- 1. Service on claimed rows -------------------------------------------------
alter table public.claimed_numbers
  add column if not exists service text;

update public.claimed_numbers c
set service = p.service
from public.phone_numbers p
where p.id = c.phone_number_id
  and c.service is null;

-- 2. Lock the stock table to admins ------------------------------------------
alter table public.phone_numbers enable row level security;

drop policy if exists "Anyone authenticated can view available numbers"
  on public.phone_numbers;
drop policy if exists "Only admins can view numbers"
  on public.phone_numbers;

create policy "Only admins can view numbers"
  on public.phone_numbers for select
  using (public.is_admin());

-- 3. Safe stock view for users (counts + prices only, no credentials) --------
create or replace function public.get_product_stock()
returns table (service text, cost integer, available_count bigint)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  return query
  select p.service, p.cost, count(*)::bigint
  from public.phone_numbers p
  where p.status = 'available'
    and p.service in (
      'facebook_simple_ids', 'fb_verified_ids', 'fb_confirm_location_ids',
      'usa_virtual', 'usa_physical_numbers', 'whatsapp_numbers',
      'tiktok_numbers', 'gmail_ids'
    )
  group by p.service, p.cost
  order by p.service, p.cost;
end;
$$;

-- 4. Atomic buy ---------------------------------------------------------------
create or replace function public.buy_product(p_service text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id  uuid := auth.uid();
  v_item     record;
  v_credits  integer;
  v_claim_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if p_service not in (
    'facebook_simple_ids', 'fb_verified_ids', 'fb_confirm_location_ids',
    'usa_virtual', 'usa_physical_numbers', 'whatsapp_numbers',
    'tiktok_numbers', 'gmail_ids'
  ) then
    raise exception 'Unknown product';
  end if;

  -- Lock the buyer row so the balance cannot race.
  select credits into v_credits
  from public.users
  where id = v_user_id
  for update;

  if v_credits is null then
    raise exception 'User profile not found';
  end if;

  -- Cheapest available item first; skip locked rows so two buyers
  -- can never receive the same credential.
  select * into v_item
  from public.phone_numbers
  where status = 'available'
    and service = p_service
  order by cost asc, created_at asc
  limit 1
  for update skip locked;

  if v_item is null then
    raise exception 'Out of stock';
  end if;

  if v_credits < v_item.cost then
    raise exception 'Insufficient credits';
  end if;

  update public.users
  set credits = credits - v_item.cost
  where id = v_user_id;

  update public.phone_numbers
  set status = 'claimed'
  where id = v_item.id;

  insert into public.claimed_numbers
    (user_id, phone_number_id, number, cost_paid, service)
  values
    (v_user_id, v_item.id, v_item.number, v_item.cost, p_service)
  returning id into v_claim_id;

  insert into public.credit_transactions (user_id, amount, type, description)
  values (v_user_id, -v_item.cost, 'claim_deduct', 'Purchased ' || p_service);

  return json_build_object(
    'success',    true,
    'claim_id',   v_claim_id,
    'service',    p_service,
    'credential', v_item.number,
    'cost_paid',  v_item.cost
  );
end;
$$;

-- 5. Admin bulk stock upload --------------------------------------------------
create or replace function public.admin_bulk_add_products(
  p_items   text[],
  p_service text,
  p_cost    integer
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item     text;
  v_inserted integer := 0;
  v_total    integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if p_service not in (
    'facebook_simple_ids', 'fb_verified_ids', 'fb_confirm_location_ids',
    'usa_virtual', 'usa_physical_numbers', 'whatsapp_numbers',
    'tiktok_numbers', 'gmail_ids'
  ) then
    raise exception 'Unknown product';
  end if;

  if p_cost is null or p_cost <= 0 then
    raise exception 'Cost must be a positive number';
  end if;

  foreach v_item in array p_items loop
    v_item := btrim(v_item);
    if v_item = '' then
      continue;
    end if;
    v_total := v_total + 1;
    insert into public.phone_numbers (number, service, country, cost, status)
    values (v_item, p_service, 'US', p_cost, 'available')
    on conflict (number) do nothing;
    if found then
      v_inserted := v_inserted + 1;
    end if;
  end loop;

  return json_build_object(
    'inserted',   v_inserted,
    'duplicates', v_total - v_inserted
  );
end;
$$;

-- Permissions -----------------------------------------------------------------
revoke execute on function public.get_product_stock() from public, anon;
revoke execute on function public.buy_product(text) from public, anon;
revoke execute on function public.admin_bulk_add_products(text[], text, integer)
  from public, anon;

grant execute on function public.get_product_stock() to authenticated;
grant execute on function public.buy_product(text) to authenticated;
grant execute on function public.admin_bulk_add_products(text[], text, integer)
  to authenticated;

-- Retire the old claim/bulk RPCs so they cannot bypass the new flow ----------
revoke execute on function public.claim_phone_numbers_bulk(text, text, integer)
  from public, anon, authenticated;
revoke execute on function public.claim_phone_number(text)
  from public, anon, authenticated;
revoke execute on function public.admin_bulk_add_numbers(text[], text, text, integer)
  from public, anon, authenticated;
