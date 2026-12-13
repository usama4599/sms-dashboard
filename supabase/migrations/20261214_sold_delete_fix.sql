-- Fix "DELETE requires a WHERE clause" on Delete All Sold Products.
-- Admin delete now only hides sold records from the admin panel;
-- the buyer's Orders keep the product until the user deletes it themselves.
-- User delete likewise only hides it from that user's Orders.

alter table public.claimed_numbers
  add column if not exists admin_hidden boolean not null default false;
alter table public.claimed_numbers
  add column if not exists user_hidden boolean not null default false;

drop function if exists public.admin_delete_all_claimed_numbers();
create function public.admin_delete_all_claimed_numbers()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  update public.claimed_numbers
     set admin_hidden = true
   where admin_hidden = false;
  get diagnostics v_count = row_count;
  return json_build_object('deleted_count', v_count);
end;
$$;
revoke execute on function public.admin_delete_all_claimed_numbers() from public, anon;
grant execute on function public.admin_delete_all_claimed_numbers() to authenticated;

-- Same WHERE-clause fix for Delete All Available (real delete, available only)
drop function if exists public.admin_delete_available_numbers();
create function public.admin_delete_available_numbers()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  delete from public.phone_numbers where status = 'available';
  get diagnostics v_count = row_count;
  return json_build_object('deleted_count', v_count);
end;
$$;
revoke execute on function public.admin_delete_available_numbers() from public, anon;
grant execute on function public.admin_delete_available_numbers() to authenticated;

-- User deletes from own Orders only (admin sold record stays)
drop function if exists public.user_delete_claimed_number(uuid);
create function public.user_delete_claimed_number(p_claimed_number_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.claimed_numbers
     set user_hidden = true
   where id = p_claimed_number_id
     and user_id = auth.uid();
  if not found then raise exception 'Product not found'; end if;
end;
$$;
revoke execute on function public.user_delete_claimed_number(uuid) from public, anon;
grant execute on function public.user_delete_claimed_number(uuid) to authenticated;
