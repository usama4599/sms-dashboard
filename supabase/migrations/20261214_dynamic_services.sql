create table if not exists public.services (
  code text primary key,
  label text not null,
  icon_url text,
  sort_order int not null default 100,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.services (code,label,icon_url,sort_order) values
('facebook_simple_ids','Facebook Simple IDs','/icons/facebook_simple_ids.png',1),
('fb_verified_ids','FB Verified IDs','/icons/fb_verified_ids.png',2),
('fb_confirm_location_ids','FB Confirm Location IDs','/icons/fb_confirm_location_ids.png',3),
('usa_virtual','USA Virtual Numbers','/icons/usa_virtual.png',4),
('usa_physical_numbers','USA Physical Numbers','/icons/usa_physical_numbers.png',5),
('whatsapp_numbers','WhatsApp Numbers','/icons/whatsapp_numbers.png',6),
('tiktok_numbers','TikTok Numbers','/icons/tiktok_numbers.png',7),
('gmail_ids','Gmail IDs','/icons/gmail_ids.png',8)
on conflict (code) do nothing;
alter table public.services enable row level security;
drop policy if exists "services public read" on public.services;
create policy "services public read" on public.services for select to anon, authenticated using (active or public.is_admin());
drop policy if exists "services admin write" on public.services;
create policy "services admin write" on public.services for all to authenticated using (public.is_admin()) with check (public.is_admin());
do $$
declare r record;
begin
  for r in select conname, conrelid::regclass as tbl from pg_constraint
    where contype='c' and conrelid in ('public.phone_numbers'::regclass,'public.claimed_numbers'::regclass)
      and pg_get_constraintdef(oid) ilike '%service%'
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;
insert into storage.buckets (id,name,public) values ('service-icons','service-icons',true)
on conflict (id) do nothing;
drop policy if exists "service icons public read" on storage.objects;
create policy "service icons public read" on storage.objects for select to anon, authenticated using (bucket_id='service-icons');
drop policy if exists "service icons admin insert" on storage.objects;
create policy "service icons admin insert" on storage.objects for insert to authenticated with check (bucket_id='service-icons' and public.is_admin());
select code,label from public.services order by sort_order;
