create table if not exists public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  number text not null,
  account_name text not null default '',
  sort_order int not null default 100,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.payment_methods (label,number,account_name,sort_order)
select 'JazzCash / Easypaisa','0333-0352227','Rimsha Fareed',1
where not exists (select 1 from public.payment_methods);
alter table public.payment_methods enable row level security;
drop policy if exists "payment methods public read" on public.payment_methods;
create policy "payment methods public read" on public.payment_methods for select to anon, authenticated using (active or public.is_admin());
drop policy if exists "payment methods admin write" on public.payment_methods;
create policy "payment methods admin write" on public.payment_methods for all to authenticated using (public.is_admin()) with check (public.is_admin());
do $$
declare r record;
begin
  for r in select conname from pg_constraint
    where contype='c' and conrelid='public.deposit_requests'::regclass
      and pg_get_constraintdef(oid) ilike '%method%'
  loop
    execute format('alter table public.deposit_requests drop constraint %I', r.conname);
  end loop;
end $$;
select label,number,account_name from public.payment_methods order by sort_order;
