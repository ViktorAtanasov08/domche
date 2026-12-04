-- Email new notifications through the notify-email edge function. The trigger passes only the notification id.
create extension if not exists pg_net with schema extensions;

alter table public.notifications add column if not exists emailed_at timestamptz;

-- The edge function uses the service role; grant what it reads and writes.
grant select on public.notifications, public.profiles to service_role;
grant update (emailed_at) on public.notifications to service_role;

-- The publishable key in the header is the public key the web app already ships; it only lets the request reach the function.
create or replace function public.queue_notification_email() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.email then
    perform net.http_post(
      url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/notify-email',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'Authorization','Bearer YOUR_SUPABASE_PUBLISHABLE_KEY'),
      body := jsonb_build_object('id', new.id));
  end if;
  return new;
end $$;
drop trigger if exists notifications_email on public.notifications;
create trigger notifications_email after insert on public.notifications for each row execute function public.queue_notification_email();
