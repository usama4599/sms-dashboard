-- Deposit requests: user submits, admin approves -> balance added
create table if not exists public.deposit_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  email text,
  amount integer not null check (amount > 0),
  method text not null check (method in ('JazzCash','Easypaisa')),
  sender_number text not null,
  transaction_id text not null,
  screenshot_url text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
alter table public.deposit_requests enable row level security;
drop policy if exists "Users view own deposits" on public.deposit_requests;
create policy "Users view own deposits" on public.deposit_requests
  for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "Users create own deposits" on public.deposit_requests;
create policy "Users create own deposits" on public.deposit_requests
  for insert with check (user_id = auth.uid());

create or replace function public.admin_approve_deposit(p_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare v_row public.deposit_requests;
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  select * into v_row from public.deposit_requests where id = p_id for update;
  if not found then raise exception 'Deposit not found'; end if;
  if v_row.status <> 'pending' then raise exception 'Already processed'; end if;
  update public.deposit_requests set status = 'approved' where id = p_id;
  update public.users set credits = credits + v_row.amount where id = v_row.user_id;
  insert into public.credit_transactions (user_id, amount, type, description)
  values (v_row.user_id, v_row.amount, 'admin_add', 'Deposit approved via ' || v_row.method || ' TXN ' || v_row.transaction_id);
  return json_build_object('approved', true, 'amount', v_row.amount);
end $$;

create or replace function public.admin_reject_deposit(p_id uuid)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  update public.deposit_requests set status = 'rejected' where id = p_id and status = 'pending';
  if not found then raise exception 'Deposit not found or already processed'; end if;
  return json_build_object('rejected', true);
end $$;

revoke execute on function public.admin_approve_deposit(uuid) from public, anon;
revoke execute on function public.admin_reject_deposit(uuid) from public, anon;
grant execute on function public.admin_approve_deposit(uuid) to authenticated;
grant execute on function public.admin_reject_deposit(uuid) to authenticated;

insert into storage.buckets (id, name, public) values ('deposit-screenshots','deposit-screenshots', true)
on conflict (id) do nothing;
drop policy if exists "Users upload deposit screenshots" on storage.objects;
create policy "Users upload deposit screenshots" on storage.objects
  for insert to authenticated with check (bucket_id = 'deposit-screenshots');
drop policy if exists "Public read deposit screenshots" on storage.objects;
create policy "Public read deposit screenshots" on storage.objects
  for select using (bucket_id = 'deposit-screenshots');
