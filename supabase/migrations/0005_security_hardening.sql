-- 1. Hosts can no longer change their own plan. Plan changes must come from the server (SQL or a future billing webhook).
revoke update (plan) on public.properties from authenticated;

-- 2. Throttle wrong booking-code guesses per session: 8 misses in 15 minutes locks that session out for the rest of the window.
-- An attacker can create new anonymous sessions, but Supabase limits anonymous sign-ins per IP (30/hour), and the code space is
-- 31^6 (about 887 million), so guessing remains impractical.
create table if not exists public.claim_attempts(
  id bigint generated always as identity primary key,
  user_id uuid not null,
  at timestamptz not null default now()
);
create index if not exists claim_attempts_user_at on public.claim_attempts(user_id, at desc);
alter table public.claim_attempts enable row level security;
revoke all on public.claim_attempts from anon, authenticated;

create or replace function public.claim_booking(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare b uuid; recent int;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  delete from claim_attempts where user_id = auth.uid() and at < now() - interval '1 day';
  select count(*) into recent from claim_attempts where user_id = auth.uid() and at > now() - interval '15 minutes';
  if recent >= 8 then raise exception 'too_many_attempts'; end if;
  select id into b from bookings where code = upper(regexp_replace(coalesce(p_code,''),'[^A-Za-z0-9]','','g'));
  if b is null then
    insert into claim_attempts(user_id) values (auth.uid());
    return null;
  end if;
  insert into booking_guests(booking_id, user_id) values (b, auth.uid()) on conflict do nothing;
  return b;
end $$;
