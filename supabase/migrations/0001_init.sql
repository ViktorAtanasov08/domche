-- lepni.me schema. Run once in the Supabase SQL editor (or `supabase db push`).
create extension if not exists unaccent with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------- helpers ----------
create or replace function public.norm_text(t text) returns text
language sql immutable set search_path = public, extensions as $$
  select trim(regexp_replace(
    replace(replace(lower(extensions.unaccent(coalesce(t,''))),'ß','ss'),'strasse','str'),
    '[^a-z0-9α-ωа-я]+',' ','g'))
$$;

create or replace function public.gen_code(len int) returns text
language plpgsql volatile set search_path = public, extensions as $$
declare a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; b bytea := extensions.gen_random_bytes(len); r text := '';
begin
  for i in 0..len-1 loop r := r || substr(a, (get_byte(b,i) % length(a)) + 1, 1); end loop;
  return r;
end $$;

-- ---------- tables ----------
create table public.profiles(
  id uuid primary key references auth.users on delete cascade,
  email text not null,
  name text not null default '',
  email_notifications boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.properties(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles on delete cascade,
  name text not null check (length(name) between 1 and 80),
  address text not null check (length(address) between 1 and 160),
  legal_name text not null check (length(legal_name) between 1 and 120),
  default_lang text not null default 'en',
  timezone text not null default 'UTC',
  plan text not null default 'pro' check (plan in ('basic','pro')),
  sign_id text not null unique default (public.gen_code(4) || '-' || public.gen_code(2)),
  info jsonb not null default '{"hostName":"","phone":"","wa":"","ssid":"","pass":"","checkIn":"15:00","checkOut":"10:00"}',
  sections jsonb not null default '{"wifi":true,"contact":true,"arrive":true,"appl":true,"notes":true,"where":true,"rules":true,"tips":true,"chat":true}',
  notes jsonb not null default '[]',
  content jsonb not null default '{}',
  theme jsonb,
  airbnb jsonb not null default '{"listingUrl":"","status":"none"}',
  created_at timestamptz not null default now()
);
create index on public.properties(owner_id);

create table public.property_secrets(
  property_id uuid primary key references public.properties on delete cascade,
  door_code text not null default '' check (length(door_code) <= 20)
);

-- Written only by server functions (and by reviewers in the dashboard), never directly by hosts.
create table public.property_verifications(
  property_id uuid primary key references public.properties on delete cascade,
  ownership text not null default 'not_found' check (ownership in ('matched','mismatch','not_found','pending_review','approved','rejected')),
  checked_at timestamptz,
  source text not null default '',
  doc_path text, doc_name text, doc_size bigint, uploaded_at timestamptz,
  reviewed_at timestamptz
);

create table public.public_records(
  address_norm text primary key,
  address text not null,
  owner_name text not null,
  source text not null
);

create table public.bookings(
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties on delete cascade,
  code text not null unique default public.gen_code(6),
  label text not null default '' check (length(label) <= 60),
  check_in date not null,
  check_out date not null,
  status text not null default 'invited' check (status in ('invited','registered')),
  guest jsonb,
  created_at timestamptz not null default now(),
  check (check_out > check_in)
);
create index on public.bookings(property_id);

create table public.booking_guests(
  booking_id uuid not null references public.bookings on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (booking_id, user_id)
);

create table public.messages(
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings on delete cascade,
  sender text not null check (sender in ('guest','owner')),
  sender_id uuid not null default auth.uid(),
  body text not null check (length(body) between 1 and 2000),
  read_by_owner boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.messages(booking_id, created_at);

create table public.notifications(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles on delete cascade,
  text text not null,
  property_id uuid references public.properties on delete cascade,
  booking_id uuid references public.bookings on delete cascade,
  email boolean not null default false,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.notifications(owner_id, created_at desc);

-- ---------- access helpers (security definer avoids RLS recursion) ----------
create or replace function public.is_property_owner(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from properties where id = p and owner_id = auth.uid())
$$;
create or replace function public.is_booking_owner(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from bookings bk join properties pr on pr.id = bk.property_id where bk.id = b and pr.owner_id = auth.uid())
$$;
create or replace function public.is_booking_member(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from booking_guests where booking_id = b and user_id = auth.uid())
$$;

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.properties enable row level security;
alter table public.property_secrets enable row level security;
alter table public.property_verifications enable row level security;
alter table public.public_records enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_guests enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;

create policy "own profile" on public.profiles for select using (id = auth.uid());
create policy "update own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "owner reads" on public.properties for select using (owner_id = auth.uid());
create policy "owner updates" on public.properties for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owner deletes" on public.properties for delete using (owner_id = auth.uid());

create policy "owner reads secret" on public.property_secrets for select using (public.is_property_owner(property_id));
create policy "owner updates secret" on public.property_secrets for update using (public.is_property_owner(property_id));

create policy "owner reads verification" on public.property_verifications for select using (public.is_property_owner(property_id));

create policy "owner or guest reads booking" on public.bookings for select using (public.is_property_owner(property_id) or public.is_booking_member(id));
create policy "owner creates booking" on public.bookings for insert with check (public.is_property_owner(property_id));
create policy "owner updates booking" on public.bookings for update using (public.is_property_owner(property_id));
create policy "owner deletes booking" on public.bookings for delete using (public.is_property_owner(property_id));

create policy "see own membership" on public.booking_guests for select using (user_id = auth.uid() or public.is_booking_owner(booking_id));

create policy "read chat" on public.messages for select using (public.is_booking_owner(booking_id) or public.is_booking_member(booking_id));
create policy "write chat" on public.messages for insert with check (
  sender_id = auth.uid() and (
    (sender = 'owner' and public.is_booking_owner(booking_id)) or
    (sender = 'guest' and public.is_booking_member(booking_id))));

create policy "own notifications" on public.notifications for select using (owner_id = auth.uid());

-- Column-level limits: hosts can't change address/legal name after the ownership check, or touch read flags directly.
revoke insert, update on public.properties from anon, authenticated;
grant update (name, default_lang, plan, info, sections, notes, content, theme, airbnb) on public.properties to authenticated;
revoke insert, update on public.bookings from anon, authenticated;
grant insert (property_id, label, check_in, check_out) on public.bookings to authenticated;
grant update (label, check_in, check_out) on public.bookings to authenticated;
revoke update on public.messages from anon, authenticated;
revoke insert, update on public.notifications from anon, authenticated;
revoke all on public.public_records from anon, authenticated;
revoke insert, update, delete on public.property_verifications from anon, authenticated;
revoke insert, update on public.profiles from anon, authenticated;
grant update (name, email_notifications) on public.profiles to authenticated;

-- ---------- new users get a profile (anonymous guest sessions don't) ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.is_anonymous, false) or new.email is null then return new; end if;
  insert into profiles(id, email, name) values (new.id, lower(new.email), coalesce(new.raw_user_meta_data->>'name',''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- ownership check ----------
create or replace function public.names_match(entered text, rec text) returns boolean
language plpgsql immutable set search_path = public as $$
declare a text[] := array_remove(string_to_array(norm_text(entered),' '),'');
        r text[] := array_remove(string_to_array(norm_text(rec),' '),'');
        hits int;
begin
  if coalesce(array_length(r,1),0) = 0 then return false; end if;
  select count(*) into hits from unnest(r) t where t = any(a);
  return hits >= least(2, array_length(r,1)) and a <@ r;
end $$;

create or replace function public.create_property(p_name text, p_address text, p_legal_name text, p_lang text, p_timezone text)
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid; rec public_records; host_first text;
begin
  if auth.uid() is null or not exists(select 1 from profiles where id = auth.uid()) then raise exception 'not a host'; end if;
  select split_part(name,' ',1) into host_first from profiles where id = auth.uid();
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

create or replace function public.submit_ownership_doc(p_property uuid, p_path text, p_name text, p_size bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_property_owner(p_property) then raise exception 'not allowed'; end if;
  if split_part(p_path,'/',1) <> auth.uid()::text or split_part(p_path,'/',2) <> p_property::text then raise exception 'bad path'; end if;
  update property_verifications set ownership = 'pending_review', doc_path = p_path, doc_name = left(p_name,200), doc_size = p_size, uploaded_at = now()
  where property_id = p_property and ownership in ('mismatch','not_found','rejected','pending_review');
end $$;

-- ---------- guest access ----------
create or replace function public.claim_booking(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare b uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select id into b from bookings where code = upper(regexp_replace(coalesce(p_code,''),'[^A-Za-z0-9]','','g'));
  if b is null then return null; end if;
  insert into booking_guests(booking_id, user_id) values (b, auth.uid()) on conflict do nothing;
  return b;
end $$;

create or replace function public.register_guest(p_booking uuid, p_name text, p_email text, p_phone text, p_guests int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_booking_member(p_booking) then raise exception 'not allowed'; end if;
  if length(trim(coalesce(p_name,''))) = 0 or length(p_name) > 80 or length(coalesce(p_email,'')) > 120 or length(coalesce(p_phone,'')) > 30 then raise exception 'invalid details'; end if;
  update bookings set status = 'registered',
    guest = jsonb_build_object('name',trim(p_name),'email',trim(p_email),'phone',trim(coalesce(p_phone,'')),'guests',greatest(1,least(20,coalesce(p_guests,1))))
  where id = p_booking;
end $$;

create or replace function public.guest_page(p_booking uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not is_booking_member(p_booking) then raise exception 'not allowed'; end if;
  select jsonb_build_object(
    'booking', jsonb_build_object('id',b.id,'code',b.code,'checkIn',b.check_in,'checkOut',b.check_out,'status',b.status,'guest',b.guest),
    'property', jsonb_build_object('id',p.id,'name',p.name,'defaultLang',p.default_lang,'plan',p.plan,'signId',p.sign_id,'info',p.info,
       'sections',p.sections,'notes',p.notes,'content',p.content,'theme',p.theme,
       'hasDoorCode', coalesce(s.door_code,'') <> '',
       'verified', coalesce(v.ownership in ('matched','approved'), false)))
  into r
  from bookings b join properties p on p.id = b.property_id
  left join property_secrets s on s.property_id = p.id
  left join property_verifications v on v.property_id = p.id
  where b.id = p_booking;
  return r;
end $$;

-- The door code only leaves the database during the stay, in the property's own time zone.
create or replace function public.door_code(p_booking uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare b bookings; p properties; code text; t_now timestamp;
begin
  if not is_booking_member(p_booking) then raise exception 'not allowed'; end if;
  select * into b from bookings where id = p_booking;
  select * into p from properties where id = b.property_id;
  t_now := now() at time zone p.timezone;
  if t_now < b.check_in + coalesce(nullif(p.info->>'checkIn','')::time, '00:00')
     or t_now > b.check_out + coalesce(nullif(p.info->>'checkOut','')::time, '23:59') then return null; end if;
  select nullif(door_code,'') into code from property_secrets where property_id = p.id;
  return code;
end $$;

create or replace function public.mark_read(p_booking uuid) returns void
language sql security definer set search_path = public as $$
  update messages set read_by_owner = true where booking_id = p_booking and not read_by_owner and is_booking_owner(p_booking)
$$;

create or replace function public.mark_notifications_read() returns void
language sql security definer set search_path = public as $$
  update notifications set read = true where owner_id = auth.uid() and not read
$$;

-- ---------- notifications ----------
create or replace function public.notify_on_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare b bookings; p properties; o profiles;
begin
  if new.sender <> 'guest' then return new; end if;
  select * into b from bookings where id = new.booking_id;
  select * into p from properties where id = b.property_id;
  select * into o from profiles where id = p.owner_id;
  insert into notifications(owner_id, text, property_id, booking_id, email)
  values (p.owner_id, format('Ново съобщение от %s (%s): %s', coalesce(b.guest->>'name','Гост'), p.name,
          case when length(new.body) > 80 then left(new.body,80) || '…' else new.body end), p.id, b.id, o.email_notifications);
  return new;
end $$;
create trigger messages_notify after insert on public.messages for each row execute function public.notify_on_message();

create or replace function public.notify_on_register() returns trigger
language plpgsql security definer set search_path = public as $$
declare p properties; o profiles;
begin
  if new.status = 'registered' and old.status is distinct from 'registered' then
    select * into p from properties where id = new.property_id;
    select * into o from profiles where id = p.owner_id;
    insert into notifications(owner_id, text, property_id, booking_id, email)
    values (p.owner_id, format('%s попълни данните си за „%s“ (%s – %s).', new.guest->>'name', p.name,
            to_char(new.check_in,'DD.MM'), to_char(new.check_out,'DD.MM')), p.id, new.id, o.email_notifications);
  end if;
  return new;
end $$;
create trigger bookings_notify after update on public.bookings for each row execute function public.notify_on_register();

-- ---------- function permissions ----------
revoke execute on all functions in schema public from public, anon;
grant execute on function public.create_property(text,text,text,text,text), public.submit_ownership_doc(uuid,text,text,bigint),
  public.claim_booking(text), public.register_guest(uuid,text,text,text,int), public.guest_page(uuid), public.door_code(uuid),
  public.mark_read(uuid), public.mark_notifications_read(),
  public.is_property_owner(uuid), public.is_booking_owner(uuid), public.is_booking_member(uuid),
  public.norm_text(text), public.gen_code(int), public.names_match(text,text) to authenticated;

-- ---------- realtime ----------
alter publication supabase_realtime add table public.messages, public.notifications, public.bookings;

-- ---------- storage for ownership documents ----------
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('ownership-docs','ownership-docs', false, 10485760, array['application/pdf','image/jpeg','image/png'])
on conflict (id) do nothing;
create policy "host uploads own docs" on storage.objects for insert to authenticated
  with check (bucket_id = 'ownership-docs' and (storage.foldername(name))[1] = auth.uid()::text
              and public.is_property_owner(((storage.foldername(name))[2])::uuid));
create policy "host reads own docs" on storage.objects for select to authenticated
  using (bucket_id = 'ownership-docs' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- sample public records (replace with real registry integrations) ----------
insert into public.public_records(address_norm, address, owner_name, source) values
  (public.norm_text('Gartenstraße 12, 78462 Konstanz'),'Gartenstraße 12, 78462 Konstanz','Anna Becker','Демо: Grundbuch (DE)'),
  (public.norm_text('ul. Shipka 34, 9000 Varna'),'ul. Shipka 34, 9000 Varna','Georgi Ivanov Petrov','Демо: Имотен регистър (BG)'),
  (public.norm_text('Ermou 45, 10563 Athens'),'Ermou 45, 10563 Athens','Eleni Papadopoulou','Демо: Κτηματολόγιο (GR)')
on conflict do nothing;
