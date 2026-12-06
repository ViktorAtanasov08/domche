-- Automatic guest reminders: the evening before check-in and the morning of check-out.
-- An hourly pg_cron job calls the send-reminders edge function; the function decides what is due
-- in each property's time zone and marks each reminder sent, so extra calls send nothing new.
-- Hosts switch reminders on per property (info.reminders = true); they are off by default.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

alter table public.bookings add column if not exists reminded_arrival_at timestamptz;
alter table public.bookings add column if not exists reminded_checkout_at timestamptz;

-- What the edge functions read and write with the project's secret key.
-- (ai-fill's reply mode reads bookings, properties and messages; send-reminders also posts the reminder in the chat.)
grant select on public.bookings, public.properties, public.messages to service_role;
grant update (reminded_arrival_at, reminded_checkout_at) on public.bookings to service_role;
grant insert on public.messages to service_role;

-- Guests' details now include the language they use, so reminders arrive in it.
drop function if exists public.register_guest(uuid, text, text, text, int);
create or replace function public.register_guest(p_booking uuid, p_name text, p_email text, p_phone text, p_guests int, p_lang text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_booking_member(p_booking) then raise exception 'not allowed'; end if;
  if length(trim(coalesce(p_name,''))) = 0 or length(p_name) > 80 or length(coalesce(p_email,'')) > 120 or length(coalesce(p_phone,'')) > 30 then raise exception 'invalid details'; end if;
  update bookings set status = 'registered',
    guest = jsonb_build_object('name',trim(p_name),'email',trim(p_email),'phone',trim(coalesce(p_phone,'')),'guests',greatest(1,least(20,coalesce(p_guests,1))),
                               'lang', case when p_lang ~ '^[a-z]{2}$' then p_lang else null end)
  where id = p_booking;
end $$;
revoke all on function public.register_guest(uuid, text, text, text, int, text) from public, anon;
grant execute on function public.register_guest(uuid, text, text, text, int, text) to authenticated;

-- Every hour at :05. The publishable key only lets the request reach the function.
select cron.unschedule('guest-reminders') where exists (select 1 from cron.job where jobname = 'guest-reminders');
select cron.schedule('guest-reminders', '5 * * * *', $$
  select net.http_post(
    url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer YOUR_SUPABASE_PUBLISHABLE_KEY'),
    body := '{}'::jsonb)
$$);
