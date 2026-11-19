-- Email new notifications through the notify-email edge function. The trigger passes only the notification id.
create extension if not exists pg_net with schema extensions;

alter table public.notifications add column if not exists emailed_at timestamptz;

-- The edge function uses the service role; grant what it reads and writes.
grant select on public.notifications, public.profiles to service_role;
grant update (emailed_at) on public.notifications to service_role;

-- The anon key in the header is the public key the web app already ships; it only lets the request reach the function.
create or replace function public.queue_notification_email() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.email then
    perform net.http_post(
      url := 'https://xjqckusyprbyvbbgnxic.supabase.co/functions/v1/notify-email',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'Authorization','Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhqcWNrdXN5cHJieXZiYmdueGljIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUwOTA3OTMsImV4cCI6MjExMDY2Njc5M30.RRKOvWVv8RO64VwcNyjA9AnEAfWEi_gdhb4ibiW24Ko'),
      body := jsonb_build_object('id', new.id));
  end if;
  return new;
end $$;
drop trigger if exists notifications_email on public.notifications;
create trigger notifications_email after insert on public.notifications for each row execute function public.queue_notification_email();
