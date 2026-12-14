-- Separate card per price: buyer picks a price tier, only stock at
-- exactly that price is sold. p_cost null = cheapest first (legacy).

drop function if exists public.buy_products(text, integer, integer);
drop function if exists public.buy_products(text, integer, integer, integer);

create function public.buy_products(p_service text, p_quantity integer, p_expected_total integer default null, p_cost integer default null)
returns setof public.claimed_numbers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_credits integer;
  v_total integer;
  v_found integer;
  r record;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 100 then
    raise exception 'Invalid quantity';
  end if;
  if not exists (select 1 from public.services where code = p_service and active) then
    raise exception 'Invalid service';
  end if;

  select credits into v_credits from public.users where id = v_uid for update;
  if not found then raise exception 'Profile not found'; end if;

  create temp table _picked on commit drop as
    select id, number, country, cost
    from public.phone_numbers
    where service = p_service and status = 'available'
      and (p_cost is null or cost = p_cost)
    order by cost asc, created_at asc
    limit p_quantity
    for update skip locked;

  select count(*), coalesce(sum(cost),0) into v_found, v_total from _picked;
  if v_found < p_quantity then raise exception 'Out of stock'; end if;
  if p_expected_total is not null and v_total <> p_expected_total then
    raise exception 'Price changed';
  end if;
  if v_credits < v_total then raise exception 'Insufficient credits'; end if;

  update public.users set credits = credits - v_total where id = v_uid;

  for r in select * from _picked loop
    update public.phone_numbers set status = 'claimed' where id = r.id;
    insert into public.claimed_numbers (user_id, phone_number_id, number, cost_paid, service)
    values (v_uid, r.id, r.number, r.cost, p_service);
  end loop;

  insert into public.credit_transactions (user_id, amount, type, description)
  values (v_uid, -v_total, 'claim_deduct',
          'Bought ' || p_quantity || ' x ' || p_service || ' for ' || v_total || ' credits');

  return query
    select c.* from public.claimed_numbers c
    join _picked pk on pk.id = c.phone_number_id
    where c.user_id = v_uid;
end;
$$;

revoke execute on function public.buy_products(text, integer, integer, integer) from public, anon;
grant execute on function public.buy_products(text, integer, integer, integer) to authenticated;

create or replace function public.admin_bulk_add_products(p_items text[], p_service text, p_cost integer)
returns json language plpgsql security definer set search_path = public as $$
declare v_item text; v_inserted integer := 0; v_total integer := 0;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if not exists (select 1 from public.services where code = p_service and active) then
    raise exception 'Unknown product';
  end if;
  if p_cost is null or p_cost <= 0 then raise exception 'Cost must be a positive number'; end if;
  foreach v_item in array p_items loop
    v_item := btrim(v_item);
    if v_item = '' then continue; end if;
    v_total := v_total + 1;
    insert into public.phone_numbers (number, service, country, cost, status)
    values (v_item, p_service, 'US', p_cost, 'available')
    on conflict (number) do nothing;
    if found then v_inserted := v_inserted + 1; end if;
  end loop;
  return json_build_object('inserted', v_inserted, 'duplicates', v_total - v_inserted);
end; $$;
revoke execute on function public.admin_bulk_add_products(text[], text, integer) from public, anon;
grant execute on function public.admin_bulk_add_products(text[], text, integer) to authenticated;
select 'fixed' as status;
