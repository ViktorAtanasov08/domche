-- Account-level plans (Basic / Pro), upgrade requests, and property cover photos.

-- 1. Plan lives on the host account. New hosts start on Basic; hosts can't change it themselves
--    (profiles only grants UPDATE on name, email_notifications, lang).
alter table public.profiles add column if not exists plan text not null default 'basic' check (plan in ('basic','pro'));
update public.profiles set plan = 'pro';  -- hosts that existed before plans keep every feature

-- 2. Upgrade requests (no billing yet: an admin switches the plan by hand).
create table if not exists public.plan_requests(
  id bigint generated always as identity primary key,
  owner_id uuid not null references public.profiles on delete cascade,
  requested text not null default 'pro' check (requested = 'pro'),
  status text not null default 'open' check (status in ('open','done','declined')),
  created_at timestamptz not null default now()
);
alter table public.plan_requests enable row level security;
drop policy if exists "own plan requests" on public.plan_requests;
create policy "own plan requests" on public.plan_requests for select using (owner_id = auth.uid());
revoke all on public.plan_requests from anon, authenticated;
grant select on public.plan_requests to authenticated;

create or replace function public.request_upgrade() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists(select 1 from profiles where id = auth.uid()) then raise exception 'not a host'; end if;
  if exists(select 1 from profiles where id = auth.uid() and plan = 'pro') then return; end if;
  if not exists(select 1 from plan_requests where owner_id = auth.uid() and status = 'open') then
    insert into plan_requests(owner_id) values (auth.uid());
  end if;
end $$;
revoke execute on function public.request_upgrade() from public, anon;
grant execute on function public.request_upgrade() to authenticated;

-- 3. Cover photos: public bucket, hosts write only inside <their uid>/<their property id>/.
alter table public.properties add column if not exists cover_url text
  check (cover_url is null or cover_url like 'https://xjqckusyprbyvbbgnxic.supabase.co/storage/v1/object/public/property-photos/%');
grant update (cover_url) on public.properties to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('property-photos','property-photos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists "host uploads own photos" on storage.objects;
create policy "host uploads own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'property-photos' and (storage.foldername(name))[1] = auth.uid()::text
              and public.is_property_owner(((storage.foldername(name))[2])::uuid));
drop policy if exists "host deletes own photos" on storage.objects;
create policy "host deletes own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'property-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- 4. Basic accounts can have one property.
create or replace function public.create_property(p_name text, p_address text, p_legal_name text, p_lang text, p_timezone text)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid; rec public_records; host_first text; host_plan text;
begin
  if auth.uid() is null or not exists(select 1 from profiles where id = auth.uid()) then raise exception 'not a host'; end if;
  select split_part(name,' ',1), plan into host_first, host_plan from profiles where id = auth.uid();
  if host_plan = 'basic' and (select count(*) from properties where owner_id = auth.uid()) >= 1 then
    raise exception 'plan_limit';
  end if;
  insert into properties(owner_id, name, address, legal_name, default_lang, timezone, info, content)
  values (auth.uid(), trim(p_name), trim(p_address), trim(p_legal_name), coalesce(nullif(p_lang,''),'en'),
          coalesce(nullif(p_timezone,''),'UTC'),
          jsonb_build_object('hostName',host_first,'phone','','wa','','ssid','','pass','','checkIn','15:00','checkOut','10:00'),
          jsonb_build_object(coalesce(nullif(p_lang,''),'en'), jsonb_build_object('name',trim(p_name),'place',trim(p_address),'greet','','photo','','steps','[]'::jsonb,'parkV','','appl','[]'::jsonb,'where','[]'::jsonb,'rules','[]'::jsonb,'waste','[]'::jsonb,'sos','[["112","112"]]'::jsonb,'tips','[]'::jsonb)))
  returning id into pid;
  insert into property_secrets(property_id) values (pid);
  select * into rec from public_records where address_norm = norm_text(p_address);
  insert into property_verifications(property_id, ownership, checked_at, source)
  values (pid, case when rec is null then 'not_found' when names_match(p_legal_name, rec.owner_name) then 'matched' else 'mismatch' end,
          now(), coalesce(rec.source,''));
  return pid;
end $$;

-- 5. The guest page follows the owner's plan: Pro-only parts are not sent to Basic hosts' guests.
create or replace function public.guest_page(p_booking uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not is_booking_member(p_booking) then raise exception 'not allowed'; end if;
  select jsonb_build_object(
    'booking', jsonb_build_object('id',b.id,'code',b.code,'checkIn',b.check_in,'checkOut',b.check_out,'status',b.status,'guest',b.guest),
    'property', jsonb_build_object('id',p.id,'name',p.name,'defaultLang',p.default_lang,'plan',o.plan,'signId',p.sign_id,'info',p.info,
       'sections',p.sections,
       'notes', case when o.plan = 'pro' then p.notes else '[]'::jsonb end,
       'content',p.content,
       'theme', case when o.plan = 'pro' then p.theme end,
       'coverUrl', p.cover_url,
       'hasDoorCode', o.plan = 'pro' and coalesce(s.door_code,'') <> '',
       'verified', coalesce(v.ownership in ('matched','approved'), false)))
  into r
  from bookings b join properties p on p.id = b.property_id
  join profiles o on o.id = p.owner_id
  left join property_secrets s on s.property_id = p.id
  left join property_verifications v on v.property_id = p.id
  where b.id = p_booking;
  return r;
end $$;

create or replace function public.door_code(p_booking uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare b bookings; p properties; code text; t_now timestamp;
begin
  if not is_booking_member(p_booking) then raise exception 'not allowed'; end if;
  select * into b from bookings where id = p_booking;
  select * into p from properties where id = b.property_id;
  if (select plan from profiles where id = p.owner_id) <> 'pro' then return null; end if;
  t_now := now() at time zone p.timezone;
  if t_now < b.check_in + coalesce(nullif(p.info->>'checkIn','')::time, '00:00')
     or t_now > b.check_out + coalesce(nullif(p.info->>'checkOut','')::time, '23:59') then return null; end if;
  select nullif(door_code,'') into code from property_secrets where property_id = p.id;
  return code;
end $$;

-- 6. The per-property plan column is replaced by the account plan.
alter table public.properties drop column if exists plan;
