-- Hosts pick their own language; notifications store a kind + params so the app renders them in that language.
alter table public.profiles add column if not exists lang text not null default 'en' check (length(lang) between 2 and 5);
grant update (name, email_notifications, lang) on public.profiles to authenticated;

alter table public.notifications add column if not exists kind text;
alter table public.notifications add column if not exists params jsonb not null default '{}';

create or replace function public.notify_on_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare b bookings; p properties; o profiles; who text; snippet text;
begin
  if new.sender <> 'guest' then return new; end if;
  select * into b from bookings where id = new.booking_id;
  select * into p from properties where id = b.property_id;
  select * into o from profiles where id = p.owner_id;
  who := coalesce(b.guest->>'name','Guest');
  snippet := case when length(new.body) > 80 then left(new.body,80) || '…' else new.body end;
  insert into notifications(owner_id, kind, params, text, property_id, booking_id, email)
  values (p.owner_id, 'message', jsonb_build_object('name',who,'prop',p.name,'text',snippet),
          format('New message from %s (%s): %s', who, p.name, snippet), p.id, b.id, o.email_notifications);
  return new;
end $$;

create or replace function public.notify_on_register() returns trigger
language plpgsql security definer set search_path = public as $$
declare p properties; o profiles;
begin
  if new.status = 'registered' and old.status is distinct from 'registered' then
    select * into p from properties where id = new.property_id;
    select * into o from profiles where id = p.owner_id;
    insert into notifications(owner_id, kind, params, text, property_id, booking_id, email)
    values (p.owner_id, 'registered',
            jsonb_build_object('name',new.guest->>'name','prop',p.name,'from',new.check_in,'to',new.check_out),
            format('%s filled in their details for "%s" (%s – %s).', new.guest->>'name', p.name, new.check_in, new.check_out),
            p.id, new.id, o.email_notifications);
  end if;
  return new;
end $$;
