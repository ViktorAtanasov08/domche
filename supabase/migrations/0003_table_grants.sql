-- Explicit table privileges for signed-in users (hosts and anonymous guests). Row level security still decides which rows they see.
-- Needed when the project doesn't grant API access to new tables automatically.
grant usage on schema public to authenticated;
grant select on public.profiles, public.properties, public.property_secrets, public.property_verifications,
  public.bookings, public.booking_guests, public.messages, public.notifications to authenticated;
grant update (door_code) on public.property_secrets to authenticated;
grant delete on public.properties, public.bookings to authenticated;
grant insert (booking_id, sender, body) on public.messages to authenticated;
