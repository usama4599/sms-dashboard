create or replace function public.get_product_stock()
returns table (service text, cost integer, available_count bigint)
language plpgsql security definer set search_path = public as $$
begin
  return query
  select p.service, p.cost, count(*)::bigint
  from public.phone_numbers p
  join public.services s on s.code = p.service and s.active
  where p.status = 'available'
  group by p.service, p.cost
  order by p.service, p.cost;
end; $$;
revoke execute on function public.get_product_stock() from public;
grant execute on function public.get_product_stock() to anon, authenticated;
