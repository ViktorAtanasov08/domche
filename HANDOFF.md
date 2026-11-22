# TapStay — handoff

Product name: **TapStay** (renamed from the placeholder "lepni.me"; see section 8 for the domain situation).

## 1. What this is

A web app for short-term-rental hosts (Airbnb-style) and their guests.

- **Guest** picks a language, enters a booking code (or opens the host's invite link), fills in name/email/phone/number of guests, and gets a property page: Wi‑Fi (copy buttons + QR join code), arrival times and steps, a **door code that is only released during the stay**, appliance instructions, host notes, house rules/recycling/emergency numbers, local tips, and a **live chat** with the host.
- **Host** signs in with a one-time email link, sees all their properties, and per property can: check ownership, create bookings (code + link), read/answer chats, write notes, switch page sections on/off, edit info, pick a theme, and view the page as a guest.
- **Ownership check:** host enters the property address and legal name. The server compares them with public records. If they match: "Ownership matched to public records". If there is no record or the name differs, the host uploads a redacted ownership document, which a human reviews remotely. Separately, the host can paste their Airbnb listing link (Airbnb has no public API for account connection; "Verified Location" only proves a listing is real, not who owns it).
- **Notifications:** in-app bell + toast, browser notifications, and email (host's own language).
- **12 languages** on every screen: en, es, fr, de, it, pt, ru, zh, ar (right-to-left), tr, el, bg. Default language = saved choice, then the visitor's time zone, then browser language, then English.

## 2. Stack and layout

Plain HTML/CSS/JavaScript (no build step, no framework) + Supabase (Postgres, Auth, Realtime, Storage, Edge Functions) + Resend (email).

```
index.html                     page shell, loads scripts in order
css/styles.css                 all styles (guest tokens + host dashboard + theme editor)
js/config.js                   Supabase URL + anon (public) key  <-- change for your own project
js/util.js                     escaping, date helpers, icons, toast, copy
js/i18n.js                     guest strings (12 languages), language detection (time zone map)
js/i18n-host.js                host dashboard + theme editor strings (12 languages), H()/HE() helpers
js/seed.js                     demo addresses shown on the "add property" screen
js/store.js                    ALL backend calls (Supabase) + in-memory cache + realtime
js/editor.js                   theme editor (presets, colors, contrast warnings)
js/guest.js                    landing, code entry, details form, guest page, chat
js/owner.js                    host login, dashboard, tabs (overview/bookings/chat/notes/customize)
js/app.js                      router, event handling, boot, session restore
supabase/migrations/0001..0004 database (apply in order)
supabase/functions/notify-email/index.ts   emails a host about a notification
```

Run locally: `python -m http.server 8765` in the repo root, open http://localhost:8765.

## 3. Backend design (the part to understand before changing anything)

**Two Supabase auth sessions in one browser:** `sbHost` (storage key `tapstay-host`, real email login) and `sbGuest` (storage key `tapstay-guest`, anonymous session). They are separate so a host tab and a guest tab can run side by side.

**Guests are anonymous users.** `claim_booking(code)` links the anonymous user to a booking in `booking_guests`. Everything a guest may read is gated by `is_booking_member()`.

**Security is enforced in the database, not in JavaScript:**
- Row level security on every table; hosts see only rows for their own properties.
- Column-level grants: hosts cannot change `address`, `legal_name`, or ownership status after creation; nobody can write `notifications`/`property_verifications` directly.
- Security-definer functions do the sensitive work: `create_property` (ownership check), `submit_ownership_doc`, `claim_booking`, `register_guest`, `guest_page` (returns the guest-visible page without secrets), `door_code` (returns the code only between check-in and check-out in the property's time zone), `mark_read`, `mark_notifications_read`.
- Door code lives in `property_secrets`, readable by the owner only.
- Ownership documents: private storage bucket `ownership-docs`, path `<host uid>/<property id>/<file>`.
- All host-written text is HTML-escaped when rendered (`esc()`); the greeting allows only `<b>`.

**Tables:** profiles (host, email, name, lang, email_notifications), properties, property_secrets, property_verifications, public_records, bookings, booking_guests, messages, notifications (stored as `kind` + `params` so each host reads them in their language; `emailed_at` marks sent emails).

**Email flow:** insert into `notifications` → trigger `queue_notification_email` calls the edge function through `pg_net` with only the notification id → the function loads it with the service role, marks `emailed_at`, writes the message in the host's language and sends via Resend. Login emails are sent by Supabase Auth through Resend SMTP.

## 4. Current state of the live project (owner's Supabase project)

- Project ref `xjqckusyprbyvbbgnxic` (region eu-west-1). Migrations 0001–0004 are applied. Edge function `notify-email` is deployed; secrets `MAIL_FROM` and `RESEND_API_KEY` are set.
- Auth: anonymous sign-ins ON, email sign-in ON, Site URL `http://localhost:8765`, custom SMTP = Resend (`smtp.resend.com:465`, user `resend`, sender `TapStay <onboarding@resend.dev>`), email rate limit 30/hour.
- Data API is enabled; "auto-grant new tables" and "auto-RLS" were left OFF, which is why migration `0003` grants table privileges explicitly.
- Contains test data (property "Test Seeblick", one booking, two chat messages).

**You do not have access to that project by default.** Either the owner invites you in the Supabase dashboard (Organization → Team) and shares the Resend/GitHub access, or you create your own project (section 5).

## 5. Setting up your own project

1. Create a Supabase project. Leave "Enable Data API" on.
2. SQL Editor: run `supabase/migrations/0001_init.sql`, `0002`, `0003`, then `0004`. **Before running 0004**, replace the project URL and the anon key inside `queue_notification_email()` with yours.
3. Authentication → Sign In / Providers: turn on **Allow anonymous sign-ins**.
4. Authentication → URL Configuration: set Site URL to where you host the app; add `http://localhost:8765` to Redirect URLs for local work.
5. Authentication → Emails → SMTP Settings: Resend (host `smtp.resend.com`, port `465`, user `resend`, password = Resend API key, sender name + email).
6. Edge Functions: deploy `supabase/functions/notify-email` (`supabase functions deploy notify-email`), then set secrets `RESEND_API_KEY` and `MAIL_FROM` (e.g. `Name <notify@yourdomain.com>`).
7. Put your project URL and anon key in `js/config.js`.
8. Sign in once as a host (email link). The profile row is created automatically by a trigger.

Reviewing ownership documents (no admin UI yet): open the file in Storage → `ownership-docs`, then in SQL Editor:
```sql
update public.property_verifications set ownership = 'approved', reviewed_at = now() where property_id = '<property id>';
-- or: set ownership = 'rejected'
```
Demo registry addresses (table `public_records`): "Gartenstraße 12, 78462 Konstanz" (Anna Becker), "ul. Shipka 34, 9000 Varna" (Georgi Ivanov Petrov), "Ermou 45, 10563 Athens" (Eleni Papadopoulou).

## 6. What has and has not been tested against the real backend

Tested (one browser tab as host, one as guest):
- host sign-in by one-time link; add property at a demo address → "Ownership matched"
- saving info incl. door code; creating a booking; guest opening the invite link, filling details, seeing the page and the verified badge; door code shown inside the stay
- chat both directions, live; bell count + notifications; a notification email arrived in Gmail
- guest session cannot read secrets, owner legal name, profiles, notifications, cannot post as host, cannot edit bookings or create properties
- language detection and the host login page in en/de/zh/ar (RTL mirrors)

**Not tested yet — please test first:**
- ownership document upload to storage and the mismatch / not-found paths
- notes add/edit/delete, section toggles, plan toggle, saving a theme and a guest seeing it (against Supabase; all worked before the backend existed)
- saving the Airbnb link
- manual booking-code entry with a valid code (only an invalid code was tested)
- the Supabase login email through Resend (the request returned 200 but delivery was not confirmed)
- browser notification permission flow; phone layouts of the host dashboard; sign out / sign in persistence

## 7. Known gaps, risks and decisions for you

**Before real users**
1. **Rename** (see checklist) and get a **domain**; verify it in Resend and change the sender. `onboarding@resend.dev` only delivers to the Resend account owner's own address.
2. **Rotate secrets that appeared in chat logs during development:** the Resend API key, and the Supabase `service_role` key (used once locally for an admin action). Project Settings → API Keys. The anon key is public by design.
3. **Plan toggle is host-editable.** `plan` is in the host's updatable columns (`grant update (...)` in 0001). Remove it before adding billing; make plan changes server-side only.
4. **Privacy/GDPR:** the app stores guest name/email/phone and ownership documents. Needs a privacy policy, retention/deletion rules, data-processing agreements (Supabase, Resend). Region is Ireland.
5. **Abuse protection:** guests are anonymous users. Consider captcha on anonymous sign-in and throttling failed `claim_booking` attempts (codes are 6 chars from a 31-letter alphabet).
6. Host-written content is stored as free JSON (`content`, `notes`); size limits are not enforced in the database.

**Product work that is not done**
- Real public-records lookups. `public_records` holds 3 demo rows. Each country needs its own source; many registers (e.g. German Grundbuch) are not open to the public. Name matching in `names_match()` is a simple token check.
- A reviewer UI for ownership documents (currently manual SQL).
- Direct Airbnb account connection (no public API; link only).
- Automatic translation of host-written text (guests currently see it in the host's language with a note).
- Billing for Basic/Pro (Basic hides everything except Wi‑Fi, contact and chat).
- Real photos (banner and step photos are placeholders); no image uploads for properties.
- Hosting: the app is static files. Deploy (Cloudflare Pages / Netlify / Vercel / GitHub Pages), then update Site URL and Redirect URLs.
- Automated tests. None exist.

## 8. Naming and domain

The product was renamed from the placeholder "lepni.me" to **TapStay**. Done: page titles, brand and footer text, browser-notification title, email subjects and footers, storage keys (`tapstay-*`), `window.TAPSTAY_CONFIG`, the Supabase SMTP sender name and the `MAIL_FROM` secret.

Still to do:
- **Domain:** not registered yet. `tapstay.com` is already taken (someone else owns it, so check who and what they do before committing to the name, including trademark searches in your target countries). On 21 Nov 2026 `tapstay.org` ($16) and `tapstay.net` ($19) were available; availability changes, so recheck at a registrar.
- **Resend:** verify the chosen domain, then change `MAIL_FROM` and the SMTP sender email to an address on it.
- The GitHub repo is now `ViktorAtanasov08/tapstay` (renamed from `lepni-me`; GitHub redirects the old URL).
- The Supabase organization and project are still named `lepni-me`; this is cosmetic.

## 9. Repository

Private GitHub repo `ViktorAtanasov08/tapstay` (`git clone https://github.com/ViktorAtanasov08/tapstay.git`). Ask the owner to add you as a collaborator rather than sending zips back and forth.
